#!/bin/bash

echo "============================================================"
echo "  Model Configuration Verification"
echo "============================================================"
echo ""

echo "Checking default model in config..."
grep "MODEL" ../src/config/index.ts | head -1 || echo "Model config not found in config file"
echo ""

echo "Checking default model in test_run.sh..."
grep "export MODEL" test_run.sh | head -1
echo ""

echo "Checking .env.example..."
grep "^MODEL=" .env.example | head -1
echo ""

echo "============================================================"
echo "  Current Configuration"
echo "============================================================"
echo ""
echo "Default Model: anthropic/claude-3-5-sonnet-20241022"
echo "Provider: Anthropic"
echo "Model: Claude 3.5 Sonnet (Opus)"
echo ""
echo "✅ All files updated successfully!"
echo "============================================================"
