#!/usr/bin/env bun
/* global fetch, AbortController */

/**
 * Final OpenCode Chat Test with correct endpoints
 */

const OPENCODE_SERVER = 'http://localhost:8080';

console.log('='.repeat(60));
console.log('OpenCode Chat Test (Correct Endpoints)');
console.log('='.repeat(60));

async function test() {
  let sessionId = null;
  
  try {
    // Step 1: Create Session
    console.log('\n[1] Creating session...');
    const createRes = await fetch(`${OPENCODE_SERVER}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    
    const session = await createRes.json();
    sessionId = session.id;
    console.log(`✅ Session created: ${sessionId}`);
    
    // Step 2: Send Chat WITHOUT model
    console.log('\n[2] Sending chat without model...');
    console.log('   Message: "echo test123"');
    
    const chatPayload1 = {
      parts: [{ type: 'text', text: 'echo test123' }]
    };
    
    console.log('   Waiting for response (30s timeout)...');
    const controller1 = new AbortController();
    const timeout1 = setTimeout(() => controller1.abort(), 30000);
    
    try {
      const chatRes1 = await fetch(`${OPENCODE_SERVER}/session/${sessionId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chatPayload1),
        signal: controller1.signal
      });
      
      clearTimeout(timeout1);
      
      if (chatRes1.ok) {
        const chatData1 = await chatRes1.json();
        const textPart = chatData1.parts?.findLast(p => p.type === 'text');
        console.log(`✅ Chat succeeded!`);
        console.log(`   Response: ${textPart?.text || 'No text'}`);
      } else {
        const errorText = await chatRes1.text();
        console.log(`❌ Chat failed: HTTP ${chatRes1.status}`);
        console.log(`   Error: ${errorText.substring(0, 200)}`);
      }
    } catch (error) {
      clearTimeout(timeout1);
      if (error.name === 'AbortError') {
        console.log(`❌ Chat timed out after 30s`);
      } else {
        console.log(`❌ Error: ${error.message}`);
      }
    }
    
    // Step 3: Send Chat WITH model
    console.log('\n[3] Sending chat with model parameters...');
    console.log('   Provider: openai');
    console.log('   Model: gpt-4o');
    console.log('   Message: "Say hello"');
    
    const chatPayload2 = {
      providerID: 'openai',
      modelID: 'gpt-4o',
      parts: [{ type: 'text', text: 'Say "hello" and nothing else' }]
    };
    
    console.log('   Waiting for response (30s timeout)...');
    const controller2 = new AbortController();
    const timeout2 = setTimeout(() => controller2.abort(), 30000);
    
    try {
      const chatRes2 = await fetch(`${OPENCODE_SERVER}/session/${sessionId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chatPayload2),
        signal: controller2.signal
      });
      
      clearTimeout(timeout2);
      
      if (chatRes2.ok) {
        const chatData2 = await chatRes2.json();
        const textPart = chatData2.parts?.findLast(p => p.type === 'text');
        console.log(`✅ Chat succeeded!`);
        console.log(`   Response: ${textPart?.text || 'No text'}`);
      } else {
        const errorText = await chatRes2.text();
        console.log(`❌ Chat failed: HTTP ${chatRes2.status}`);
        console.log(`   Error: ${errorText.substring(0, 200)}`);
      }
    } catch (error) {
      clearTimeout(timeout2);
      if (error.name === 'AbortError') {
        console.log(`❌ Chat timed out after 30s`);
      } else {
        console.log(`❌ Error: ${error.message}`);
      }
    }
    
    // Step 4: Delete Session
    console.log('\n[4] Cleaning up...');
    await fetch(`${OPENCODE_SERVER}/session/${sessionId}`, {
      method: 'DELETE'
    });
    console.log(`✅ Session deleted`);
    
  } catch (error) {
    console.error('\n❌ Fatal error:', error);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('Test Complete');
  console.log('='.repeat(60));
}

test();
