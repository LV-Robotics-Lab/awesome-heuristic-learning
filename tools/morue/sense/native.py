#!/usr/bin/env python3
"""Record the unmodified UCI engine's scores, nodes, final choices and raw evaluations."""
# SPDX-License-Identifier: GPL-3.0-only
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import time

TOOLS = Path(__file__).resolve().parent
SITE = TOOLS.parents[2] / 'docs/lab/morue/sense'
SENSE = TOOLS / 'upstream/chesssense'
sys.path.insert(0, str(SENSE/'engine'))
from uci import Engine

class Reference(Engine):
    def _line(self):
        text = super()._line()
        if text.startswith('info ') and ' score ' in text:
            self.last = text
        return text

    def search(self, fen, limit):
        self.new_game()
        self.last = None
        move, kind, value = self.go(fen, [], limit, 'nodes' if limit == 20000 else 'depth')
        if not move or not self.last:
            raise RuntimeError(f'{fen} {self.last}')
        def number(name):
            return int(re.search(r'\b' + name + r' (\d+)', self.last)[1])
        return [move, number('depth'), number('nodes'), kind, value]

def positions(args):
    if args.extra:
        return [r[3] for r in json.loads(args.gallery.read_text())] + [
            # In check, castling rights, en passant, promotion, mate, long rule-50 clock, lazy threshold.
            '6k1/6pp/8/8/8/8/4r3/4K3 w - - 0 42',
            'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
            'k7/4p3/8/3pP3/8/8/8/4K3 w - d6 0 22',
            '6k1/P7/8/8/8/3N4/8/6K1 w - - 0 42',
            '7k/5Q2/6K1/8/8/8/8/8 w - - 0 50',
            '3r2k1/5ppp/8/8/8/8/4RPPP/6K1 b - - 98 89',
            '8/8/1k6/2q5/8/8/3N3r/K7 w - - 0 52',
            '6k1/5ppp/8/8/8/8/3Q1PPP/6K1 b - - 0 42',
        ]
    return (SENSE/'referee/openings/dev.fen').read_text().strip().splitlines()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--count',type=int,default=2000)
    parser.add_argument('--limits', nargs='+', type=int, default=[1,2,3,4,20000])
    parser.add_argument('--gallery',type=Path,default=SITE.parent / 'positions.json')
    parser.add_argument('--extra',action='store_true')
    args = parser.parse_args()
    fens = positions(args)[:args.count]
    assert all(n in [1,2,3,4,20000] for n in args.limits)
    result = dict(limits=args.limits, positions='morue + controls' if args.extra else 'dev.fen',
                  fenSHA=sha256(('\n'.join(fens)+'\n').encode()).hexdigest(),rows=[])
    engine = Reference(str(args.engine.resolve()), {'CS_TABLE':str(SITE/'table.bin')})
    start = time.monotonic()
    try:
        for i,fen in enumerate(fens,1):
            raw = engine.raw_eval(fen)
            row = [engine.search(fen, n) for n in args.limits]
            result['rows'].append([fen,raw,*row])
            if i % 100 == 0 or i == len(fens):
                print(i, f'{time.monotonic()-start:.2f}s', row[-1], flush=True)
                args.output.write_text(json.dumps(result,separators=(',',':'))+'\n')
    finally:
        engine.close()

if __name__=='__main__':
    main()
