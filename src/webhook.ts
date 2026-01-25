/**
 * Entry point for unified server
 * This file can be used as a standalone script or imported
 */

import { startServer } from './server.js';

// Start the server
startServer().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
