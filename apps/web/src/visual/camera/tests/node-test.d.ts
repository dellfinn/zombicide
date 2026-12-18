declare module 'node:test' {
  export function describe(name: string, fn: () => void | Promise<void>): void
  export function it(name: string, fn: () => void | Promise<void>): void
}

declare module 'node:assert/strict' {
  function ok(value: unknown, message?: string): asserts value
  function equal<T>(actual: unknown, expected: T, message?: string): asserts actual is T
  function deepEqual<T>(actual: unknown, expected: T, message?: string): asserts actual is T
  const assertStrict: {
    readonly ok: typeof ok
    readonly equal: typeof equal
    readonly deepEqual: typeof deepEqual
  }
  export default assertStrict
}
