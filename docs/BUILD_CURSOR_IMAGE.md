# How to Build the Cursor CLI Docker Image

The Cursor CLI image (`Dockerfile.cursur`) contains the Cursor agent, opencode, Node.js, and dev tools (including `tsx` and the KB MCP config in `opencode.json`). The **worker** and **API** images use this as their base.

---

## Build locally

From the **repo root** (context must include `opencode.json` and `Dockerfile.cursur`):

```bash
# Default tag: numex-cursor-cli:latest
docker build -f Dockerfile.cursur -t numex-cursor-cli:latest .
```

Or use the npm script:

```bash
npm run docker:cursor
```

**Optional:** Custom tag or multi-platform:

```bash
# Custom tag
docker build -f Dockerfile.cursur -t numex-cursor-cli:v1.0 .

# Multi-platform (e.g. for ARM)
docker buildx build -f Dockerfile.cursur -t numex-cursor-cli:latest --platform linux/amd64,linux/arm64 .
```

---

## Build via GitHub Actions

The workflow **Build Cursor CLI Docker Image** (`.github/workflows/build-cursor-docker.yml`) builds and pushes the image:

1. In the repo: **Actions** → **Build Cursor CLI Docker Image** → **Run workflow**.
2. Options:
   - **tag**: image tag (default `latest`).
   - **push**: push to registry (default `true`).
   - **platforms**: e.g. `linux/amd64,linux/arm64`.

**Resulting image:** `ghcr.io/<owner>/<repo>-cursor-cli:<tag>`  
Example: `ghcr.io/morghim/numex-cursor-cli:latest`.

---

## Run the image

```bash
# Set API key and mount workspace
docker run -it --rm \
  -e CURSOR_API_KEY=your_key \
  -v "$(pwd)":/workspace \
  numex-cursor-cli:latest
```

Inside the container: `agent -p "Your prompt"`, `cursor-info`, etc.

---

## Use as base for worker/API

`Dockerfile.worker` and `Dockerfile.api` use:

```dockerfile
FROM ghcr.io/morghim/numex-cursor-cli:latest AS production
```

To use your **locally built** Cursor image, either:

1. **Tag it as the same name** so the worker/API Dockerfiles find it:
   ```bash
   docker build -f Dockerfile.cursur -t ghcr.io/morghim/numex-cursor-cli:latest .
   ```
2. **Or** change the `FROM` in `Dockerfile.worker` and `Dockerfile.api` to your tag (e.g. `numex-cursor-cli:latest`) and build worker/API with that image present locally.
