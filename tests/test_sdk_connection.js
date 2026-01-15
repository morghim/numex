import { createOpencodeClient } from "@opencode-ai/sdk";

const client = createOpencodeClient({
  baseUrl: "http://localhost:8080",
});

async function main() {
  console.log("Listing sessions...");
  try {
    const sessions = await client.session.list();
    console.log("Sessions:", sessions.data);

    console.log("Creating session...");
    const session = await client.session.create();
    console.log("Session created:", session.data);
    
    // Clean up
    await client.session.delete({ path: { id: session.data.id } });
  } catch (e) {
    console.error("Error:", e);
  }
}

main();
