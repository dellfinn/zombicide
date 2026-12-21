declare module "node:test" {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export default test;
}

declare module "node:assert/strict" {
  export function equal<T>(
    actual: unknown,
    expected: T,
    message?: string | Error,
  ): asserts actual is T;
  export function notEqual(actual: unknown, expected: unknown, message?: string | Error): void;
  export function deepEqual<T>(
    actual: unknown,
    expected: T,
    message?: string | Error,
  ): asserts actual is T;
  export function notDeepEqual(actual: unknown, expected: unknown, message?: string | Error): void;
  export function ok(value: unknown, message?: string | Error): asserts value;
  export function match(value: string, regExp: RegExp, message?: string | Error): void;
  export function throws(
    fn: () => unknown,
    error?: RegExp | Error | string | ((err: unknown) => boolean),
    message?: string | Error,
  ): void;

  interface AssertStrict {
    equal: typeof equal;
    notEqual: typeof notEqual;
    deepEqual: typeof deepEqual;
    notDeepEqual: typeof notDeepEqual;
    ok: typeof ok;
    match: typeof match;
    throws: typeof throws;
  }

  const assert: AssertStrict;
  export default assert;
}

declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function readdirSync(
    path: string,
    options?: { withFileTypes?: boolean },
  ): Array<string | { name: string; isDirectory(): boolean }>;
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function statSync(path: string): { size: number; isDirectory(): boolean };
  const fsDefault: {
    existsSync: typeof existsSync;
    readdirSync: typeof readdirSync;
    readFileSync: typeof readFileSync;
    statSync: typeof statSync;
  };
  export default fsDefault;
}

declare module "node:path" {
  export function dirname(p: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function relative(from: string, to: string): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
