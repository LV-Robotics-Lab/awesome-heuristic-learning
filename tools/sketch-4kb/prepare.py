"""Build a small CC BY 4.0 test set using only the test.npy member of each archive.

Read legacy NumPy pickle opcodes as data. Never unpickle a remote object.
"""
from pathlib import Path
import argparse
import hashlib
import io
import json
import pickletools
import struct
import urllib.request
import zipfile
import zlib

import numpy as np

FILES = {
    "cat": "4b394ef18c9115c0fdd7976f1c7cdc3e9115659a08a726102d4caa48c9a0cf04",
    "face": "841aeec53269ae82efda8af6b612ade6d75b4c79fac1968e64fbc92670d73808",
    "bicycle": "bd75e338c71a16ed45d714f1dea42aa6f7e0bfea2cbb16dcb2e35e8f83f9d963",
}
DATA = "https://storage.googleapis.com/quickdraw_dataset/sketchrnn/"
FRACTIONS = (.25, .50, .75)


def download(name):
    def region(spec, limit):
        r = urllib.request.Request(DATA+name+".npz", headers={"Range": "bytes="+spec})
        with urllib.request.urlopen(r, timeout=45) as response:
            raw = response.read(limit+1)
            if response.status != 206 or len(raw) > limit:
                raise ValueError("HTTP byte ranges required")
            return raw, response.headers.get("x-goog-generation")

    trailer, version = region("-2048", 2048)
    if trailer[-22:-18] != b"PK\x05\x06":
        raise ValueError("Missing ZIP directory")
    directory = struct.unpack_from("<I", trailer, -10)[0]
    remaining = trailer[-directory-22:-22]
    while remaining:
        fields = struct.unpack_from("<4s6H3I5H2I", remaining)
        if fields[0] != b"PK\x01\x02":
            raise ValueError("Unexpected ZIP entry")
        filename = remaining[46:46+fields[10]]
        remaining = remaining[46+sum(fields[10:13]):]
        if filename != b"test.npy":
            continue
        crc, length, expected = fields[7:10]
        address = fields[-1]
        if fields[4] not in (0, 8) or max(length, expected) > 2_000_000:
            raise ValueError("Unexpected member size or method")
        raw, new_version = region(f"{address}-{address+length+400}", length+401)
        if raw[:4] != b"PK\x03\x04" or new_version != version:
            raise ValueError("Source archive changed")
        start = 30+sum(struct.unpack_from("<HH", raw, 26))
        body = raw[start:start+length]
        if fields[4] == 8:
            body = zlib.decompressobj(-15).decompress(body, expected+1)
        if len(body) != expected or zlib.crc32(body) != crc:
            raise ValueError("Bad ZIP member")
        return body
    raise ValueError("No test split")


def member(name, folder):
    if not folder:
        return download(name)
    raw = folder/(name+".npy")
    if raw.exists():
        return raw.read_bytes()
    with zipfile.ZipFile(folder/(name+".npz")) as archive:
        with archive.open("test.npy") as f:
            return f.read(2_000_001)


def pen_deltas(data, name):
    if hashlib.sha256(data).hexdigest() != FILES[name]:
        raise ValueError("Expected the published test.npy for "+name)
    start = 10 + struct.unpack_from("<H", data, 8)[0]
    # After each shape tuple the payload is stored as little-endian int16.
    # Extract literal byte strings only. GLOBAL, REDUCE and BUILD never run.
    items, shape, prev, sent = [], None, None, 0
    for op, arg, _ in pickletools.genops(io.BytesIO(data[start:])):
        if op.name.startswith("BININT"):
            items.append(arg)
        if op.name == "TUPLE2":
            shape = items[-2:]
        if op.name in ("BINSTRING", "SHORT_BINSTRING") and prev == "NEWFALSE":
            buf = arg.encode("latin1")
            if shape[1] != 3 or shape[0]*6 != len(buf):
                raise ValueError("Invalid sketch shape")
            yield np.frombuffer(buf, dtype="<i2").reshape(shape)
            sent += 1
            items.clear()
        prev = op.name
    if sent != 2500:
        raise ValueError("Expected 2500 held-out drawings")


def paths(raw):
    coords = np.cumsum(raw[:, :2], axis=0, dtype=np.int64)
    marks = np.flatnonzero(raw[:, 2] > 0)+1
    return [s for s in np.split(coords, marks) if len(s)]


def lengths(s):
    v = np.diff(s, axis=0).astype(float)
    return np.hypot(v[:, 0], v[:, 1])


def prefix(drawing, fraction):
    # The released evaluator may stop on a stroke boundary within 2% of
    # total ink. Otherwise it interpolates the partial stroke's endpoint.
    segments = [lengths(s) for s in drawing]
    lens = [row.sum() for row in segments]
    total = sum(lens)
    remaining = total*fraction
    for i, length in enumerate(lens):
        if length <= 1.0001*remaining + 1e-9:
            remaining -= length
            continue
        if remaining <= .02*total:
            if i:
                return [i, 0]
            return [0, 1, *drawing[0][1].tolist()]
        line = np.r_[0., np.cumsum(segments[i])]
        k = int(np.searchsorted(line, remaining))
        alpha = (remaining-line[k-1])/max(line[k]-line[k-1], 1e-9)
        s = drawing[i]
        tip = s[k-1] + alpha*(s[k]-s[k-1])
        return [i, k, *np.round(tip, 2).tolist()]
    return [len(drawing), 0]


def prepare(name, directory):
    selected = []
    drawings = pen_deltas(member(name, directory), name)
    for raw_id, pen in enumerate(drawings):
        if len(selected) == 250:
            continue
        strokes = paths(pen)
        if not 2 <= len(strokes) <= 16 or not any(lengths(s).sum() > 0 for s in strokes):
            continue
        cuts = [prefix(strokes, frac) for frac in FRACTIONS]
        n = len(strokes)
        whole = [min(n-1, max(1, round(frac*n))) for frac in FRACTIONS]
        selected.append([raw_id, [s.tolist() for s in strokes], cuts, whole])
    if len(selected) != 250:
        raise ValueError("Incomplete sample")
    return selected


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--local", type=Path, help="directory with .npz or extracted test files named cat.npy, face.npy, bicycle.npy")
    args = parser.parse_args()
    catalog = {kind: prepare(kind, args.local) for kind in FILES}
    out = (json.dumps(catalog, separators=(",", ":"), allow_nan=False)+"\n").encode()
    with args.output.open("xb") as stream:
        stream.write(out)
    print(hashlib.sha256(out).hexdigest(), len(out), "bytes")
