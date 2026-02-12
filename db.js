import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const db = new Database(join(__dirname, 'webhooks.db'));

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS webhooks (
    id TEXT PRIMARY KEY,
    api_key TEXT NOT NULL,
    url TEXT NOT NULL,
    cron_pattern TEXT NOT NULL,
    name TEXT,
    payload TEXT,
    headers TEXT,
    created_at TEXT NOT NULL,
    last_fired TEXT,
    retry_count INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    key TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    usage INTEGER DEFAULT 0,
    tier TEXT DEFAULT 'free'
  );

  CREATE INDEX IF NOT EXISTS idx_api_key ON webhooks(api_key);
`);

export const webhookDb = {
  // API Keys
  createApiKey(apiKey) {
    const stmt = db.prepare(`
      INSERT INTO api_keys (key, created_at, tier)
      VALUES (?, ?, ?)
    `);
    stmt.run(apiKey, new Date().toISOString(), 'free');
    return { apiKey, tier: 'free', limit: 5 };
  },

  getApiKey(apiKey) {
    const stmt = db.prepare('SELECT * FROM api_keys WHERE key = ?');
    const row = stmt.get(apiKey);
    if (!row) return null;

    return {
      key: row.key,
      created: row.created_at,
      usage: row.usage,
      tier: row.tier,
      limit: row.tier === 'free' ? 5 : row.tier === 'starter' ? 25 : row.tier === 'pro' ? 100 : 500
    };
  },

  // Webhooks
  createWebhook(webhook) {
    const stmt = db.prepare(`
      INSERT INTO webhooks (id, api_key, url, cron_pattern, name, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      webhook.id,
      webhook.apiKey,
      webhook.url,
      webhook.cronPattern,
      webhook.name,
      new Date().toISOString()
    );

    return webhook;
  },

  getAllWebhooks(apiKey) {
    const stmt = db.prepare('SELECT * FROM webhooks WHERE api_key = ?');
    const rows = stmt.all(apiKey);

    return rows.map(row => ({
      id: row.id,
      url: row.url,
      cronPattern: row.cron_pattern,
      name: row.name,
      created: row.created_at,
      lastFired: row.last_fired,
      retryCount: row.retry_count
    }));
  },

  getWebhook(id) {
    const stmt = db.prepare('SELECT * FROM webhooks WHERE id = ?');
    const row = stmt.get(id);
    if (!row) return null;

    return {
      id: row.id,
      apiKey: row.api_key,
      url: row.url,
      cronPattern: row.cron_pattern,
      name: row.name,
      created: row.created_at,
      lastFired: row.last_fired,
      retryCount: row.retry_count
    };
  },

  deleteWebhook(id) {
    const stmt = db.prepare('DELETE FROM webhooks WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  },

  updateWebhookFired(id, success) {
    const webhook = this.getWebhook(id);
    if (!webhook) return;

    const stmt = db.prepare(`
      UPDATE webhooks
      SET last_fired = ?, retry_count = ?
      WHERE id = ?
    `);

    stmt.run(
      new Date().toISOString(),
      success ? 0 : webhook.retryCount + 1,
      id
    );
  },

  getWebhookCount(apiKey) {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM webhooks WHERE api_key = ?');
    return stmt.get(apiKey).count;
  },

  // Get all webhooks for restoration on startup
  getAllActiveWebhooks() {
    const stmt = db.prepare('SELECT * FROM webhooks');
    const rows = stmt.all();

    return rows.map(row => ({
      id: row.id,
      apiKey: row.api_key,
      url: row.url,
      cronPattern: row.cron_pattern,
      name: row.name,
      created: row.created_at,
      lastFired: row.last_fired,
      retryCount: row.retry_count
    }));
  }
};

export default webhookDb;
