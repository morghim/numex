/**
 * Entry point for webhook server
 * This file can be used as a standalone script or imported
 */

import { startServer } from './webhook-server';

// Start the server
startServer().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
