// SQLite persistence layer using sql.js (pure JavaScript, no native dependencies)
// Replaces in-memory storage with durable database

import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(__dirname, 'webhooks.db');

class WebhookStore {
  constructor() {
    this.db = null;
    this.ready = this.init();
  }

  async init() {
    const SQL = await initSqlJs();
    
    // Load existing database or create new one
    if (fs.existsSync(dbPath)) {
      const buffer = fs.readFileSync(dbPath);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
    }

    this.initSchema();
  }

  initSchema() {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS webhooks (
        id TEXT PRIMARY KEY,
        api_key TEXT NOT NULL,
        url TEXT NOT NULL,
        cron TEXT NOT NULL,
        payload TEXT,
        headers TEXT,
        created_at INTEGER NOT NULL,
        last_fired INTEGER,
        next_fire INTEGER NOT NULL,
        fire_count INTEGER DEFAULT 0,
        enabled INTEGER DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_api_key ON webhooks(api_key);
      CREATE INDEX IF NOT EXISTS idx_next_fire ON webhooks(next_fire, enabled);

      CREATE TABLE IF NOT EXISTS webhook_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        webhook_id TEXT NOT NULL,
        fired_at INTEGER NOT NULL,
        status_code INTEGER,
        error TEXT,
        response_time_ms INTEGER
      );

      CREATE INDEX IF NOT EXISTS idx_webhook_logs ON webhook_logs(webhook_id, fired_at);
    `);
    
    this.save();
  }

  save() {
    const data = this.db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }

  create(webhook) {
    this.db.run(
      `INSERT INTO webhooks (id, api_key, url, cron, payload, headers, created_at, next_fire)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        webhook.id,
        webhook.apiKey,
        webhook.url,
        webhook.cron,
        JSON.stringify(webhook.payload || {}),
        JSON.stringify(webhook.headers || {}),
        Date.now(),
        webhook.nextFire
      ]
    );

    this.save();
    return webhook;
  }

  findByApiKey(apiKey) {
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE api_key = ? AND enabled = 1');
    stmt.bind([apiKey]);
    
    const rows = [];
    while (stmt.step()) {
      rows.push(this.rowToWebhook(stmt.getAsObject()));
    }
    stmt.free();
    
    return rows;
  }

  findById(id) {
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE id = ?');
    stmt.bind([id]);
    
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    
    return row ? this.rowToWebhook(row) : null;
  }

  findDue() {
    const now = Date.now();
    const stmt = this.db.prepare('SELECT * FROM webhooks WHERE next_fire <= ? AND enabled = 1 ORDER BY next_fire ASC');
    stmt.bind([now]);
    
    const rows = [];
    while (stmt.step()) {
      rows.push(this.rowToWebhook(stmt.getAsObject()));
    }
    stmt.free();
    
    return rows;
  }

  updateNextFire(id, nextFire) {
    this.db.run(
      'UPDATE webhooks SET next_fire = ?, last_fired = ?, fire_count = fire_count + 1 WHERE id = ?',
      [nextFire, Date.now(), id]
    );
    this.save();
  }

  delete(id) {
    this.db.run('DELETE FROM webhooks WHERE id = ?', [id]);
    this.save();
    return true;
  }

  logExecution(webhookId, statusCode, error, responseTimeMs) {
    this.db.run(
      `INSERT INTO webhook_logs (webhook_id, fired_at, status_code, error, response_time_ms)
       VALUES (?, ?, ?, ?, ?)`,
      [webhookId, Date.now(), statusCode, error, responseTimeMs]
    );
    this.save();
  }

  getStats(webhookId) {
    const stmt = this.db.prepare(`
      SELECT 
        COUNT(*) as total_fires,
        AVG(response_time_ms) as avg_response_time,
        SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN error IS NOT NULL THEN 1 ELSE 0 END) as error_count
      FROM webhook_logs
      WHERE webhook_id = ?
    `);
    stmt.bind([webhookId]);
    
    const stats = stmt.step() ? stmt.getAsObject() : {};
    stmt.free();
    
    return stats;
  }

  rowToWebhook(row) {
    return {
      id: row.id,
      apiKey: row.api_key,
      url: row.url,
      cron: row.cron,
      payload: JSON.parse(row.payload || '{}'),
      headers: JSON.parse(row.headers || '{}'),
      createdAt: row.created_at,
      lastFired: row.last_fired,
      nextFire: row.next_fire,
      fireCount: row.fire_count,
      enabled: row.enabled === 1
    };
  }

  close() {
    this.db.close();
  }
}

export default WebhookStore;
