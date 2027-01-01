"""Run unmodified upstream main.cc in a fresh process per board and per GTP command."""
import argparse
import json
import os
from pathlib import Path
import subprocess as sp
from tempfile import TemporaryDirectory
from rounds_data import SEED, PRESETS, isolate, lineage, opening, unique, weights

LETTERS='ABCDEFGHJKLMNOPQRST'


def vertex(p):
    return 'pass' if p==361 else LETTERS[p%19]+str(19-p//19)


def ask(exe, policy, moves, mode):
    params = [exe,'--visits','3072','--seed',str(SEED)]
    if policy:
        params.extend(['--policy',policy])
    setup = ''.join(f'play {"BW"[i%2]} {vertex(p)}\n' for i,p in enumerate(moves))
    action = f'{mode} {"BW"[len(moves)%2]}\nstats\nquit\n'
    session = sp.run(params, input=setup+action,text=True,capture_output=True,timeout=25)
    if session.returncode:
        raise RuntimeError(session.stderr)
    replies = [s[1:].strip() for s in session.stdout.strip().split('\n\n') if s.startswith('=')]
    if len(replies)!=len(moves)+3 or any(replies[:len(moves)]):
        raise ValueError(session.stdout)
    return replies[-3], int(replies[-2].split()[1])


def check(exe,policy,moves):
    choice, sims = ask(exe, policy, moves, 'genmove')
    # sample prints the entire root before drawing its move. Use a fresh instance
    # so its random draw cannot influence genmove. Ignore the sampled move.
    output, used = ask(exe, policy, moves, 'sample')
    counts = [0]*362
    for pair in output.split()[1:]:
        pos,count = map(int,pair.split(':'))
        counts[pos] = count
    best = max([361,*range(361)],key=counts.__getitem__)
    if max(counts)<=0 or vertex(best)!=choice or used!=sims:
        raise ValueError([choice,best,used,sims])
    return dict(ply=len(moves),choice=choice,sims=sims,counts=counts)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('go',type=Path)
    ap.add_argument('work',type=Path)
    ap.add_argument('--only',nargs='+')
    ap.add_argument('--resume',action='store_true')
    ap.add_argument('--compiler',default=os.environ.get('CXX','c++'))
    args=ap.parse_args()
    rows=lineage(args.go)
    opening_moves=opening(args.go)
    out=args.work/'native'
    out.mkdir(exist_ok=True,parents=True)
    for module,group in unique(rows,args.only).items():
        if args.resume:
            group=[k for k in group if not (out/(k+'.json')).is_file()]
        if not group:
            continue
        with TemporaryDirectory() as d:
            tmp = Path(d)
            isolate(args.go,tmp,rows[module])
            exe = tmp/'player'
            sp.run([args.compiler,'-O3','-DNDEBUG','-std=c++17','-ffp-contract=off',
                    '-I',tmp,tmp/'main.cc','-o',exe],check=True)
            for name in group:
                policy=weights(args.go,args.work/'input',rows[name])
                results=[check(exe,policy,opening_moves[:ply]) for ply in PRESETS]
                print(name,*(q['choice'] for q in results),flush=True)
                obj = out/(name+'.json')
                obj.with_suffix('.tmp').write_text(json.dumps(results,separators=(',',':')))
                obj.with_suffix('.tmp').replace(obj)


if __name__=='__main__':
    main()
