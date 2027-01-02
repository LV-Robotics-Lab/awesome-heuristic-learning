"""Build a native reference and a local Wasm worker from the pinned chess core."""
from pathlib import Path
import gzip
import json
import os
import subprocess
import sys

REV = 'e369ce772e96e4660c85fe4e06884b119f4f8ee4'
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/rust-hl-chess'
RUSTC = os.environ.get('RUSTC','rustc')
COMPILER = [RUSTC,'--edition=2021','-Copt-level=3','-Ccodegen-units=1','-Cpanic=abort','-Cstrip=symbols']
MODULES = ['magic','position','eval','nnue','search']


def rustc(directory,*args):
    subprocess.run([*COMPILER,*args,'bridge.rs'],cwd=directory,check=True)


def inject(directory):
    # The native build keeps the original filesystem, clock and thread scope.
    rules={621:('sq','promo_sq'),628:('sq','stop_sq'),630:('sq','stop_sq'),
           636:('sq','stop_sq'),646:('sq','nsq'),668:(64,64),671:(64,64),
           682:(64,64),685:(64,64),706:(64,64)}
    p=directory/'eval.rs'
    rows=p.read_text().splitlines()
    assert 'fs::read_to_string' in rows[57]
    rows[57]='    let _ = path; let txt = include_str!("learned_weights.json");'
    for line,(sq,extra) in rules.items():
        row=rows[line-1].strip()
        assert row.startswith(('bonus +=','bonus -='))
        rows[line-1]=f"let before=bonus; {row} crate::rule({line},before,bonus,{sq},{extra});"
    p.write_text('\n'.join(rows)+'\n')

    p=directory/'search.rs'
    rows=p.read_text().splitlines()
    assert rows[17]=='use std::time::Instant;'
    rows[17]='''#[derive(Clone,Copy)] struct Instant;
    impl Instant {
        fn now()->Self{Self}
        fn elapsed(&self)->std::time::Duration{std::time::Duration::ZERO}
    }'''
    assert 'thread::scope' in rows[1018] and rows[1027].strip()=='});'
    rows[1018]='assert_eq!(nt,1);ctxs[0].run(&shared);'
    rows[1019:1028]=['']*9
    after={325:('cl_stm','crate::examined();'),
           808:('0..6','crate::iteration(search_d);'),
           832:('completed_depth','crate::returned(832,self.best_move,sc,-INF_SCORE,INF_SCORE,self.nodes);')}
    for line in [620,704,715,717,720]:
        mv='tt_move' if line==620 else 'm'
        beta='alpha+1.0' if line in [715,717] else 'beta'
        hook=f'if ply==0 {{crate::returned({line},{mv},sc,alpha,{beta},self.nodes);}}'
        after[line]=('sc = -self.pvs(',hook)
    for line,(part,hook) in after.items():
        assert part in rows[line-1],(line,rows[line-1])
        rows[line-1]+=' '+hook
    p.write_text('\n'.join(rows)+'\n')


def build(upstream,work):
    def read(name):
        return subprocess.check_output(['git','-C',str(upstream),'show',REV+':'+name]).decode()
    assert subprocess.check_output(['git','-C',str(upstream),'rev-parse','HEAD'],text=True).strip()==REV
    source={f'src/{m}.rs':read(f'src/{m}.rs') for m in MODULES}
    source['weights/learned_weights.json']=read('weights/learned_weights.json')
    source['bridge.rs']=(HERE/'bridge.rs').read_text()
    source['LICENSE']=read('LICENSE')
    OUT.mkdir(exist_ok=True)
    for target in ['native','wasm']:
        directory=work/target
        directory.mkdir(parents=True,exist_ok=True)
        for name,txt in source.items():
            (directory/Path(name).name).write_text(txt)
        if target=='native':
            rustc(directory,'-o','check')
        else:
            inject(directory)
            rustc(directory,'--target=wasm32-unknown-unknown','--crate-type=cdylib',
                  '-Clink-arg=-zstack-size=5242880','-o',str(OUT/'engine.wasm'))
    (OUT/'engine.wasm').chmod(0o644)
    (OUT/'source.gz').write_bytes(gzip.compress(json.dumps(source,separators=(',',':')).encode(),mtime=0))
    (OUT/'LICENSE.txt').write_text(source['LICENSE'])


if __name__=='__main__':
    build(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve())
