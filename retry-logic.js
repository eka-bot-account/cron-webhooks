// Exponential backoff retry logic for webhook delivery
// Retries failed webhooks with increasing delays

import fetch from 'node-fetch';

class WebhookRetrier {
  constructor(store, config = {}) {
    this.store = store;
    this.maxRetries = config.maxRetries || 3;
    this.initialDelay = config.initialDelay || 1000; // 1 second
    this.maxDelay = config.maxDelay || 60000; // 1 minute
    this.backoffMultiplier = config.backoffMultiplier || 2;
  }

  async executeWithRetry(webhook) {
    let lastError = null;
    let attempt = 0;
    
    while (attempt <= this.maxRetries) {
      try {
        const startTime = Date.now();
        const response = await this.sendWebhook(webhook);
        const responseTime = Date.now() - startTime;

        // Success
        if (response.status >= 200 && response.status < 300) {
          this.store.logExecution(webhook.id, response.status, null, responseTime);
          return { success: true, status: response.status, attempt };
        }

        // HTTP error but got response
        lastError = `HTTP ${response.status}`;
        this.store.logExecution(webhook.id, response.status, lastError, responseTime);

        // Don't retry 4xx client errors (except 429 rate limit)
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          return { success: false, error: lastError, attempt, finalFailure: true };
        }

      } catch (error) {
        // Network error or timeout
        lastError = error.message;
        this.store.logExecution(webhook.id, null, lastError, null);
      }

      // If we haven't succeeded, retry with exponential backoff
      attempt++;
      if (attempt <= this.maxRetries) {
        const delay = this.calculateDelay(attempt);
        await this.sleep(delay);
      }
    }

    return { success: false, error: lastError, attempt: this.maxRetries, exhaustedRetries: true };
  }

  async sendWebhook(webhook) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

    try {
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Cron-Webhooks/1.0',
          ...webhook.headers
        },
        body: JSON.stringify(webhook.payload),
        signal: controller.signal
      });

      return response;
    } finally {
      clearTimeout(timeout);
    }
  }

  calculateDelay(attempt) {
    const delay = this.initialDelay * Math.pow(this.backoffMultiplier, attempt - 1);
    const jitter = Math.random() * 0.3 * delay; // Add ±30% jitter
    return Math.min(delay + jitter, this.maxDelay);
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export default WebhookRetrier;
