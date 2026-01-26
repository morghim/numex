#!/bin/bash

# Add OpenCode to PATH if not already there
export PATH="/home/github/.opencode/bin:$PATH"

# Check if Bun is installed
if ! command -v bun &> /dev/null; then
    echo "Error: Bun is not installed. Please install it first (https://bun.sh)."
    exit 1
fi

# Check if OpenCode CLI is available
if ! command -v opencode &> /dev/null; then
    echo "Error: OpenCode CLI is not installed or not in PATH."
    exit 1
fi

echo "Installing dependencies..."
bun install

# Configure Mock Environment
# This simulates a comment "/opencode plan Fix bug" on issue #1 in repo "owner/repo"
export MOCK_EVENT='{
  "action": "created",
  "issue": {
    "number": 1,
    "title": "Test Issue",
    "body": "This is a test issue",
    "state": "open",
    "author": { "login": "test-user" },
    "created_at": "2023-01-01T00:00:00Z"
  },
  "comment": {
    "id": 123,
    "body": "/opencode plan Fix the bugs in the code",
    "author": { "login": "test-user" },
    "created_at": "2023-01-01T00:01:00Z"
  },
  "repository": {
    "owner": "test-owner",
    "repo": "test-repo",
    "full_name": "test-owner/test-repo"
  },
  "sender": {
    "login": "test-user"
  }
}'

# PLACEHOLDER: You need to set your actual GitHub token here to test real API calls
# export MOCK_TOKEN="ghp_your_github_token_here"
if [ -z "$MOCK_TOKEN" ]; then
    echo "WARNING: MOCK_TOKEN is not set. API calls to GitHub will fail."
    echo "Run: export MOCK_TOKEN='your_token' before running this script,"
    echo "OR edit this script to include it."
fi

# Optional: Set the model
export MODEL="anthropic/claude-3-5-sonnet-20241022"

echo "Starting OpenCode Bridge (Dev Mode)..."
bun run dev
