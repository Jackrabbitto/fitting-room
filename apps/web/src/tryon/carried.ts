/*
 * The segmentation model's files, as they are carried.
 *
 * Some places a page can be served from refuse file types they do not know, `.onnx` among them,
 * and this app's private preview is one. All of them serve WebAssembly, which the app needs
 * anyway to run the model. So each half of the model travels inside a WebAssembly module that does
 * nothing: the format allows named sections of any bytes, and the model is in one called "model".
 * tools/segmenter/shrink.py writes them.
 */

const NAME = 'model';

/** Takes a model out of the module that carries it. */
export function carriedModel(module: Uint8Array): Uint8Array {
  let at = 0;
  const size = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = module[at++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
      if (at > module.length || shift > 28) throw new Error('This is not a module that carries a model.');
    }
  };
  const text = (n: number) => {
    const bytes = module.subarray(at, at + n);
    at += n;
    return String.fromCharCode(...bytes);
  };
  if (text(4) !== '\0asm') throw new Error('This is not a module that carries a model.');
  at += 4; // the format's version
  while (at < module.length) {
    const kind = module[at++];
    const end = size() + at;
    if (kind === 0 && text(size()) === NAME) return module.subarray(at, end);
    at = end;
  }
  throw new Error('This module carries no model.');
}
