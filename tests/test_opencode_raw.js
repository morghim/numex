#!/usr/bin/env bun
/* global fetch, AbortController */

/**
 * Raw API exploration test
 */

const OPENCODE_SERVER = 'http://localhost:8080';

console.log('OpenCode Server API Exploration');
console.log('='.repeat(60));

// Test different possible endpoint patterns
async function testEndpoint(method, path, body = null) {
  console.log(`\n[${method}] ${path}`);
  try {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    if (body) {
      options.body = JSON.stringify(body);
      console.log(`   Body: ${JSON.stringify(body)}`);
    }
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    
    const response = await fetch(`${OPENCODE_SERVER}${path}`, {
      ...options,
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    console.log(`   Status: ${response.status}`);
    console.log(`   Content-Type: ${response.headers.get('content-type')}`);
    
    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      const data = await response.json();
      console.log(`   Response: ${JSON.stringify(data).substring(0, 150)}...`);
      return data;
    } else {
      const text = await response.text();
      console.log(`   Response: ${text.substring(0, 150)}...`);
      return text;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      console.log(`   ⚠️  Timeout`);
    } else {
      console.log(`   Error: ${error.message}`);
    }
    return null;
  }
}

async function main() {
  console.log('\nTrying session creation endpoints...');
  
  // Try different session creation patterns
  await testEndpoint('POST', '/api/session', {});
  await testEndpoint('POST', '/session', {});
  await testEndpoint('POST', '/api/sessions', {});
  
  console.log('\n\nTrying session list endpoints...');
  await testEndpoint('GET', '/api/session');
  await testEndpoint('GET', '/api/sessions');
  await testEndpoint('GET', '/session');
  
  console.log('\n\nTrying other API endpoints...');
  await testEndpoint('GET', '/api/provider');
  await testEndpoint('GET', '/api/providers');
  await testEndpoint('GET', '/api/agent');
  await testEndpoint('GET', '/api/agents');
  await testEndpoint('GET', '/api/health');
  await testEndpoint('GET', '/health');
  await testEndpoint('GET', '/api/version');
  
  console.log('\n' + '='.repeat(60));
}

main();
