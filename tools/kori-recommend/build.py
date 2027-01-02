"""Build the reactive browser adapter from a pinned upstream checkout."""
import argparse, csv, io, tempfile, struct, subprocess
from pathlib import Path
root = Path(__file__).resolve().parent
dest = root.parents[1]/'docs/lab/kori-recommend'
rev = '1eee18e784b768a96a762386da5f245502f4fa72'

def read(path):
    return subprocess.check_output(['git','-C',args.repo,'show',f'{rev}:{path}'])

def prepare(tmp):
    files=['run.cpp','quota.hpp','check.hpp','learner.hpp','policies.hpp','USAGE.md','score.py']
    (dest/'source').mkdir(exist_ok=True,parents=True)
    (dest/'LICENSE.txt').write_bytes(read('LICENSE'))
    for name in files:
        source=read('methods/recommend/'+name)
        (dest/'source'/(name+'.txt')).write_bytes(source)
        lines=source.decode().splitlines()
        if name=='run.cpp':
            lines=lines[:34]
            lines[2:6]=['']*4
            lines[15]='    World() = default;\n'+lines[15]
            name='world.hpp'
        elif name=='learner.hpp':
            # Match the published builds' single rounding for a contraction.
            lines[40]=lines[40].replace('score[i]+=w[j]*rates[j][i]', 'score[i]=std::fma(w[j],rates[j][i],score[i])')
            lines[44]=lines[44].replace('value[i]+=w[j]*max(0.,rates[j][i]-rates[j][leader])','value[i]=std::fma(w[j],max(0.,rates[j][i]-rates[j][leader]),value[i])')
            lines[82]+=' if(details_enabled)copy_n(w.begin(),4,snapshot+50);'
            lines[47]=lines[47].replace('return leader;', '{ mark(4);return leader;}')
            lines[50]=lines[50].replace('return value[c]>.0008?c:leader;', '{ mark(5);return value[c]>.0008?c:leader;}')
            lines[75]=lines[75].replace('return;', '{mark(13);return;}')
            for line,id in [(67,6),(69,7),(83,14),(39,15),(42,16),(45,17)]:
                lines[line-1]+=f' mark({id});'
        elif name=='check.hpp':
            lines[13]+=' snapshot[31]=a;'
            lines[15]=lines[15].replace('return leader;', '{mark(8);return leader;}')
            lines[21]+=' mark(9);'
        elif name=='quota.hpp':
            lines[14]=lines[14].replace('return leader;','{mark(1);return leader;}')
            lines[17]+=' mark(2);'
            lines[31]+=' mark(3);'
            lines[33]+=' mark(10);'
            lines[50]+=' snapshot[32]=1;'
            lines[51]+=' mark(18);'
        (tmp/name).write_text('\n'.join(lines)+'\n')
    rows=csv.DictReader(io.StringIO(read('data/V/worlds.csv').decode()))
    with (dest/'worlds.bin').open('wb') as f:
        for i,row in enumerate(rows):
            assert int(row['seed'])==61000+i
            f.write(struct.pack('<HBB',*[int(row[k]) for k in ['change','old','up']]))
            bits=row['warm01']
            f.write(bytes(int(bits[j:j+8],2) for j in range(0,1536,8)))
            f.write(bytes.fromhex(row['deciles']))
        assert f.tell()==512*4804

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('repo')
    parser.add_argument('compiler')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        prepare(Path(work))
        subprocess.run([args.compiler, '-std=c++17','-O3','-ffp-contract=off','-fno-fast-math',
                        '-mexec-model=reactor','-fno-exceptions','-Wl,--strip-all','-I'+work,
                        str(root/'bridge.cpp'),'-o',str(dest/'feed.wasm')],check=True)
