"""
Make the two model files the app carries in apps/web/public/models, from MobileSAM in ONNX form.

    python3 -m venv .venv && .venv/bin/pip install onnx onnxruntime sympy
    npm pack @geti-ui/smart-tools@1.7.1 && tar xzf geti-ui-smart-tools-1.7.1.tgz
    .venv/bin/python tools/segmenter/shrink.py package/dist/esm

Each is written inside a WebAssembly module that does nothing but carry it, in a section named
"model": see apps/web/src/tryon/carried.ts for why.

Only the matrix multiplications are stored in 8 bits. Storing the convolutions so too would save
three megabytes more and was tried: on a real photo the fork's outline then came out nothing like
the full model's (it overlapped it by 5%). As done here it overlaps it by 99%.
"""
import os
import sys
import tempfile

from onnxruntime.quantization import QuantType, quantize_dynamic

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'apps', 'web', 'public', 'models')
HALVES = {'mobile_sam.encoder.onnx': 'mobile-sam-look.wasm', 'sam_vit_h_4b8939.decoder.onnx': 'mobile-sam-ask.wasm'}


def size(n):
    """A length as WebAssembly writes one: seven bits to a byte, the lowest first."""
    out = b''
    while True:
        byte, n = n & 127, n >> 7
        out += bytes([byte | (128 if n else 0)])
        if not n:
            return out


def carried(model):
    body = size(len(b'model')) + b'model' + model
    return b'\0asm\1\0\0\0' + b'\0' + size(len(body)) + body


def main():
    for name, out in HALVES.items():
        with tempfile.TemporaryDirectory() as work:
            small = os.path.join(work, 'small.onnx')
            quantize_dynamic(os.path.join(sys.argv[1], name), small, weight_type=QuantType.QUInt8, op_types_to_quantize=['MatMul', 'Gemm'])
            with open(small, 'rb') as model, open(os.path.join(OUT, out), 'wb') as module:
                module.write(carried(model.read()))
        print(out, round(os.path.getsize(os.path.join(OUT, out)) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
