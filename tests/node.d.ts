// The two file helpers the sound tests use, so the project needs no Node type package.
declare module 'node:fs' {
  export function readFileSync(path: URL): Uint8Array;
  export function readdirSync(path: URL): string[];
}
