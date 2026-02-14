#!/usr/bin/env bun
/* global fetch */

/**
 * Direct OpenCode Server Communication Test
 * Tests various endpoints to diagnose connection and response issues
 */

import { createOpencodeClient } from "@opencode-ai/sdk";

const OPENCODE_SERVER = process.env.OPENCODE_SERVER_URL || 'http://localhost:8080';
const MODEL = process.env.MODEL || 'openai/gpt-4o';

console.log('='.repeat(60));
console.log('OpenCode Server Direct Communication Test');
console.log('='.repeat(60));
console.log(`Server: ${OPENCODE_SERVER}`);
console.log(`Model: ${MODEL}`);
console.log('='.repeat(60));
console.log();

const [providerID, ...modelParts] = MODEL.split('/');
const modelID = modelParts.join('/');

const client = createOpencodeClient({
  baseUrl: OPENCODE_SERVER,
});

// Test 1: Server Health Check
async function testServerHealth() {
  console.log('[1] Testing server health...');
  try {
    const response = await fetch(OPENCODE_SERVER);
    console.log(`✅ Server is reachable (HTTP ${response.status})`);
    return true;
  } catch (error) {
    console.log(`❌ Server is not reachable: ${error.message}`);
    return false;
  }
}

// Test 2: List Sessions
async function testListSessions() {
  console.log('\n[2] Testing session list...');
  try {
    const response = await client.session.list();
    if (response.error) {
      console.log(`❌ Failed to list sessions: ${JSON.stringify(response.error)}`);
      return false;
    }
    console.log(`✅ Session list retrieved: ${response.data?.length || 0} sessions`);
    return true;
  } catch (error) {
    console.log(`❌ Error listing sessions: ${error.message}`);
    return false;
  }
}

// Test 3: Create Session
async function testCreateSession() {
  console.log('\n[3] Testing session creation...');
  try {
    const response = await client.session.create();
    if (response.error) {
      console.log(`❌ Failed to create session: ${JSON.stringify(response.error)}`);
      return null;
    }
    console.log(`✅ Session created: ${response.data.id}`);
    console.log(`   Version: ${response.data.version}`);
    console.log(`   Directory: ${response.data.directory}`);
    return response.data;
  } catch (error) {
    console.log(`❌ Error creating session: ${error.message}`);
    return null;
  }
}

