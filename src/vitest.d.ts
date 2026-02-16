/**
 * Ambient types for vitest and supertest so test files type-check when run in isolation.
 * Vitest/supertest may be devDependencies; this allows tsc to resolve the modules.
 */
declare module 'supertest' {
  interface SuperTestChain {
    get(path: string): SuperTestChain;
    post(path: string): SuperTestChain;
    set(field: string, value: string): SuperTestChain;
    send(body: string | object): SuperTestChain;
    expect(status: number): SuperTestChain & Promise<{ body: any }>;
  }
  function request(app: any): SuperTestChain;
  export default request;
}

declare module 'vitest' {
  export function describe(title: string, fn: () => void): void;
  export function it(title: string, fn: () => void): void;
  export function beforeAll(fn: () => void | Promise<void>): void;
  export function afterAll(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export const expect: unknown;
  export function beforeEach(fn: () => void): void;
  export interface Mock {
    mockReturnThis(): unknown;
    mockResolvedValue(value: unknown): void;
    mockReturnValue(value: unknown): void;
  }
  interface Mockable {
    mockResolvedValue(value: unknown): void;
    mockReturnValue(value: unknown): void;
  }
  export const vi: {
    fn: (impl?: (...args: unknown[]) => unknown) => Mock & ((...args: unknown[]) => unknown);
    mock: (path: string, factory: () => unknown) => void;
    clearAllMocks: () => void;
    mocked: <T>(x: T) => T & Mockable;
    importActual: <T>(path: string) => Promise<T>;
  };
}
