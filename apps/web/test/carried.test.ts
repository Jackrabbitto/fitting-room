import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { carriedModel } from '../src/tryon/carried.ts';

const file = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../public/models/${name}`, import.meta.url)));

describe('the segmentation model’s files', () => {
  for (const [name, least] of [
    ['mobile-sam-look.wasm', 14_000_000],
    ['mobile-sam-ask.wasm', 4_700_000],
  ] as const) {
    it(`${name} is a real WebAssembly module, with the model inside`, async () => {
      const module = file(name);
      expect(WebAssembly.validate(module)).toBe(true);
      // the format's own reader finds the same bytes this app's does
      const [section] = WebAssembly.Module.customSections(await WebAssembly.compile(module), 'model');
      const model = carriedModel(module);
      expect(model.length).toBeGreaterThan(least);
      expect(section.byteLength).toBe(model.length);
      expect(Buffer.from(section).equals(Buffer.from(model))).toBe(true);
    });
  }

  it('refuses anything else', () => {
    expect(() => carriedModel(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow('not a module');
    expect(() => carriedModel(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))).toThrow('carries no model');
  });
});
