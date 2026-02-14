/**
 * Type shim for @opencode-ai/sdk when moduleResolution does not resolve it (e.g. in CI).
 */
declare module "@opencode-ai/sdk" {
  export function createOpencodeClient(opts: { baseUrl: string }): {
    client: unknown;
    server: { close(): void };
  };
}
