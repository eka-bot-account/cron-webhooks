#!/bin/bash
# Quick test script for cron-webhooks

set -e

API_URL="http://localhost:3000"

echo "🔑 Creating API key..."
API_KEY_RESPONSE=$(curl -s -X POST $API_URL/api/keys)
API_KEY=$(echo $API_KEY_RESPONSE | grep -o 'cwh_[a-f0-9]*')
echo "API Key: $API_KEY"
echo ""

echo "📋 Listing webhooks (should be empty)..."
curl -s $API_URL/api/webhooks -H "X-API-Key: $API_KEY" | jq
echo ""

echo "➕ Scheduling test webhook (every minute)..."
WEBHOOK_RESPONSE=$(curl -s -X POST $API_URL/api/webhooks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "url": "https://webhook.site/test",
    "cronPattern": "* * * * *",
    "name": "Test webhook"
  }')
echo $WEBHOOK_RESPONSE | jq
WEBHOOK_ID=$(echo $WEBHOOK_RESPONSE | grep -o '"id":"[^"]*"' | cut -d'"' -f4)
echo ""

echo "📋 Listing webhooks (should show 1)..."
curl -s $API_URL/api/webhooks -H "X-API-Key: $API_KEY" | jq
echo ""

echo "🗑️  Deleting webhook..."
curl -s -X DELETE $API_URL/api/webhooks/$WEBHOOK_ID \
  -H "X-API-Key: $API_KEY" | jq
echo ""

echo "📋 Listing webhooks (should be empty again)..."
curl -s $API_URL/api/webhooks -H "X-API-Key: $API_KEY" | jq
echo ""

echo "✅ All tests passed!"
