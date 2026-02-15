/**
 * Ambient module declarations when @types packages are not installed.
 * Minimal Express-like types so tsc does not use DOM Request/Response.
 */
declare module 'express' {
  export interface Request<P = any, ResBody = any, ReqBody = any> {
    body?: ReqBody;
    query: Record<string, any>;
    params: P;
    path?: string;
    originalUrl?: string;
    method?: string;
    ip?: string;
    socket?: any;
    headers: Record<string, string | string[] | undefined>;
    get(name: string): string | undefined;
    cookies?: Record<string, string>;
    route?: any;
  }
  export interface Response {
    status(code: number): Response;
    json(body?: any): Response;
    send(body?: any): Response;
    sendStatus(code: number): Response;
    cookie(name: string, value: string, options?: any): Response;
    clearCookie(name: string): Response;
    setHeader(name: string, value: string | string[]): Response;
    statusCode?: number;
    headersSent?: boolean;
    writableEnded?: boolean;
    on(event: string, fn: () => void): void;
    get(name: string): string | undefined;
  }
  export type NextFunction = (err?: any) => void;
  export interface Application {
    use(...handlers: any[]): Application;
    get(path: any, ...handlers: any[]): Application;
    post(path: any, ...handlers: any[]): Application;
    listen(port: number, callback?: () => void): any;
    listen(port: number, host: string, callback?: () => void): any;
    set(key: string, value: any): Application;
    static(root: string, options?: any): any;
  }
  export type Express = Application;
  export interface IRouter {
    get(path: string, ...handlers: any[]): any;
    post(path: string, ...handlers: any[]): any;
    put(path: string, ...handlers: any[]): any;
    patch(path: string, ...handlers: any[]): any;
    delete(path: string, ...handlers: any[]): any;
    use(...handlers: any[]): any;
  }
  export function Router(options?: { mergeParams?: boolean }): IRouter;
  interface ExpressFactory {
    (): Application;
    raw(options?: any): (req: any, res: any, next: NextFunction) => void;
    json(options?: any): (req: any, res: any, next: NextFunction) => void;
    urlencoded(options?: any): (req: any, res: any, next: NextFunction) => void;
    static(root: string, options?: any): any;
  }
  const express: ExpressFactory;
  export default express;
}

declare module 'inquirer' {
  export function prompt<T = any>(questions: any[]): Promise<T>;
}
declare module 'cookie-parser';
declare module 'better-sqlite3' {
  interface DatabaseInstance {
    close(): DatabaseInstance;
    prepare(sql: string): any;
    pragma(sql: string): DatabaseInstance;
    get(...args: any[]): any;
    exec(sql: string): DatabaseInstance;
    [key: string]: any;
  }
  interface DatabaseConstructor {
    new (filename: string, options?: any): DatabaseInstance;
  }
  const Database: DatabaseConstructor;
  namespace Database {
    export type Database = DatabaseInstance;
  }
  export type Database = DatabaseInstance;
  export { Database };
  export default Database;
}
declare module 'bcryptjs';
