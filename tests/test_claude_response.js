#!/usr/bin/env bun
/* global fetch */

const OPENCODE_SERVER = 'http://localhost:8080';

async function test() {
  // Create session
  const sessionRes = await fetch(`${OPENCODE_SERVER}/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  const session = await sessionRes.json();
  console.log('Session:', session.id);
  
  // Send message
  const messageRes = await fetch(`${OPENCODE_SERVER}/session/${session.id}/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: {
        providerID: 'anthropic',
        modelID: 'claude-3-5-sonnet-20241022'
      },
      parts: [{ type: 'text', text: 'Say hello' }]
    })
  });
  
  const response = await messageRes.json();
  console.log('Response structure:', JSON.stringify(response, null, 2));
  
  // Cleanup
  await fetch(`${OPENCODE_SERVER}/session/${session.id}`, { method: 'DELETE' });
}

test();
