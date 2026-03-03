# Designer MCP: Workspace UI, Logo, and Branding

MCP server that lets agents create and manage designs (logo, branding, ui) under `workspace/.numex/designs/`. File-based storage; no project DB.

---

## 1. Config

- **opencode.json**: Add `designer` under `mcp` with `type: "local"` and `command: ["npx", "tsx", "/app/scripts/mcp-servers/designer-server.ts"]` (use absolute path in container; relative from repo root per deployment).
- **.cursur/mcp.json**: Same pattern as knowledge-base: `type: "stdio"`, `command: "npm"`, `args: ["--prefix", "/app", "run", "mcp:designer"]`.
- **Workspace path**: Each tool accepts optional `workspace_path`. Default: `WORKSPACE_PATH` env or process cwd. Resolved path must exist and be writable; otherwise the tool returns a clear error (no silent fallback).

---

## 2. Tools

| Tool | Description |
|------|-------------|
| `design_list` | List designs; optional `type` (logo\|branding\|ui) and `limit`. |
| `design_create` | Create design. Server-generated `design_id` unless `id` provided; if `id` already exists, error. |
| `design_show` | Get one design by `design_id`. |
| `design_update` | Update design. Merge params; when any logo/branding param is provided, re-run generation. |
| `design_delete` | Remove metadata and all artifact files. Idempotent. |
| `design_export` | (Phase 2) Export to svg\|png\|ico; writes under `.numex/designs/` by default. |

---

## 3. design_id and design_create

- **design_id**: Server-generated (e.g. `design-<timestamp>-<random>`). `design_create` may accept optional `id`; if that id already exists, the server returns an error (no overwrite).
- **design_create(design_type=logo)** params: `text?`, `shape?` (circle|square|rounded), `primary_color?`, `secondary_color?`, `width?`, `height?` with documented defaults. Logo → deterministic SVG under `.numex/designs/<design_id>/`.

---

## 4. design_update contract

- Update metadata only, or re-generate artifact when logo/branding params are provided.
- When any logo/branding param is provided: load existing design metadata, **merge** provided params with existing (provided wins), then re-run generation. Agents can pass only changed params.

---

## 5. design_delete

- Removes metadata and **all artifact files** for that `design_id`.
- Idempotent: returns success if `design_id` is already missing.

---

## 6. Storage and allowlist

- **Storage**: File-based under `workspace/.numex/designs/` for v1. No project/DB; designer-server and DesignService do not use `createProjectDatabase`. Metadata (JSON) includes type (logo|branding|ui), format (svg|png), and artifact paths.
- **Allowlist**: Writes only under `workspace/.numex/designs/`; if `design_export` is implemented, optional `workspace/assets` can be documented.

---

## 7. Design types

- **logo**: Implemented in v1; SVG artifact.
- **branding**: (Phase 2) Produces palette.json + favicon.ico under `.numex/designs/<design_id>/`; favicon from `logo_design_id` or inline params.
- **ui**: Metadata-only in v1.

---

## 8. Raster and ImageGenerationService

- **design_export** (Phase 2): Prefer resvg-js, fallback sharp; if neither, png/ico returns clear error and instruct agent to use svg.
- **ImageGenerationService**: Not used for design_create in v1.

---

## 9. OpenPencil

- Out of scope for v1; no adapter until headless/stable API. Future optional OpenPencil adapter can be added later.
