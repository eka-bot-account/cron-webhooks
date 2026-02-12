const express = require('express');
const cron = require('node-cron');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();
const axios = require('axios');

const app = express();
app.use(express.json());

// Initialize SQLite database
const db = new sqlite3.Database('./webhooks.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS webhooks (
    id TEXT PRIMARY KEY,
    api_key TEXT NOT NULL,
    url TEXT NOT NULL,
    cron_pattern TEXT NOT NULL,
    payload TEXT,
    tier TEXT DEFAULT 'free',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  
  db.run(`CREATE TABLE IF NOT EXISTS executions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    webhook_id TEXT NOT NULL,
    status TEXT NOT NULL,
    response_time_ms INTEGER,
    error TEXT,
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (webhook_id) REFERENCES webhooks(id)
  )`);
});

// Active cron jobs (in-memory scheduler)
const activeJobs = new Map();

// Tier limits
const TIER_LIMITS = {
  free: 5,
  starter: 25,
  pro: 100,
  business: 500
};

// API key middleware
const authenticate = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'Missing API key' });
  }
  req.apiKey = apiKey;
  next();
};

// Execute webhook with retry logic
async function executeWebhook(webhook, attempt = 1) {
  const maxAttempts = 3;
  const startTime = Date.now();
  
  try {
    const payload = webhook.payload ? JSON.parse(webhook.payload) : {};
    const response = await axios.post(webhook.url, payload, { timeout: 10000 });
    const responseTime = Date.now() - startTime;
    
    // Log successful execution
    db.run(
      `INSERT INTO executions (webhook_id, status, response_time_ms) VALUES (?, ?, ?)`,
      [webhook.id, 'success', responseTime]
    );
    
    console.log(`✓ Webhook ${webhook.id} fired successfully (${responseTime}ms)`);
    return true;
  } catch (error) {
    const responseTime = Date.now() - startTime;
    
    if (attempt < maxAttempts) {
      // Exponential backoff: 2^attempt seconds
      const delay = Math.pow(2, attempt) * 1000;
      console.log(`✗ Webhook ${webhook.id} failed (attempt ${attempt}/${maxAttempts}), retrying in ${delay}ms...`);
      
      await new Promise(resolve => setTimeout(resolve, delay));
      return executeWebhook(webhook, attempt + 1);
    } else {
      // Log final failure
      db.run(
        `INSERT INTO executions (webhook_id, status, response_time_ms, error) VALUES (?, ?, ?, ?)`,
        [webhook.id, 'failed', responseTime, error.message]
      );
      
      console.error(`✗ Webhook ${webhook.id} failed after ${maxAttempts} attempts: ${error.message}`);
      return false;
    }
  }
}

// Schedule a webhook
function scheduleWebhook(webhook) {
  if (activeJobs.has(webhook.id)) {
    activeJobs.get(webhook.id).stop();
  }
  
  const job = cron.schedule(webhook.cron_pattern, () => {
    executeWebhook(webhook);
  });
  
  activeJobs.set(webhook.id, job);
  console.log(`Scheduled webhook ${webhook.id} with pattern: ${webhook.cron_pattern}`);
}

// Load existing webhooks on startup
db.all(`SELECT * FROM webhooks`, [], (err, rows) => {
  if (err) {
    console.error('Error loading webhooks:', err);
    return;
  }
  
  rows.forEach(webhook => {
    scheduleWebhook(webhook);
  });
  
  console.log(`Loaded ${rows.length} webhooks from database`);
});

// POST /webhooks - Create new webhook
app.post('/webhooks', authenticate, (req, res) => {
  const { url, cron_pattern, payload, tier = 'free' } = req.body;
  
  // Validate inputs
  if (!url || !cron_pattern) {
    return res.status(400).json({ error: 'Missing required fields: url, cron_pattern' });
  }
  
  if (!cron.validate(cron_pattern)) {
    return res.status(400).json({ error: 'Invalid cron pattern' });
  }
  
  // Check tier limits
  db.get(
    `SELECT COUNT(*) as count FROM webhooks WHERE api_key = ?`,
    [req.apiKey],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      
      const limit = TIER_LIMITS[tier] || TIER_LIMITS.free;
      if (row.count >= limit) {
        return res.status(403).json({ 
          error: `Tier limit reached (${limit} webhooks for ${tier} tier)` 
        });
      }
      
      // Create webhook
      const id = crypto.randomBytes(16).toString('hex');
      const webhook = {
        id,
        api_key: req.apiKey,
        url,
        cron_pattern,
        payload: payload ? JSON.stringify(payload) : null,
        tier
      };
      
      db.run(
        `INSERT INTO webhooks (id, api_key, url, cron_pattern, payload, tier) VALUES (?, ?, ?, ?, ?, ?)`,
        [webhook.id, webhook.api_key, webhook.url, webhook.cron_pattern, webhook.payload, webhook.tier],
        (err) => {
          if (err) {
            return res.status(500).json({ error: 'Failed to create webhook' });
          }
          
          scheduleWebhook(webhook);
          
          res.status(201).json({
            id: webhook.id,
            url: webhook.url,
            cron_pattern: webhook.cron_pattern,
            tier: webhook.tier,
            message: 'Webhook scheduled successfully'
          });
        }
      );
    }
  );
});

// GET /webhooks - List all webhooks for API key
app.get('/webhooks', authenticate, (req, res) => {
  db.all(
    `SELECT id, url, cron_pattern, tier, created_at FROM webhooks WHERE api_key = ?`,
    [req.apiKey],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      
      res.json({ webhooks: rows });
    }
  );
});

// GET /webhooks/:id/stats - Get webhook statistics
app.get('/webhooks/:id/stats', authenticate, (req, res) => {
  const { id } = req.params;
  
  // Verify ownership
  db.get(
    `SELECT * FROM webhooks WHERE id = ? AND api_key = ?`,
    [id, req.apiKey],
    (err, webhook) => {
      if (err || !webhook) {
        return res.status(404).json({ error: 'Webhook not found' });
      }
      
      // Get execution statistics
      db.all(
        `SELECT 
          COUNT(*) as total_executions,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
          AVG(response_time_ms) as avg_response_time_ms
        FROM executions WHERE webhook_id = ?`,
        [id],
        (err, stats) => {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }
          
          res.json({
            webhook_id: id,
            statistics: stats[0]
          });
        }
      );
    }
  );
});

// DELETE /webhooks/:id - Delete webhook
app.delete('/webhooks/:id', authenticate, (req, res) => {
  const { id } = req.params;
  
  db.get(
    `SELECT * FROM webhooks WHERE id = ? AND api_key = ?`,
    [id, req.apiKey],
    (err, webhook) => {
      if (err || !webhook) {
        return res.status(404).json({ error: 'Webhook not found' });
      }
      
      // Stop cron job
      if (activeJobs.has(id)) {
        activeJobs.get(id).stop();
        activeJobs.delete(id);
      }
      
      // Delete from database
      db.run(`DELETE FROM webhooks WHERE id = ?`, [id], (err) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to delete webhook' });
        }
        
        res.json({ message: 'Webhook deleted successfully' });
      });
    }
  );
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    active_webhooks: activeJobs.size,
    timestamp: new Date().toISOString()
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, stopping cron jobs...');
  activeJobs.forEach(job => job.stop());
  db.close();
  process.exit(0);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Cron-Webhooks server running on port ${PORT}`);
});
