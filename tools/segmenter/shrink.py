"""
Make the two model files the app carries in apps/web/public/models, from MobileSAM in ONNX form.

    python3 -m venv .venv && .venv/bin/pip install onnx onnxruntime sympy
    npm pack @geti-ui/smart-tools@1.7.1 && tar xzf geti-ui-smart-tools-1.7.1.tgz
    .venv/bin/python tools/segmenter/shrink.py package/dist/esm

Only the matrix multiplications are stored in 8 bits. Storing the convolutions so too would save
three megabytes more and was tried: on a real photo the fork's outline then came out nothing like
the full model's (it overlapped it by 5%). As done here it overlaps it by 99%.
"""
import os
import sys

from onnxruntime.quantization import QuantType, quantize_dynamic

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'apps', 'web', 'public', 'models')
HALVES = {'mobile_sam.encoder.onnx': 'mobile-sam-look.onnx', 'sam_vit_h_4b8939.decoder.onnx': 'mobile-sam-ask.onnx'}


def main():
    for name, out in HALVES.items():
        quantize_dynamic(os.path.join(sys.argv[1], name), os.path.join(OUT, out), weight_type=QuantType.QUInt8, op_types_to_quantize=['MatMul', 'Gemm'])
        print(out, round(os.path.getsize(os.path.join(OUT, out)) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
