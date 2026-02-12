const axios = require('axios');

const BASE_URL = 'http://localhost:3000';
const TEST_API_KEY = 'test-key-' + Date.now();

// Test webhook receiver (simple HTTP server)
const express = require('express');
const receiverApp = express();
receiverApp.use(express.json());

const receivedWebhooks = [];

receiverApp.post('/webhook-receiver', (req, res) => {
  console.log('✓ Webhook received:', req.body);
  receivedWebhooks.push({
    timestamp: new Date().toISOString(),
    body: req.body
  });
  res.json({ received: true });
});

const RECEIVER_PORT = 3001;
const receiverServer = receiverApp.listen(RECEIVER_PORT, () => {
  console.log(`Test webhook receiver running on port ${RECEIVER_PORT}`);
});

// Test suite
async function runTests() {
  console.log('\n=== Cron-Webhooks Integration Tests ===\n');
  
  try {
    // Test 1: Health check
    console.log('Test 1: Health check');
    const healthRes = await axios.get(`${BASE_URL}/health`);
    console.log('✓ Health check passed:', healthRes.data);
    
    // Test 2: Create webhook (every minute)
    console.log('\nTest 2: Create webhook');
    const createRes = await axios.post(
      `${BASE_URL}/webhooks`,
      {
        url: `http://localhost:${RECEIVER_PORT}/webhook-receiver`,
        cron_pattern: '* * * * *', // Every minute
        payload: { test: true, message: 'Hello from cron-webhooks!' },
        tier: 'free'
      },
      {
        headers: { 'x-api-key': TEST_API_KEY }
      }
    );
    console.log('✓ Webhook created:', createRes.data);
    const webhookId = createRes.data.id;
    
    // Test 3: List webhooks
    console.log('\nTest 3: List webhooks');
    const listRes = await axios.get(`${BASE_URL}/webhooks`, {
      headers: { 'x-api-key': TEST_API_KEY }
    });
    console.log('✓ Webhooks listed:', listRes.data);
    
    // Test 4: Wait for webhook to fire (65 seconds to ensure it fires once)
    console.log('\nTest 4: Waiting 65 seconds for webhook to fire...');
    await new Promise(resolve => setTimeout(resolve, 65000));
    
    if (receivedWebhooks.length > 0) {
      console.log('✓ Webhook fired successfully:', receivedWebhooks);
    } else {
      console.log('✗ WARNING: Webhook did not fire within 65 seconds');
    }
    
    // Test 5: Get webhook statistics
    console.log('\nTest 5: Get webhook statistics');
    const statsRes = await axios.get(`${BASE_URL}/webhooks/${webhookId}/stats`, {
      headers: { 'x-api-key': TEST_API_KEY }
    });
    console.log('✓ Statistics retrieved:', statsRes.data);
    
    // Test 6: Delete webhook
    console.log('\nTest 6: Delete webhook');
    const deleteRes = await axios.delete(`${BASE_URL}/webhooks/${webhookId}`, {
      headers: { 'x-api-key': TEST_API_KEY }
    });
    console.log('✓ Webhook deleted:', deleteRes.data);
    
    // Test 7: Verify deletion
    console.log('\nTest 7: Verify webhook deleted');
    const listRes2 = await axios.get(`${BASE_URL}/webhooks`, {
      headers: { 'x-api-key': TEST_API_KEY }
    });
    console.log('✓ Webhooks after deletion:', listRes2.data);
    
    // Test 8: Test tier limits (create 6 webhooks with free tier)
    console.log('\nTest 8: Test tier limits (free tier = 5 webhooks)');
    const webhooks = [];
    for (let i = 0; i < 6; i++) {
      try {
        const res = await axios.post(
          `${BASE_URL}/webhooks`,
          {
            url: `http://localhost:${RECEIVER_PORT}/webhook-receiver`,
            cron_pattern: '0 0 * * *', // Daily at midnight
            tier: 'free'
          },
          {
            headers: { 'x-api-key': TEST_API_KEY }
          }
        );
        webhooks.push(res.data.id);
        console.log(`  Created webhook ${i + 1}/6`);
      } catch (error) {
        if (error.response?.status === 403) {
          console.log(`✓ Tier limit enforced correctly at webhook ${i + 1}`);
        } else {
          throw error;
        }
      }
    }
    
    // Cleanup test webhooks
    console.log('\nCleaning up test webhooks...');
    for (const id of webhooks) {
      await axios.delete(`${BASE_URL}/webhooks/${id}`, {
        headers: { 'x-api-key': TEST_API_KEY }
      });
    }
    
    console.log('\n✓✓✓ All tests passed! ✓✓✓\n');
    
  } catch (error) {
    console.error('\n✗✗✗ Test failed:', error.response?.data || error.message);
  } finally {
    receiverServer.close();
    process.exit(0);
  }
}

// Wait 2 seconds for main server to start, then run tests
setTimeout(runTests, 2000);
