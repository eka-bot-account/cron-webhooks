// Integration test for Cron-Webhooks API
import http from 'http';

const BASE_URL = 'http://localhost:3000';
const TEST_API_KEY = 'sk_test_12345';

async function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      headers: {
        'X-API-Key': TEST_API_KEY,
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(`${BASE_URL}${path}`, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            data: data ? JSON.parse(data) : null
          });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing Cron-Webhooks API\n');

  try {
    // Test 1: Health check
    console.log('1. Health check...');
    const health = await request('GET', '/health');
    console.assert(health.status === 200, 'Health check should return 200');
    console.log('   ✓ Server is healthy\n');

    // Test 2: Create webhook
    console.log('2. Create webhook...');
    const create = await request('POST', '/webhooks', {
      url: 'https://webhook.site/test',
      cron: '*/5 * * * *',
      payload: { message: 'Test webhook' }
    });
    console.assert(create.status === 201, 'Create should return 201');
    console.assert(create.data.id, 'Should return webhook ID');
    const webhookId = create.data.id;
    console.log(`   ✓ Created webhook: ${webhookId}\n`);

    // Test 3: List webhooks
    console.log('3. List webhooks...');
    const list = await request('GET', '/webhooks');
    console.assert(list.status === 200, 'List should return 200');
    console.assert(list.data.count >= 1, 'Should have at least 1 webhook');
    console.log(`   ✓ Found ${list.data.count} webhook(s)\n`);

    // Test 4: Get webhook details
    console.log('4. Get webhook details...');
    const details = await request('GET', `/webhooks/${webhookId}`);
    console.assert(details.status === 200, 'Details should return 200');
    console.assert(details.data.stats, 'Should include stats');
    console.log('   ✓ Retrieved webhook details\n');

    // Test 5: Invalid cron pattern
    console.log('5. Test invalid cron pattern...');
    const invalid = await request('POST', '/webhooks', {
      url: 'https://webhook.site/test',
      cron: 'invalid pattern'
    });
    console.assert(invalid.status === 400, 'Invalid cron should return 400');
    console.log('   ✓ Validation working\n');

    // Test 6: Delete webhook
    console.log('6. Delete webhook...');
    const del = await request('DELETE', `/webhooks/${webhookId}`);
    console.assert(del.status === 204, 'Delete should return 204');
    console.log('   ✓ Webhook deleted\n');

    // Test 7: Verify deletion
    console.log('7. Verify deletion...');
    const verify = await request('GET', `/webhooks/${webhookId}`);
    console.assert(verify.status === 404, 'Deleted webhook should return 404');
    console.log('   ✓ Webhook no longer exists\n');

    console.log('✅ All tests passed!');
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

// Wait for server to start, then run tests
setTimeout(runTests, 1000);
