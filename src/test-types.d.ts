/**
 * Type declarations for test-only modules so type-check can resolve them
 * when checking test files (vitest and supertest are devDependencies).
 */
declare module 'vitest' {
  export const describe: (name: string, fn: () => void) => void;
  export const it: (name: string, fn: () => void | Promise<void>) => void;
  export const expect: unknown;
  export const vi: {
    fn: (...args: unknown[]) => unknown;
    mock: (path: string, factory?: () => unknown) => void;
    [key: string]: unknown;
  };
  export const beforeEach: (fn: () => void | Promise<void>) => void;
  export const afterEach: (fn: () => void | Promise<void>) => void;
  export const beforeAll: (fn: () => void | Promise<void>) => void;
  export const afterAll: (fn: () => void | Promise<void>) => void;
}

declare module 'supertest' {
  const request: unknown;
  export default request;
}
