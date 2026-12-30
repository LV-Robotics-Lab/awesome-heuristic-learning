"""Convert the MIT Crazyflow 0.4.0 binary STL surfaces to an indexed, compressed mesh."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct
import zlib

DEST = Path(__file__).resolve().parents[2] / 'docs/lab/drone'
NAMES = ['pcb', 'motors', 'prop-guards', 'connectors', 'connector-pins',
         'battery', 'battery-holder', 'PropL', 'PropR', 'led-diffuser']
REFERENCE = 'd8a0c548dfc63f6fbbf06aef886a42021da4c36b1ea528220fa8c927d0e7a8cf'


def encode(folder):
    payload = bytearray()
    summary = []
    checksum = sha256()
    for name in NAMES:
        prefix = 'cf_' if name == 'led-diffuser' else 'cf21B_'
        raw = (folder/(prefix + name + '.stl')).read_bytes()
        checksum.update(raw)
        n = struct.unpack_from('<I', raw, 80)[0]
        if len(raw) != 50*n + 84 or n > 25000:
            raise ValueError('Expected binary Crazyflow STL')
        points = {}
        indices = bytearray()
        previous = 0
        for i in range(n):
            for offset in (96, 108, 120):
                start = 50*i + offset
                vertex = raw[start:start+12]
                index = points.setdefault(vertex, len(points))
                indices.extend(struct.pack('<h', index-previous))
                previous = index
        summary.append([name, len(points), n])
        payload.extend(b''.join(points))
        payload.extend(indices)
    source = checksum.hexdigest()
    if REFERENCE != source:
        raise ValueError('Different Crazyflow mesh files ' + source)
    # Raw DEFLATE avoids automatic double decompression by HTTP proxies.
    proc = zlib.compressobj(9, zlib.DEFLATED, -15)
    packed = proc.compress(payload) + proc.flush()
    (DEST/'cf21B.bin').write_bytes(packed)
    header = dict(parts=summary, size=len(payload), sha256=sha256(payload).hexdigest())
    (DEST/'mesh.js').write_text('// Indexed Crazyflow 0.4.0 vehicle. See LICENSE-Crazyflow.txt.\n'
                                'export const mesh=' + json.dumps(header, separators=(',', ':')) + ';\n')
    print('Indexed airframe', len(packed), 'bytes', sum(r[2] for r in summary), 'triangles')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    encode(**vars(parser.parse_args()))
