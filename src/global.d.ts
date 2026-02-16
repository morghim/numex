/** Allow Error constructor with cause (ES2022) for TypeScript libs that don't declare it */
interface ErrorConstructor {
  new (message?: string, options?: { cause?: unknown }): Error;
}
