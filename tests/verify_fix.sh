#!/bin/bash

echo "═══════════════════════════════════════════════════════════"
echo "  OpenCode GitHub Bridge - Fix Verification"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}Testing the fixes...${NC}"
echo ""

# Run the comprehensive test
echo "Running API test with correct endpoints..."
echo "─────────────────────────────────────────────────────────────"
/home/github/.bun/bin/bun test_correct_api.js

EXIT_CODE=$?

echo ""
echo "═══════════════════════════════════════════════════════════"
if [ $EXIT_CODE -eq 0 ]; then
    echo -e "${GREEN}✅ ALL TESTS PASSED!${NC}"
    echo ""
    echo "The following issues have been fixed:"
    echo -e "  ${GREEN}✅${NC} Issue 1: Chat timeout - Using correct API endpoint"
    echo -e "  ${GREEN}✅${NC} Issue 2: OpenCode CLI - Found and configured"
    echo ""
    echo "The project is ready for use!"
else
    echo -e "${RED}❌ Some tests failed${NC}"
    echo ""
    echo "Please check the output above for details."
fi
echo "═══════════════════════════════════════════════════════════"
