"""Record decoded native RGB checksums for the 4,000-image browser comparison."""
import argparse
import csv
import hashlib
from pathlib import Path
from zipfile import ZipFile

import cv2
import numpy as np

from evaluate import ARCHIVE


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    cv2.setNumThreads(1)
    with args.archive.open('rb') as stream:
        assert hashlib.file_digest(stream, 'sha256').hexdigest() == ARCHIVE
    with Path(__file__).with_name('predictions.csv').open() as f, ZipFile(args.archive) as z, \
            args.output.open('w', newline='') as dest:
        writer = csv.writer(dest, lineterminator='\n')
        writer.writerow(['filename', 'rgb_sha256'])
        for row in csv.DictReader(f):
            name = row['filename']
            data = z.read('tiny-imagenet-200/train/' + name.split('_')[0] + '/images/' + name)
            bgr = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
            assert bgr.shape == (64, 64, 3)
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            writer.writerow([name, hashlib.sha256(rgb.tobytes()).hexdigest()])


if __name__ == '__main__':
    main()
