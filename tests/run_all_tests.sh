#!/bin/bash

echo "============================================================"
echo "OpenCode GitHub Bridge - Complete Test Suite"
echo "============================================================"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v bun &> /dev/null; then
    echo -e "${RED}❌ Bun is not installed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Bun is installed${NC}"

if [ ! -f "/home/github/.opencode/bin/opencode" ]; then
    echo -e "${RED}❌ OpenCode CLI not found${NC}"
    exit 1
fi
echo -e "${GREEN}✅ OpenCode CLI is available${NC}"

# Check if OpenCode server is running
if curl -s http://localhost:8080 > /dev/null 2>&1; then
    echo -e "${GREEN}✅ OpenCode server is running on port 8080${NC}"
else
    echo -e "${YELLOW}⚠️  OpenCode server not detected on port 8080${NC}"
fi

echo ""
echo "============================================================"
echo "Running Test Suite"
echo "============================================================"
echo ""

PASSED=0
FAILED=0

# Test 1: SDK Direct Communication Test
echo ">>> Test 1: SDK Direct Communication (Comprehensive)"
echo ""
if /home/github/.bun/bin/bun test_opencode_direct.js; then
    ((PASSED++))
    echo -e "${GREEN}✅ Test 1 completed${NC}"
else
    ((FAILED++))
    echo -e "${RED}❌ Test 1 failed${NC}"
fi

echo ""
echo "============================================================"
echo ""

# Test 2: API Endpoint Discovery
echo ">>> Test 2: API Endpoint Discovery"
echo ""
if /home/github/.bun/bin/bun test_opencode_raw.js; then
    ((PASSED++))
    echo -e "${GREEN}✅ Test 2 completed${NC}"
else
    ((FAILED++))
    echo -e "${RED}❌ Test 2 failed${NC}"
fi

echo ""
echo "============================================================"
echo ""

# Test 3: Chat Functionality Test
echo ">>> Test 3: Chat Functionality Test"
echo ""
if /home/github/.bun/bin/bun test_opencode_chat_final.js; then
    ((PASSED++))
    echo -e "${GREEN}✅ Test 3 completed${NC}"
else
    ((FAILED++))
    echo -e "${RED}❌ Test 3 failed${NC}"
fi

echo ""
echo "============================================================"
echo "Test Suite Summary"
echo "============================================================"
echo ""
echo "Tests Passed: ${PASSED}"
echo "Tests Failed: ${FAILED}"
echo "Total Tests: $((PASSED + FAILED))"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}🎉 All tests passed!${NC}"
    exit 0
else
    echo -e "${YELLOW}⚠️  Some tests failed. See TEST_RESULTS.md for analysis.${NC}"
    exit 1
fi
