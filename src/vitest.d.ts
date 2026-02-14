/**
 * Ambient types for vitest so test files type-check when run in isolation.
 * Vitest may be a devDependency; this allows tsc to resolve the module.
 */
declare module 'vitest' {
  export function describe(title: string, fn: () => void): void;
  export function it(title: string, fn: () => void): void;
  export const expect: unknown;
  export function beforeEach(fn: () => void): void;
  export const vi: {
    fn: () => (...args: unknown[]) => unknown;
    mock: (path: string, factory: () => unknown) => void;
    clearAllMocks: () => void;
    mocked: <T>(x: T) => T;
  };
}
