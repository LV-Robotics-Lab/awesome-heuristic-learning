"""Build the audit table from the four stages of the browser comparison."""
import argparse
import csv
from pathlib import Path

HERE = Path(__file__).parent
MODES = ('base_rerank', 'full')
STEPS = ('wheel', 'jpeg', 'hsv', 'pyramid')


def read(path):
    with path.open() as stream:
        return list(csv.DictReader(stream))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('wheel', type=Path, help='OpenCV WASM imdecode, HSV and pyramids')
    p.add_argument('jpeg', type=Path, help='Chrome image decode, WASM HSV and pyramids')
    p.add_argument('hsv', type=Path, help='Chrome image decode, ARM HSV and WASM pyramids')
    p.add_argument('--output', type=Path, default=HERE/'diagnostics.csv')
    args = p.parse_args()
    native = read(HERE/'predictions.csv')
    stages = list(map(read, [args.wheel, args.jpeg, args.hsv, HERE/'browser.csv']))
    assert all(len(rows) == 4000 for rows in [native, *stages])
    counts = {key: [0, 0] for key in STEPS}
    with args.output.open('w', newline='') as out:
        table = csv.writer(out, lineterminator='\n')
        table.writerow(['filename', 'split', 'class', 'native_base_rerank', 'native_full',
                        *(key+'_'+mode for key in STEPS for mode in MODES)])
        for ref, *steps in zip(native, *stages):
            assert all(row['filename'] == ref['filename'] for row in steps)
            if 'rgb_sha256' in steps[1]:
                assert len({r['rgb_sha256'] for r in steps[1:]}) == 1
            mismatch = False
            for key, row in zip(STEPS, steps):
                for i, mode in enumerate(MODES):
                    match = ref[mode] == row[mode]
                    counts[key][i] += int(match)
                    mismatch |= not match
            if mismatch:
                table.writerow([ref['filename'], ref['split'], ref['class'],
                                *(row[m] for row in [ref, *steps] for m in MODES)])
    print(counts)


if __name__ == '__main__':
    main()
