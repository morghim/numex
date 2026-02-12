#!/usr/bin/env bun
/* global fetch, AbortController */

/**
 * Low-level HTTP test to diagnose OpenCode chat API issues
 */

const OPENCODE_SERVER = 'http://localhost:8080';

console.log('='.repeat(60));
console.log('OpenCode Server Low-Level HTTP Test');
console.log('='.repeat(60));
console.log();

// Test 1: Create Session via HTTP
async function httpCreateSession() {
  console.log('[1] Creating session via HTTP POST...');
  try {
    const response = await fetch(`${OPENCODE_SERVER}/api/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({})
    });

    const data = await response.json();
    console.log(`✅ Session created: ${data.id}`);
    console.log(`   Status: ${response.status}`);
    return data;
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
    return null;
  }
}

// Test 2: Send Chat via HTTP with minimal payload
async function httpChatMinimal(sessionId) {
  console.log('\n[2] Sending minimal chat via HTTP POST...');
  console.log(`   Session: ${sessionId}`);
  
  const payload = {
    parts: [
      {
        type: 'text',
        text: 'echo hello'
      }
    ]
  };
  
  console.log(`   Payload: ${JSON.stringify(payload)}`);
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch(`${OPENCODE_SERVER}/api/session/${sessionId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    console.log(`   Response Status: ${response.status}`);
    console.log(`   Response Headers:`, Object.fromEntries(response.headers.entries()));
    
    if (response.ok) {
      const data = await response.json();
      console.log(`✅ Chat response received`);
      console.log(`   Parts: ${data.parts?.length || 0}`);
      const textPart = data.parts?.findLast(p => p.type === 'text');
      if (textPart) {
        console.log(`   Text: ${textPart.text.substring(0, 100)}`);
      }
      return true;
    } else {
      const text = await response.text();
      console.log(`❌ HTTP ${response.status}: ${text.substring(0, 200)}`);
      return false;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log(`❌ Request timed out after 10s`);
    } else {
      console.log(`❌ Error: ${error.message}`);
    }
    return false;
  }
}

// Test 3: Send Chat with Model Parameters
async function httpChatWithModel(sessionId) {
  console.log('\n[3] Sending chat with model parameters...');
  console.log(`   Session: ${sessionId}`);
  
  const payload = {
    providerID: 'openai',
    modelID: 'gpt-4o',
    parts: [
      {
        type: 'text',
        text: 'Say "test" and nothing else'
      }
    ]
  };
  
  console.log(`   Payload: ${JSON.stringify(payload, null, 2)}`);
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch(`${OPENCODE_SERVER}/api/session/${sessionId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    console.log(`   Response Status: ${response.status}`);
    
    if (response.ok) {
      const data = await response.json();
      console.log(`✅ Chat response received`);
      console.log(`   Parts: ${data.parts?.length || 0}`);
      const textPart = data.parts?.findLast(p => p.type === 'text');
      if (textPart) {
        console.log(`   Text: ${textPart.text.substring(0, 100)}`);
      }
      return true;
    } else {
      const text = await response.text();
      console.log(`❌ HTTP ${response.status}: ${text.substring(0, 200)}`);
      return false;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log(`❌ Request timed out after 10s`);
    } else {
      console.log(`❌ Error: ${error.message}`);
    }
    return false;
  }
}

// Test 4: Check API endpoints
async function httpCheckEndpoints() {
  console.log('\n[4] Checking API endpoints...');
  
  const endpoints = [
    '/api/session',
    '/api/provider',
    '/api/agent',
  ];
  
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(`${OPENCODE_SERVER}${endpoint}`);
      console.log(`   ${endpoint}: HTTP ${response.status}`);
    } catch (error) {
      console.log(`   ${endpoint}: Error - ${error.message}`);
    }
  }
}

// Test 5: Delete Session
async function httpDeleteSession(sessionId) {
  console.log(`\n[5] Deleting session ${sessionId}...`);
  try {
    const response = await fetch(`${OPENCODE_SERVER}/api/session/${sessionId}`, {
      method: 'DELETE',
    });
    console.log(`✅ Session deleted: HTTP ${response.status}`);
    return true;
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
    return false;
  }
}

// Main
async function main() {
  let sessionId = null;
  
  try {
    const session = await httpCreateSession();
    if (!session) {
      console.log('\n⚠️  Cannot proceed without session');
      return;
    }
    sessionId = session.id;
    
    await httpChatMinimal(sessionId);
    await httpChatWithModel(sessionId);
    await httpCheckEndpoints();
    
    if (sessionId) {
      await httpDeleteSession(sessionId);
    }
    
  } catch (error) {
    console.error('\n❌ Fatal error:', error);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('Test Complete');
  console.log('='.repeat(60));
}

main();
