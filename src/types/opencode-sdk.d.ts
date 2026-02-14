/**
 * Type shim for @opencode-ai/sdk when moduleResolution does not resolve it (e.g. in CI).
 */
declare module "@opencode-ai/sdk" {
  export function createOpencodeClient(opts: { baseUrl: string }): {
    session: {
      create<T>(...args: unknown[]): Promise<{ data: { id: string; title: string; version: string } }>;
      share<T>(...args: unknown[]): Promise<unknown>;
      chat<T>(...args: unknown[]): Promise<{ data: { parts: Array<{ type: string; text?: string }> } }>;
    };
    app: { log<T>(...args: unknown[]): Promise<unknown> };
    agent: { list<T>(...args: unknown[]): Promise<{ data?: Array<{ name: string; mode?: string }> }> };
  };
}
