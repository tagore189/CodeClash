const fetch = require('node-fetch');

const API_BASE = 'http://localhost:5000/api';

async function testProfileEndpoints() {
  console.log('🧪 Testing Profile Endpoints...\n');

  try {
    // Test 1: Check if server is running
    console.log('1. Testing server health...');
    const healthResponse = await fetch(`${API_BASE.replace('/api', '')}`);
    const healthData = await healthResponse.json();
    console.log('✅ Server is running:', healthData);

    // Test 2: Test contact endpoint (no auth required)
    console.log('\n2. Testing contact endpoint...');
    const contactData = {
      name: 'Test User',
      email: 'test@example.com',
      message: 'This is a test message'
    };

    const contactResponse = await fetch(`${API_BASE}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contactData)
    });

    if (contactResponse.ok) {
      const contactResult = await contactResponse.json();
      console.log('✅ Contact message saved:', contactResult);
    } else {
      console.log('❌ Contact failed:', await contactResponse.text());
    }

    // Test 3: Test profile endpoint without auth (should fail)
    console.log('\n3. Testing profile endpoint without auth...');
    const profileResponse = await fetch(`${API_BASE}/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testuser' })
    });

    if (profileResponse.status === 401) {
      console.log('✅ Profile endpoint correctly requires authentication');
    } else {
      console.log('❌ Profile endpoint should require auth, got:', profileResponse.status);
    }

    // Test 4: Test getting all profiles (should work without auth)
    console.log('\n4. Testing get all profiles...');
    const allProfilesResponse = await fetch(`${API_BASE}/profile`);
    if (allProfilesResponse.ok) {
      const profiles = await allProfilesResponse.json();
      console.log('✅ Got profiles:', profiles.length, 'profiles found');
    } else {
      console.log('❌ Failed to get profiles:', await allProfilesResponse.text());
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testProfileEndpoints();
