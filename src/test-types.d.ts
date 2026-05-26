/** Type declarations for test-only modules so test files type-check when devDependencies are not installed */
declare module 'vitest' {
  const describe: (name: string, fn: () => void) => void;
  const it: (name: string, fn: () => void | Promise<void>) => void;
  const expect: (actual: unknown) => { toBe: (e: unknown) => void; toEqual: (e: unknown) => void; toContain: (s: string) => void; toMatch: (r: RegExp) => void; [k: string]: unknown };
  const beforeEach: (fn: () => void | Promise<void>) => void;
  const vi: { fn: () => unknown; mock: (path: string, factory?: () => unknown) => void; clearAllMocks: () => void; spyOn: (o: object, m: string) => unknown; [k: string]: unknown };
}

declare module 'supertest' {
  import { Application } from 'express';
  function request(app: Application): { get: (url: string) => unknown; post: (url: string) => unknown; [k: string]: unknown };
  export = request;
}
