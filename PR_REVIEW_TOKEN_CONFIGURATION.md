# Separate Token for PR Review Operations

## Overview

This feature allows PR review operations to use a **different GitHub token** than the one used for coding operations. This is useful for:

- **Security**: Use a token with limited permissions for reviews (read-only or review-only scope)
- **Separation of Concerns**: Different tokens for different operations
- **Audit Trail**: Track review operations separately from coding operations

## Configuration

### Environment Variables

#### Option 1: Separate Review Token (Recommended)
```bash
# Main token for coding operations (plan, fix, implement, etc.)
GITHUB_TOKEN=ghp_main_token_here

# Separate token for PR review operations
GITHUB_REVIEW_TOKEN=ghp_review_token_here
```

#### Option 2: Same Token (Default)
If `GITHUB_REVIEW_TOKEN` is not set, the system will automatically fall back to using `GITHUB_TOKEN`:
```bash
# Both operations use the same token
GITHUB_TOKEN=ghp_token_here
# GITHUB_REVIEW_TOKEN not set - will use GITHUB_TOKEN
```

### Docker Compose Configuration

The `docker-compose.yml` file automatically handles the review token:

```yaml
environment:
  - GITHUB_TOKEN=${GITHUB_TOKEN}
  - GITHUB_REVIEW_TOKEN=${GITHUB_REVIEW_TOKEN:-${GITHUB_TOKEN}}  # Falls back to main token
```

**Note**: The `${GITHUB_REVIEW_TOKEN:-${GITHUB_TOKEN}}` syntax means:
- Use `GITHUB_REVIEW_TOKEN` if set
- Otherwise, use `GITHUB_TOKEN` as fallback

## How It Works

### Token Usage Flow

1. **Coding Operations** (`/plan`, `/fix`, `/implement`, `/continue`):
   - Uses `GITHUB_TOKEN` (main token)
   - Agent spawns with default environment

2. **PR Review Operations** (`/review`):
   - Uses `GITHUB_REVIEW_TOKEN` if set, otherwise falls back to `GITHUB_TOKEN`
   - Agent spawns with custom environment:
     - `GITHUB_TOKEN` = review token
     - `GH_TOKEN` = review token (for GitHub CLI)

### Implementation Details

#### 1. Configuration (`src/config/index.ts`)
```typescript
githubReviewToken: process.env.GITHUB_REVIEW_TOKEN || process.env.TOKEN
```

#### 2. Agent Service (`src/services/cursor-agent.service.ts`)
- Added `customEnv` option to `SpawnAgentOptions` and `spawnAgentAndCollectResponse`
- Custom environment variables are merged when spawning the agent process

#### 3. PR Review Service (`src/services/pr-reviewer-enhanced.ts`)
- Automatically detects if review token is configured
- Passes `GITHUB_TOKEN` and `GH_TOKEN` as custom environment variables
- Logs which token is being used

## Usage Examples

### Example 1: Using Separate Tokens

```bash
# .env file
GITHUB_TOKEN=ghp_coding_token_with_full_permissions
GITHUB_REVIEW_TOKEN=ghp_review_token_with_read_and_review_permissions
```

**Result:**
- `/plan`, `/fix`, `/implement` → Use `ghp_coding_token_with_full_permissions`
- `/review` → Uses `ghp_review_token_with_read_and_review_permissions`

### Example 2: Using Same Token

```bash
# .env file
GITHUB_TOKEN=ghp_single_token_with_all_permissions
# GITHUB_REVIEW_TOKEN not set
```

**Result:**
- All operations (`/plan`, `/fix`, `/implement`, `/review`) → Use `ghp_single_token_with_all_permissions`

## Token Permissions

### Recommended Token Scopes

#### Main Token (GITHUB_TOKEN)
For coding operations, you typically need:
- `repo` (full repository access)
- `workflow` (if using GitHub Actions)
- `write:packages` (if publishing packages)

#### Review Token (GITHUB_REVIEW_TOKEN)
For PR review operations, you typically need:
- `repo` (read repository, write reviews)
- Or more limited: `public_repo` (if repository is public)

**Note**: The review token needs `write` permission to submit reviews, but can be more limited than the main token.

## Verification

### Check Which Token Is Being Used

When a PR review starts, you'll see in the logs:

```
🔐 Using separate review token for PR review (token length: 40)
```

Or if using the main token:

```
ℹ️  No review token configured, using main token
```

### Test Configuration

1. **Set environment variables:**
   ```bash
   export GITHUB_TOKEN=your_main_token
   export GITHUB_REVIEW_TOKEN=your_review_token
   ```

2. **Restart services:**
   ```bash
   docker-compose restart api webhook
   ```

3. **Test PR review:**
   - Comment `/review` on a PR
   - Check logs to see which token is being used

## Security Considerations

1. **Token Storage**: Store tokens securely (use environment variables, secrets management)
2. **Token Rotation**: Regularly rotate both tokens
3. **Least Privilege**: Use the minimum required permissions for each token
4. **Audit**: Monitor token usage separately for reviews vs coding operations

## Troubleshooting

### Issue: Review token not being used

**Check:**
1. Is `GITHUB_REVIEW_TOKEN` set in environment?
2. Are services restarted after setting the variable?
3. Check logs for token usage messages

### Issue: Review fails with authentication error

**Check:**
1. Is the review token valid?
2. Does the review token have sufficient permissions?
3. Check GitHub token permissions in GitHub Settings → Developer settings → Personal access tokens

## Files Modified

1. `src/config/index.ts` - Added `githubReviewToken` configuration
2. `src/services/cursor-agent.service.ts` - Added `customEnv` support
3. `src/services/pr-reviewer-enhanced.ts` - Uses review token for PR reviews
4. `docker-compose.yml` - Added `GITHUB_REVIEW_TOKEN` environment variable

## Backward Compatibility

✅ **Fully backward compatible**: If `GITHUB_REVIEW_TOKEN` is not set, the system automatically uses `GITHUB_TOKEN` for all operations, maintaining existing behavior.
