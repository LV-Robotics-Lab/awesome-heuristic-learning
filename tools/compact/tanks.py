"""Convert the CC BY-SA 4.0 Cascaded Tanks validation channels for the browser.

Run with the file CascadedTanksFiles.zip from https://doi.org/10.4121/12960104.v1.
"""
from hashlib import sha256
from pathlib import Path
from struct import unpack_from
from sys import argv
from zipfile import ZipFile
from zlib import decompress

CREDIT = """// Maarten Schoukens, Per Mattson, Torbjörn Wigren and Jean-Philippe Noël (2020).
// Cascaded Tanks Benchmark Combining Soft and Hard Nonlinearities, 4TU.ResearchData.
// https://doi.org/10.4121/12960104.v1
// The validation channels uVal and yVal were converted from MATLAB to JavaScript.
// Both the source data and this conversion are under CC BY-SA 4.0.
// https://creativecommons.org/licenses/by-sa/4.0/
"""


def channels(path):
    expected = "eb0fa05851e8a7136846c2e3b61fbef87def78d0852c86ab91b02ac5db541b51"
    if sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError('Expected the original 4TU version 1 dataset')
    raw = ZipFile(path).read("CascadedTanksFiles/dataBenchmark.mat")
    # These offsets are specific to the pinned MATLAB v5 file.
    p = 128
    while p < len(raw):
        kind, size = unpack_from("<II", raw, p)
        assert kind == 15
        block = decompress(raw[p+8:p+8+size])
        p += 8 + size
        name = block[44:48].rstrip(b"\0").decode()
        if name == "Ts":
            assert block[52] == 4
        if name in ("uVal", "yVal"):
            assert unpack_from("<II", block, 48) == (9, 8192)
            yield name, unpack_from("<1024d", block, 56)


def write(path):
    data = dict(channels(path))
    content = CREDIT
    for name in ("uVal", "yVal"):
        content += f"export const {name} = new Float64Array([\n"
        values = data[name]
        for i in range(0, len(values), 8):
            content += "  " + ", ".join(map(repr, values[i:i+8])) + ",\n"
        content += "]);\n"
    out = Path(__file__).resolve().parents[2] / "docs/lab/tanks/measurements.js"
    out.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    write(Path(argv[1]))
