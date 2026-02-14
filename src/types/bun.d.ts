/**
 * Type shim for Bun runtime when not installed (e.g. in CI type-check).
 */
declare module "bun" {
  export interface ShellError extends Error {
    stderr: { toString(): string };
  }
  export const $: {
    ShellError: new (...args: unknown[]) => ShellError;
  };
}

declare global {
  const Bun: {
    sleep(ms: number): Promise<void>;
  };
}
