declare module 'node:test' {
  export function describe(name: string, fn: () => void | Promise<void>): void
  export function it(name: string, fn: () => void | Promise<void>): void
}

declare module 'node:assert/strict' {
  export function ok(value: unknown, message?: string): asserts value
  export function equal<T>(actual: T, expected: T, message?: string): void
  export function deepEqual<T>(actual: T, expected: T, message?: string): void
  export function notEqual<T>(actual: T, expected: T, message?: string): void
  const strictAssert: {
    readonly ok: typeof ok
    readonly equal: typeof equal
    readonly deepEqual: typeof deepEqual
    readonly notEqual: typeof notEqual
  }
  export default strictAssert
}
