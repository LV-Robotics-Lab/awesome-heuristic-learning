"""Run HL-ImageNet Phase 2 on the ten classes and file IDs listed in its EDA."""
import argparse
from collections import Counter
import csv
import hashlib
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from zipfile import ZipFile

import cv2
import numpy as np

REVISION = '64cf016273a511edf1b89a8620b2c9dc996c7b11'
ARCHIVE = '6198c8ae015e2b3e007c7841da39ec069199b9aa3bfa943a462022fe5e43c821'
MODES = ['base_rerank', 'full']


def training_stats(image):
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    return [*cv2.mean(hsv)[:3], cv2.Laplacian(gray, cv2.CV_64F).var()]


def names(wnid, order):
    series = [f'{wnid}_{i}.JPEG' for i in range(500)]
    return sorted(series) if order == 'filename' else series


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--order', choices=['filename', 'number'], default='filename',
                        help='number is a diagnostic only, not the published split')
    args = parser.parse_args()
    root = args.source.resolve()
    git = ['git', '-C', str(root)]
    assert subprocess.check_output([*git, 'rev-parse', 'HEAD'], text=True).strip() == REVISION
    eda = 'docs/phase2/phase2_eda.md'
    subprocess.run([*git, 'diff', '--quiet', 'HEAD', '--', 'hlinet', eda], check=True)
    ids = dict(re.findall(r'\| \d+ \| (\w+) \| (n\d+) \|', (root / eda).read_text()))
    with args.archive.open('rb') as stream:
        assert hashlib.file_digest(stream, 'sha256').hexdigest() == ARCHIVE

    sys.path.insert(0, str(root))
    from hlinet.classifier.predict import predict
    from hlinet.eval.dataset import PHASE2_CLASSES
    assert list(ids) == PHASE2_CLASSES and len(ids) == 10
    cv2.setNumThreads(1)
    stats_checked = 0

    with tempfile.TemporaryDirectory() as work, ZipFile(args.archive) as data, \
            args.output.open('w', newline='') as out:
        writer = csv.writer(out, lineterminator='\n')
        writer.writerow(['split', 'filename', 'class', *MODES])
        for split, start in [('train', 0), ('val', 200)]:
            counts = Counter()
            for label, wnid in ids.items():
                observed = []
                for name in names(wnid, args.order)[start:start+200]:
                    path = Path(work) / name
                    path.write_bytes(data.read(f'tiny-imagenet-200/train/{wnid}/images/{name}'))
                    guesses = []
                    for mode in MODES:
                        image = cv2.imread(str(path))
                        assert image.shape == (64, 64, 3)
                        if split == 'train' and mode == MODES[0]:
                            observed.append(training_stats(image))
                        guesses.append(predict(image, mode=mode).label)
                    writer.writerow([split, name, label, *guesses])
                    a, b = guesses
                    counts['rerank'] += a == label
                    counts['full'] += b == label
                    counts['changed'] += a != b
                    counts['fixed'] += a != label == b
                    counts['lost'] += a == label != b
                    path.unlink()
                if split == 'train':
                    row = next(line.split('|') for line in (root / eda).read_text().splitlines()
                               if line.startswith(f'| {label} |'))
                    expected = [float(row[i]) for i in (2, 3, 4, -2)]
                    actual = [round(float(x), n) for x, n in zip(
                        np.mean(observed, axis=0), [1, 1, 1, 0], strict=True)]
                    stats_checked += sum(a == b for a, b in zip(actual, expected, strict=True))
                    print('HSV and Laplacian', label, actual, expected)
                print(split, label, dict(counts), flush=True)
                out.flush()
            if split == 'train':
                print(f'Training summary values matched: {stats_checked}/40', flush=True)
                if args.order == 'filename':
                    assert stats_checked == 40
            assert counts['full'] - counts['rerank'] == counts['fixed'] - counts['lost']


if __name__ == '__main__':
    run()
