import express from 'express';
import cron from 'node-cron';
import { randomUUID } from 'crypto';
import webhookDb from './db.js';

const app = express();
app.use(express.json());

// In-memory job references (reconstructed on startup)
const scheduledJobs = new Map();

// Retry configuration
const RETRY_DELAYS = [60000, 300000, 900000, 3600000]; // 1m, 5m, 15m, 1hr
const MAX_RETRIES = RETRY_DELAYS.length;

// Restore webhooks from database on startup
function restoreWebhooks() {
  const webhooks = webhookDb.getAllActiveWebhooks();
  console.log(`Restoring ${webhooks.length} webhooks from database...`);

  for (const webhook of webhooks) {
    scheduleWebhookJob(webhook);
  }

  console.log(`✓ Restored ${scheduledJobs.size} active webhooks`);
}

// Schedule a webhook job with retry logic
function scheduleWebhookJob(webhook) {
  const task = cron.schedule(webhook.cronPattern, async () => {
    await fireWebhook(webhook);
  });

  scheduledJobs.set(webhook.id, { ...webhook, task });
}

// Fire webhook with exponential backoff retry
async function fireWebhook(webhook, retryAttempt = 0) {
  console.log(`[${new Date().toISOString()}] Firing webhook ${webhook.id}: ${webhook.url}`);

  try {
    const response = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-ID': webhook.id,
        'User-Agent': 'cron-webhooks/1.0'
      },
      body: JSON.stringify({
        webhookId: webhook.id,
        firedAt: new Date().toISOString()
      }),
      timeout: 10000
    });

    if (response.ok) {
      console.log(`[${webhook.id}] ✓ Success: ${response.status}`);
      webhookDb.updateWebhookFired(webhook.id, true);
    } else {
      throw new Error(`HTTP ${response.status}`);
    }
  } catch (error) {
    console.error(`[${webhook.id}] ✗ Error:`, error.message);

    if (retryAttempt < MAX_RETRIES) {
      const delay = RETRY_DELAYS[retryAttempt];
      console.log(`[${webhook.id}] Retrying in ${delay / 1000}s (attempt ${retryAttempt + 1}/${MAX_RETRIES})`);

      webhookDb.updateWebhookFired(webhook.id, false);

      setTimeout(() => {
        fireWebhook(webhook, retryAttempt + 1);
      }, delay);
    } else {
      console.error(`[${webhook.id}] ✗ Max retries exceeded, giving up`);
      webhookDb.updateWebhookFired(webhook.id, false);
    }
  }
}

// Simple API key generation
function generateApiKey() {
  return `cwh_${randomUUID().replace(/-/g, '')}`;
}

// Create API key
app.post('/api/keys', (req, res) => {
  const apiKey = generateApiKey();
  const keyData = webhookDb.createApiKey(apiKey);
  res.json(keyData);
});

// Auth middleware
function requireAuth(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'Missing X-API-Key header' });
  }

  const keyData = webhookDb.getApiKey(apiKey);
  if (!keyData) {
    return res.status(401).json({ error: 'Invalid API key' });
  }

  req.apiKey = apiKey;
  req.keyData = keyData;
  next();
}

// Schedule webhook
app.post('/api/webhooks', requireAuth, (req, res) => {
  const { url, cronPattern, name } = req.body;

  if (!url || !cronPattern) {
    return res.status(400).json({ error: 'url and cronPattern required' });
  }

  // Validate cron pattern
  if (!cron.validate(cronPattern)) {
    return res.status(400).json({ error: 'Invalid cron pattern' });
  }

  // Check usage limit
  const currentCount = webhookDb.getWebhookCount(req.apiKey);
  if (currentCount >= req.keyData.limit) {
    return res.status(403).json({ 
      error: `Limit reached (${req.keyData.limit} scheduled webhooks)` 
    });
  }

  const webhook = {
    id: randomUUID(),
    apiKey: req.apiKey,
    url,
    cronPattern,
    name: name || url
  };

  // Save to database
  webhookDb.createWebhook(webhook);

  // Schedule the job
  scheduleWebhookJob(webhook);

  res.json({
    id: webhook.id,
    url: webhook.url,
    cronPattern: webhook.cronPattern,
    name: webhook.name,
    created: new Date().toISOString()
  });
});

// List webhooks
app.get('/api/webhooks', requireAuth, (req, res) => {
  const webhooks = webhookDb.getAllWebhooks(req.apiKey);

  res.json({
    webhooks,
    usage: webhooks.length,
    limit: req.keyData.limit
  });
});

// Delete webhook
app.delete('/api/webhooks/:id', requireAuth, (req, res) => {
  const webhook = webhookDb.getWebhook(req.params.id);

  if (!webhook) {
    return res.status(404).json({ error: 'Webhook not found' });
  }

  if (webhook.apiKey !== req.apiKey) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  // Stop the cron job
  const job = scheduledJobs.get(req.params.id);
  if (job?.task) {
    job.task.stop();
  }
  scheduledJobs.delete(req.params.id);

  // Delete from database
  webhookDb.deleteWebhook(req.params.id);

  res.json({ message: 'Webhook deleted' });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok',
    activeWebhooks: scheduledJobs.size,
    uptime: process.uptime()
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Cron-Webhooks API running on port ${PORT}`);
  
  // Restore webhooks from database
  restoreWebhooks();
});
