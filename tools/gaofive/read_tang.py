"""Verify the pinned JPEG and YQ extractor before writing a private Python reference."""
import hashlib
from pathlib import Path
import runpy
import sys

extractor,image,output=map(Path,sys.argv[1:4])
def check(data,expected):
    if hashlib.sha256(data).hexdigest()!=expected:
        raise ValueError('Unexpected upstream bytes')
    return data

check(extractor.read_bytes(),'894971951d9195bc458aaa157457efff477fe94b5397df6b08d85f23738aa5e2')
pixels=check(image.read_bytes(),'cabe169c824effaf5db4d504fab48113deda64c04d7f909e6e5961ecb7b8d003')
raw=runpy.run_path(str(extractor))['extract_tang'](pixels)
check(raw,'30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee')
with output.open('xb') as out:
    out.write(raw)
print(len(raw),'bytes')
