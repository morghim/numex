/**
 * Ambient types for vitest and supertest so test files type-check when run in isolation.
 * Vitest/supertest may be devDependencies; this allows tsc to resolve the modules.
 */
declare module 'supertest' {
  import type { Application } from 'express';
  interface SupertestResponse {
    body: unknown;
    status?: number;
  }
  interface SupertestAgent extends PromiseLike<SupertestResponse> {
    post(url: string): SupertestAgent;
    get(url: string): SupertestAgent;
    set(field: string, value: string): SupertestAgent;
    send(body?: string | object): SupertestAgent;
    expect(status: number): SupertestAgent;
    expect(body: unknown): SupertestAgent;
    expect(fn: (res: SupertestResponse) => void): SupertestAgent;
  }
  function request(app: Application): SupertestAgent;
  export default request;
}

declare module 'vitest' {
  export function describe(title: string, fn: () => void): void;
  export function it(title: string, fn: () => void | Promise<void>): void;
  export function beforeAll(fn: () => void | Promise<void>): void;
  export function afterAll(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function expect(value: unknown): {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toHaveProperty(key: string, value?: unknown): void;
    toMatchObject(obj: unknown): void;
  };
  export interface Mock {
    mockReturnThis(): Mock;
    mockResolvedValue(value: unknown): Mock;
    mockReturnValue(value: unknown): Mock;
    mockImplementation(fn: (...args: unknown[]) => unknown): Mock;
  }
  export const vi: {
    fn: (impl?: (...args: unknown[]) => unknown) => Mock & ((...args: unknown[]) => unknown);
    mock: (path: string, factory: () => unknown) => void;
    clearAllMocks: () => void;
    mocked: <T>(x: T) => T & (T extends (...args: unknown[]) => unknown ? Mock : unknown);
    importActual: <T>(path: string) => Promise<T>;
  };
}
