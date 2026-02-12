# Cron-Webhooks Usage Guide

## Quick Start

### 1. Install dependencies
```bash
cd projects/cron-webhooks
npm install
```

### 2. Start the server
```bash
npm start
# or for development with auto-reload:
npm run dev
```

Server runs on `http://localhost:3000`

### 3. Create an API key
```bash
curl -X POST http://localhost:3000/api/keys
```

Response:
```json
{
  "apiKey": "cwh_a1b2c3d4e5f6..."
}
```

### 4. Schedule a webhook
```bash
curl -X POST http://localhost:3000/api/webhooks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: cwh_a1b2c3d4e5f6..." \
  -d '{
    "url": "https://webhook.site/your-unique-url",
    "cronPattern": "*/5 * * * *",
    "name": "Every 5 minutes test"
  }'
```

Response:
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "url": "https://webhook.site/your-unique-url",
  "cronPattern": "*/5 * * * *",
  "name": "Every 5 minutes test",
  "created": "2026-02-11T07:30:00.000Z"
}
```

### 5. List your webhooks
```bash
curl http://localhost:3000/api/webhooks \
  -H "X-API-Key: cwh_a1b2c3d4e5f6..."
```

### 6. Delete a webhook
```bash
curl -X DELETE http://localhost:3000/api/webhooks/550e8400-e29b-41d4-a716-446655440000 \
  -H "X-API-Key: cwh_a1b2c3d4e5f6..."
```

## Cron Pattern Examples

```
*/5 * * * *     # Every 5 minutes
0 * * * *       # Every hour at :00
0 9 * * *       # Every day at 9:00 AM
0 0 * * 0       # Every Sunday at midnight
0 0 1 * *       # First day of every month
```

## Webhook Payload

When your webhook is triggered, you'll receive:

```json
{
  "webhookId": "550e8400-e29b-41d4-a716-446655440000",
  "firedAt": "2026-02-11T07:35:00.000Z"
}
```

Headers:
- `Content-Type: application/json`
- `X-Webhook-ID: 550e8400-e29b-41d4-a716-446655440000`
- `User-Agent: cron-webhooks/1.0`

## Limits

**Free tier** (default): 5 scheduled webhooks

## Testing

1. Get a test webhook URL: https://webhook.site
2. Schedule a webhook to fire every minute: `"cronPattern": "* * * * *"`
3. Watch the webhook.site dashboard for incoming requests
4. Delete when done testing

## Current Limitations (MVP)

- ⚠️ In-memory storage (webhooks lost on restart)
- ⚠️ No retry logic for failed deliveries
- ⚠️ No delivery history/logs
- ⚠️ No webhook authentication

These will be added in sessions 2-3.
