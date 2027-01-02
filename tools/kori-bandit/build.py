"""Build the unmodified native reference and instrumented WASI reactor."""
from pathlib import Path
from hashlib import sha256
import os
import subprocess
import sys

here = Path(__file__).resolve().parent
lab = here.parents[1] / 'docs/lab/kori-bandit'
sdk = Path(os.environ['WASI_SDK_PATH'])
raw = (lab/'policies.hpp.txt').read_text()
assert sha256(raw.encode()).hexdigest() == 'f55c0c1452cc1bf91c2259d75d98c98ae19d40a003b132e4a693254874c06008'
arena = (lab/'arena.hpp.txt').read_text()


def inject(text, patches):
    lines = text.splitlines()
    for i, patch in patches.items():
        row = lines[i-1]
        old, new = patch if isinstance(patch, tuple) else (row, row+' record('+str(i)+', '+patch+');')
        assert row.count(old) == 1, (i, row, old)
        lines[i-1] = row.replace(old, new)
    return '\n'.join(lines)+'\n'


policy_trace = {
    28: 't,k,cap,credit,window',
    36: ('p=max(p,(win[i]+1)/(win[i]+lose[i]+2));',
         '{p=max(p,(win[i]+1)/(win[i]+lose[i]+2)); record(36,i,p,win[i],lose[i]);}'),
    37: 'delay,p',
    38: 'count',
    39: 'i,t-last[i],delay',
    40: 'i,f,win[i],lose[i]',
    41: 'i,win[i],lose[i],last[i]',
    55: 'i,x,y,win[i],lose[i]',
    56: 'i,p',
    57: ('if(p>best)best=p,a=i;', 'if(p>best){best=p,a=i;record(57,a,best);}'),
    59: ('return a;', 'record(59,a,best);return a;'),
    62: ('return 0;', '{record(62,s,n,0);return 0;}'),
    63: ('return s*log(double(s)/n)+(n-s)*log(double(n-s)/n);',
         'const double z=s*log(double(s)/n)+(n-s)*log(double(n-s)/n);record(63,s,n,z);return z;'),
    65: 'a,r',
    81: 'a,win[a],lose[a],t',
    83: 'int(queue.size())',
    86: 'i,b,win[i],lose[i]',
    90: 'a,u.back(),int(u.size())-1',
    92: ('if(n%4||n<16)return;', 'record(92,n,!(n%4||n<16));if(n%4||n<16)return;'),
    93: 'pooled,n',
    96: ('evidence(s,w)+evidence(u[n-w],n-w)-pooled',
         'evidence_score(evidence(s,w)+evidence(u[n-w],n-w)-pooled,w,s)'),
    97: 'resets',
    98: ('win[i]=lose[i]=0,cum[i]={0};', '{win[i]=lose[i]=0,cum[i]={0};record(98,i);}'),
    100: ('break;', 'record(100,a,s,w-s);break;')
}
arena_trace = {
    46: ('Policy& agent = players[j];', 'Policy& agent = players[j];record(-46,turn,phase,j);'),
    47: ('agent.choose();', 'agent.choose();record(-47,a);'),
    49: ('<< 32);','<< 32);record(-49,a,chance,draw[a],r);'),
    52: ('best - chance;', 'best - chance;record(-52,best,chance,regret[j],paid[j]);')
}

work = Path(sys.argv[1]).resolve()
work.mkdir(exist_ok=True, parents=True)
args = ['-std=c++17','-O3','-ffp-contract=off','-fno-exceptions', '-I'+str(work), str(here/'driver.cpp')]
for probe in [False, True]:
    (work/'policies.hpp').write_text(inject(raw, policy_trace) if probe else raw)
    (work/'arena.hpp').write_text(inject(arena, arena_trace) if probe else arena)
    if not probe:
        subprocess.run([os.getenv('CXX','clang++'),*args,'-o',str(work/'oracle')],check=True)
        continue
    exports = ['-Wl,--export='+k for k in ['begin_trial','advance_to','trace_for','history_ptr']]
    output=lab/'bandit.wasm'
    subprocess.run([str(sdk/'bin/clang++'),*args,'-mexec-model=reactor','-Wl,--strip-all',*exports,
                    '-o',str(output)],check=True)
    output.chmod(0o644)
    print(output.name,output.stat().st_size,sha256(output.read_bytes()).hexdigest())

