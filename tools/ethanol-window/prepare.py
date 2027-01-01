"""Package the official EthanolLevel rows, retaining the original DEFLATE streams."""
from hashlib import sha256
from pathlib import Path
import struct
from zipfile import ZipFile, ZIP_DEFLATED
import zlib
import sys

OUT = Path(__file__).resolve().parents[2] / 'docs' / 'lab' / 'ethanol-window'
# First digest: TSML Zenodo .ts file. Second: the matching UCR .txt input to the author script.
PARTS = {
    'TRAIN': (504, '14434896ad4626ca2d13b344da9585787692d84236fa65e65a82fc201fa5f9ab',
             'c6cfa444b0054f7d0dc1597277c08dd66c5a677625b1da9d797b3af9d70e8699'),
    'TEST': (500, '6173ff098f9bcccf50b754c3f22258e48b7863722653100c2b1f9ad36affe17e',
             '5487c8c8e4918998744d176fd3ea941263e94cab1a25cc58ed5c4c06e43d95d4')
}

def verify_and_copy(z, src, part):
    n, ts_digest, txt_digest = PARTS[part]
    base = 'EthanolLevel_' + part
    meta = z.getinfo(base+'.ts')
    if meta.compress_type != ZIP_DEFLATED:
        raise ValueError('Expected original DEFLATE stream')
    ts, txt = z.read(meta), z.read(base+'.txt')
    if sha256(ts).hexdigest() != ts_digest or sha256(txt).hexdigest() != txt_digest:
        raise ValueError('Source file changed: '+part)
    rows = ts.split(b'@data')[1].strip().splitlines()
    if len(rows) != n:
        raise ValueError('Bad row count')
    for i, (r, original) in enumerate(zip(rows, txt.strip().splitlines(), strict=True)):
        values, label = r.split(b':')
        a = [float(label), *map(float, values.split(b','))]
        b = list(map(float, original.split()))
        if len(a) != 1752 or a != b:
            raise ValueError(f'Different measurement in {part} {i}')
    src.seek(meta.header_offset+26)
    name, extra = struct.unpack('<HH',src.read(4))
    src.seek(name+extra, 1)
    compressed = src.read(meta.compress_size)
    if zlib.decompress(compressed, -15) != ts:
        raise ValueError('Transport stream mismatch')
    (OUT / (part.lower()+'.bin')).write_bytes(compressed)
    print(part, n, 'rows equivalent to .txt.', len(compressed), 'bytes.')

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('python3 prepare.py EthanolLevel.zip')
    with open(sys.argv[1], 'rb') as src, ZipFile(sys.argv[1]) as z:
        for part in PARTS:
            verify_and_copy(z, src, part)
