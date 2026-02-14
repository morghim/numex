#!/usr/bin/env bun
/* global fetch, AbortController */

/**
 * Test OpenCode Server using CORRECT API endpoints from documentation
 * Based on: https://opencode.ai/docs/server/
 */

const OPENCODE_SERVER = process.env.OPENCODE_SERVER_URL || 'http://localhost:4096';

console.log('='.repeat(60));
console.log('OpenCode Server API Test (Correct Endpoints)');
console.log('='.repeat(60));
console.log(`Server: ${OPENCODE_SERVER}`);
console.log('Based on: https://opencode.ai/docs/server/');
console.log('='.repeat(60));
console.log();

async function test() {
  let sessionId = null;
  
  try {
    // Test 1: Health Check
    console.log('[1] Testing server health...');
    const healthRes = await fetch(`${OPENCODE_SERVER}/global/health`);
    if (healthRes.ok) {
      const health = await healthRes.json();
      console.log(`✅ Server is healthy`);
      console.log(`   Version: ${health.version}`);
    } else {
      console.log(`❌ Health check failed: HTTP ${healthRes.status}`);
    }
    
    // Test 2: Create Session
    console.log('\n[2] Creating session...');
    const createRes = await fetch(`${OPENCODE_SERVER}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    
    if (!createRes.ok) {
      console.log(`❌ Session creation failed: HTTP ${createRes.status}`);
      return;
    }
    
    const session = await createRes.json();
    sessionId = session.id;
    console.log(`✅ Session created: ${sessionId}`);
    console.log(`   Version: ${session.version}`);
    console.log(`   Directory: ${session.directory}`);
    
    // Test 3: Send Message (correct endpoint)
    console.log('\n[3] Sending message using /session/:id/message...');
    console.log('   Model: anthropic/claude-3-5-sonnet-20241022');
    console.log('   Message: "Say hello and nothing else"');
    
    const messagePayload = {
      model: {
        providerID: 'anthropic',
        modelID: 'claude-3-5-sonnet-20241022'
      },
      parts: [
        { 
          type: 'text', 
          text: 'Say "hello" and nothing else' 
        }
      ]
    };
    
    console.log('   Waiting for response (60s timeout)...');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    
    try {
      const messageRes = await fetch(`${OPENCODE_SERVER}/session/${sessionId}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messagePayload),
        signal: controller.signal
      });
      
      clearTimeout(timeout);
      
      if (messageRes.ok) {
        const response = await messageRes.json();
        console.log(`✅ Message succeeded!`);
        if (response.info?.id) {
          console.log(`   Message ID: ${response.info.id}`);
        }
        console.log(`   Parts: ${response.parts?.length || 0}`);
        
        const textPart = response.parts?.findLast(p => p.type === 'text');
        if (textPart) {
          console.log(`   Response: ${textPart.text.substring(0, 100)}`);
        }
      } else {
        const errorText = await messageRes.text();
        console.log(`❌ Message failed: HTTP ${messageRes.status}`);
        console.log(`   Error: ${errorText.substring(0, 300)}`);
      }
    } catch (error) {
      clearTimeout(timeout);
      if (error.name === 'AbortError') {
        console.log(`❌ Message timed out after 60s`);
      } else {
        console.log(`❌ Error: ${error.message}`);
      }
    }
    
    // Test 4: List messages
    console.log('\n[4] Listing messages in session...');
    const messagesRes = await fetch(`${OPENCODE_SERVER}/session/${sessionId}/message`);
    if (messagesRes.ok) {
      const messages = await messagesRes.json();
      console.log(`✅ Messages retrieved: ${messages.length} messages`);
    } else {
      console.log(`❌ Failed to list messages`);
    }
    
    // Test 5: Get session details
    console.log('\n[5] Getting session details...');
    const sessionRes = await fetch(`${OPENCODE_SERVER}/session/${sessionId}`);
    if (sessionRes.ok) {
      const details = await sessionRes.json();
      console.log(`✅ Session details retrieved`);
      console.log(`   Title: ${details.title}`);
      if (details.summary) {
        console.log(`   Summary: ${details.summary.files || 0} files, +${details.summary.additions || 0}/-${details.summary.deletions || 0}`);
      }
    } else {
      console.log(`❌ Failed to get session details`);
    }
    
    // Test 6: Delete Session
    console.log('\n[6] Cleaning up...');
    const deleteRes = await fetch(`${OPENCODE_SERVER}/session/${sessionId}`, {
      method: 'DELETE'
    });
    if (deleteRes.ok) {
      console.log(`✅ Session deleted`);
    } else {
      console.log(`⚠️  Failed to delete session`);
    }
    
  } catch (error) {
    console.error('\n❌ Fatal error:', error);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('Test Complete');
  console.log('='.repeat(60));
}

test();