// Test 4: Simple Chat (without model - let server use defaults)
async function testSimpleChatNoModel(sessionId) {
  console.log('\n[4] Testing simple chat WITHOUT model parameters...');
  try {
    console.log('   Sending: "echo test123"');
    const startTime = Date.now();
    
    const response = await Promise.race([
      client.session.chat({
        path: { id: sessionId },
        body: {
          parts: [{ type: 'text', text: 'echo test123' }]
        }
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout after 30s')), 30000)
      )
    ]);
    
    const elapsed = Date.now() - startTime;
    
    if (response.error) {
      console.log(`❌ Chat failed: ${JSON.stringify(response.error)}`);
      return false;
    }
    
    const textPart = response.data.parts?.findLast(p => p.type === 'text');
    console.log(`✅ Chat succeeded in ${elapsed}ms`);
    console.log(`   Response: ${textPart?.text?.substring(0, 100) || 'No text'}`);
    return true;
  } catch (error) {
    console.log(`❌ Error in chat: ${error.message}`);
    return false;
  }
}

// Test 5: Chat with Model Parameters
async function testChatWithModel(sessionId) {
  console.log('\n[5] Testing chat WITH model parameters...');
  try {
    console.log(`   Provider: ${providerID}`);
    console.log(`   Model: ${modelID}`);
    console.log('   Sending: "Say hello"');
    
    const startTime = Date.now();
    
    const response = await Promise.race([
      client.session.chat({
        path: { id: sessionId },
        body: {
          providerID,
          modelID,
          parts: [{ type: 'text', text: 'Say hello and nothing else' }]
        }
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout after 30s')), 30000)
      )
    ]);
    
    const elapsed = Date.now() - startTime;
    
    if (response.error) {
      console.log(`❌ Chat failed: ${JSON.stringify(response.error)}`);
      return false;
    }
    
    const textPart = response.data.parts?.findLast(p => p.type === 'text');
    console.log(`✅ Chat succeeded in ${elapsed}ms`);
    console.log(`   Response: ${textPart?.text?.substring(0, 100) || 'No text'}`);
    return true;
  } catch (error) {
    console.log(`❌ Error in chat: ${error.message}`);
    return false;
  }
}

// Test 6: Check Available Models/Providers
async function testListProviders() {
  console.log('\n[6] Testing provider list...');
  try {
    const response = await client.provider.list();
    if (response.error) {
      console.log(`❌ Failed to list providers: ${JSON.stringify(response.error)}`);
      return false;
    }
    console.log(`✅ Providers retrieved: ${response.data?.length || 0} providers`);
    if (response.data && response.data.length > 0) {
      response.data.forEach(provider => {
        console.log(`   - ${provider.id}: ${provider.name}`);
      });
    }
    return true;
  } catch (error) {
    console.log(`❌ Error listing providers: ${error.message}`);
    return false;
  }
}

// Test 7: Delete Session
async function testDeleteSession(sessionId) {
  console.log('\n[7] Testing session deletion...');
  try {
    const response = await client.session.delete({ path: { id: sessionId } });
    if (response.error) {
      console.log(`❌ Failed to delete session: ${JSON.stringify(response.error)}`);
      return false;
    }
    console.log(`✅ Session deleted successfully`);
    return true;
  } catch (error) {
    console.log(`❌ Error deleting session: ${error.message}`);
    return false;
  }
}

// Main Test Runner
async function runAllTests() {
  const results = {
    passed: 0,
    failed: 0,
    total: 0
  };

  let sessionId = null;

  try {
    // Test 1: Server Health
    results.total++;
    if (await testServerHealth()) {
      results.passed++;
    } else {
      results.failed++;
      console.log('\n⚠️  Server is not reachable. Stopping tests.');
      return results;
    }

    // Test 2: List Sessions
    results.total++;
    if (await testListSessions()) {
      results.passed++;
    } else {
      results.failed++;
    }

    // Test 3: Create Session
    results.total++;
    const session = await testCreateSession();
    if (session) {
      results.passed++;
      sessionId = session.id;
    } else {
      results.failed++;
      console.log('\n⚠️  Cannot create session. Stopping tests.');
      return results;
    }

    // Test 4: Simple Chat (no model)
    results.total++;
    if (await testSimpleChatNoModel(sessionId)) {
      results.passed++;
    } else {
      results.failed++;
    }

    // Test 5: Chat with Model
    results.total++;
    if (await testChatWithModel(sessionId)) {
      results.passed++;
    } else {
      results.failed++;
    }

    // Test 6: List Providers
    results.total++;
    if (await testListProviders()) {
      results.passed++;
    } else {
      results.failed++;
    }

    // Test 7: Delete Session
    if (sessionId) {
      results.total++;
      if (await testDeleteSession(sessionId)) {
        results.passed++;
      } else {
        results.failed++;
      }
    }

  } catch (error) {
    console.error('\n❌ Unexpected error during tests:', error);
  }

  // Print Summary
  console.log('\n' + '='.repeat(60));
  console.log('Test Results Summary');
  console.log('='.repeat(60));
  console.log(`Total Tests: ${results.total}`);
  console.log(`✅ Passed: ${results.passed}`);
  console.log(`❌ Failed: ${results.failed}`);
  console.log(`Success Rate: ${((results.passed / results.total) * 100).toFixed(1)}%`);
  console.log('='.repeat(60));

  if (results.failed === 0) {
    console.log('\n🎉 All tests passed! OpenCode server is working correctly.');
  } else if (results.passed === 0) {
    console.log('\n⚠️  All tests failed. Check OpenCode server configuration.');
  } else {
    console.log('\n⚠️  Some tests failed. Review the output above for details.');
  }

  return results;
}

// Run tests
runAllTests().then(results => {
  process.exit(results.failed > 0 ? 1 : 0);
}).catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
