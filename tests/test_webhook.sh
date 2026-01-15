#!/bin/bash

# Default port is 8080 (from your .env), change if you set it differently
PORT=${PORT:-8081}
URL="http://localhost:$PORT/github/event"

echo "Sending test request to $URL..."

curl -X POST "$URL" \
  -H "Content-Type: application/json" \
  -d '{
    "repository": "test-owner/test-repo",
    "issueNumber": 1,
    "comment": "/opencode run echo hello"
  }'

echo -e "\n\nDone."
