# Logs and Troubleshooting

This project does not write to files by default; it prints to stdout/stderr. Use the guidance below to capture logs consistently when running the webhook and forwarder.

## Default log locations (if redirected)
- `webhook.log`: output from running `npm run webhook` (when redirected).
- `gh-webhook-forward.log`: output from `gh webhook forward` (when redirected).

## Built-in file logging (webhook)
- `src/webhook-server.ts` now writes all console output to a file.
- Default log file: `webhook.log` in the repo root.
- Override with `LOG_FILE` env:
  ```
  LOG_FILE=/tmp/my-webhook.log PORT=8081 TOKEN=<gh_token> WORKSPACE_PATH=/home/github/numrh-platform npm run webhook
  ```

## Recommended run commands with log capture
- Webhook server (port can be changed via `PORT`):
  ```
  PORT=8081 TOKEN=<gh_token> WORKSPACE_PATH=/home/github/numrh-platform npm run webhook
  ```
- GitHub webhook forwarder (example for repo; adjust flags as needed):
  ```
  gh webhook forward --events=issues,issue_comment,pull_request,pull_request_review \
    --repo morghim/numrh-platform --url "http://localhost:8081/github/event" \
    > gh-webhook-forward.log 2>&1
  ```

## Quick checks
- Is the webhook running?
  ```
  curl http://localhost:<PORT>/health
  ```
- Is the port free?  
  `EADDRINUSE` in `webhook.log` means another process is using the port.
- Forwarder errors like `connection refused` in `gh-webhook-forward.log` mean the webhook server is not reachable on the configured URL/port.

## Rotating or inspecting logs
- Rotate manually by renaming the file before restart (e.g., `mv webhook.log webhook.log.1`).
- Inspect tail:
  ```
  tail -n 50 webhook.log
  tail -n 50 gh-webhook-forward.log
  ```
