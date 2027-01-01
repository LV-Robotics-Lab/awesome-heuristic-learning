#!/usr/bin/env python3
"""Follow each observed branch from the root and re-evaluate its first measured position."""
# SPDX-License-Identifier: GPL-3.0-only
import argparse
import gzip
import json
import sys
from collections import Counter
from pathlib import Path
import chess

TOOLS=Path(__file__).resolve().parent
SITE=TOOLS.parents[2]/'docs/lab/morue/sense'
sys.path.insert(0,str(TOOLS / 'upstream/chesssense/engine'))
from uci import Engine

def check(work,src,path):
    stats=Counter()
    engine=Engine(str(work/'sense-native'),{'CS_TABLE':str(SITE/'table.bin')})
    try:
        with gzip.open(work/src,'rt') as source:
            for i, line in enumerate(source,1):
                row=json.loads(line)
                start=chess.Board(row['fen'])
                assert start.is_valid(),(i,row['fen'],start.status())
                legal={m.uci() for m in start.legal_moves}
                assert set(row['moves'])==legal and set(row['wins'])<=legal,(i,legal^set(row['moves']))
                stats['positions']+=1
                stats['legalRootMoves']+=len(legal)
                stats['events']+=row['events']
                seen=0
                for sequence, (snapshot,count) in row['seen']:
                    board=start.copy(stack=False)
                    skips=0
                    for move in sequence.split():
                        if move=='0000':
                            # Null-move search does not increment Stockfish's gamePly.
                            assert not board.is_check()
                            skips+=1
                            stats['nullMoves']+=1
                        board.push_uci(move)
                        stats['plies']+=1
                    fen,raw=snapshot.split('|')
                    fields=board.fen(en_passant='xfen').split()
                    if skips:
                        # Stockfish derives fullmove from gamePly and the side to move.
                        fields[-1]=str(1+(board.ply()-skips-int(board.turn==chess.BLACK))//2)
                    assert ' '.join(fields)==fen,(i,row['fen'],sequence,fields,fen)
                    raw_native=engine.raw_eval(fen)
                    assert raw_native==int(raw),(i,fen,raw_native,raw)
                    stats['distinctPaths']+=1
                    seen+=count
                assert seen==row['inspected']
                stats['measured']+=seen
                if i%250==0: print(i,stats['distinctPaths'],flush=True)
    finally:
        engine.close()
    report=json.loads((path/'summary.json').read_text())['limits'].values()
    assert stats['events']==sum(r['choices']+r['interrupted'] for r in report)
    assert stats['measured']==sum(r['leaves'] for r in report)
    print(path.name,dict(stats),flush=True)
    (path/'paths.json').write_text(json.dumps(dict(chess=chess.__version__,**stats),indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('work',type=Path)
    args=p.parse_args()
    if not __debug__: raise RuntimeError('Enable assertions for verification.')
    for src,dest in (('extra-paths.gz','controls'),('dev-paths.gz','dev')):
        check(args.work.resolve(),src,TOOLS/dest)
