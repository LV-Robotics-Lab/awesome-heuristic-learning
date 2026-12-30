"""Index the gallery's paired photographs from the original Tiny ImageNet archive."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import cv2
import numpy as np

from manifest import TARGET

# Each pair triggers the same branch. All labels are ground truth for the UI.
# No class or split information accompanies the JPEG bytes into the worker.
PAIRS = [
    ('fruit', 'n07753592_275', 'n07747607_369'),
    ('animals', 'n02099601_167', 'n02132136_367'),
    ('vehicles', 'n04146614_196', 'n04285008_322'),
    ('forest', 'n02132136_179', 'n07734744_441'),
    ('ocean', 'n01910747_161', 'n02056570_344'),
    ('orange', 'n04398044_217', 'n07747607_328'),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    with Path(__file__).with_name('predictions.csv').open() as f:
        rows = {row['filename']: row for row in csv.DictReader(f)}
    with args.archive.open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == (
            '6198c8ae015e2b3e007c7841da39ec069199b9aa3bfa943a462022fe5e43c821')
    pairs = {}
    with ZipFile(args.archive) as data:
        for tag, first, second in PAIRS:
            pairs[tag] = {}
            for split, stem in [('train', first), ('val', second)]:
                name = stem + '.JPEG'
                row = rows[name]
                assert row['split'] == split
                jpeg = data.read(f'tiny-imagenet-200/train/{stem.split("_")[0]}/images/{name}')
                bgr = cv2.imdecode(np.frombuffer(jpeg, dtype=np.uint8), cv2.IMREAD_COLOR)
                rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                pairs[tag][split] = dict(file=name, truth=row['class'],
                                         rgb=hashlib.sha256(rgb.tobytes()).hexdigest(),
                                         sha=hashlib.sha256(jpeg).hexdigest())
    (TARGET / 'examples.json').write_text(json.dumps(pairs, indent=2) + '\n')


if __name__ == '__main__':
    main()
