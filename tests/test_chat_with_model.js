import { createOpencodeClient } from "@opencode-ai/sdk";

const client = createOpencodeClient({
  baseUrl: "http://localhost:8080",
});

async function main() {
  try {
    console.log("Creating session...");
    const sessionResp = await client.session.create();
    if (sessionResp.error) {
      console.error("Session creation failed", sessionResp.error);
      return;
    }
    const session = sessionResp.data;
    console.log("Session created:", session.id);

    console.log("Sending chat with model parameters...");
    const chatResp = await client.session.chat({
      path: { id: session.id },
      body: {
        providerID: 'openai',
        modelID: 'gpt-4o',
        parts: [{ type: 'text', text: 'Say "Hello from OpenCode!" and nothing else' }]
      }
    });
    
    if (chatResp.error) {
      console.error("Chat failed", chatResp.error);
    } else {
      console.log("Chat succeeded!");
      const textPart = chatResp.data.parts?.findLast(p => p.type === 'text');
      console.log("Response:", textPart?.text || 'No text response');
    }
    
    // Clean up
    await client.session.delete({ path: { id: session.id } });
  } catch (e) {
    console.error("Error:", e);
  }
}

main();
