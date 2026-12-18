declare module 'node:test' {
  export function describe(name: string, fn: () => void | Promise<void>): void
  export function it(name: string, fn: () => void | Promise<void>): void
  export function test(name: string, fn: () => void | Promise<void>): void
}

declare module 'node:assert/strict' {
  interface AssertStrict {
    equal<T>(actual: unknown, expected: T, message?: string | Error): asserts actual is T
    notEqual(actual: unknown, expected: unknown, message?: string | Error): void
    deepEqual<T>(actual: unknown, expected: T, message?: string | Error): asserts actual is T
    ok(value: unknown, message?: string | Error): asserts value
    throws(fn: () => unknown, message?: string | RegExp | Error): void
  }

  const assert: AssertStrict
  export default assert
}
