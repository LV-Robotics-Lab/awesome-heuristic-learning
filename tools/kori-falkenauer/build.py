"""Prepare checked OR-Library inputs and compile an instrumented source copy."""
from hashlib import sha256
from pathlib import Path
import os
import json
import subprocess
import sys

from cases import cases

root=Path(__file__).resolve().parent
lab=root.parents[1]/'docs/lab/kori-falkenauer'
work=Path(sys.argv[1]).resolve()
compiler=Path(os.environ['WASI_SDK_PATH'])/'bin/clang++'
pack='9e7c2cc705f437a3d0ace499e580d257f2ca2b294220c1c992293e5497005e67'
repair='6a7ab2be908cf132e03087bb71c9a624da84337a24059ec65eb9efa19f4b947b'
os.chdir(work)
for line in (root/'SHA256SUMS').read_text().splitlines():
    digest,path=line.split()
    assert sha256(Path(path).read_bytes()).hexdigest()==digest
instances={name:[c,ref,a] for name,c,n,ref,a,split in cases() if split=='test'}
assert len(instances)==128 and max(len(a) for c,ref,a in instances.values())==1000
(lab/'instances.json').write_text(json.dumps(instances,separators=(',',':'))+'\n')

# Keep original line positions. The timer shim keys on __LINE__ at clock().
def insert(filename,pin,out,hooks):
    src=(lab/(filename+'.txt')).read_bytes()
    assert sha256(src).hexdigest()==pin
    lines=src.decode().splitlines()
    for line,change in hooks.items():
        old=lines[line-1]
        if isinstance(change,str):
            lines[line-1]=old+change
        else:
            a,b=change
            assert old.count(a)==1,(line,a)
            lines[line-1]=old.replace(a,b)
    out.write_text('\n'.join(lines)+'\n')

def improve(line,expr='b'):
    return 'best='+expr+';',('{int former=best.size();best='+expr+';'
            'gallery::improved('+str(line)+',best,former);}')

insert('pack.cpp',pack,work/'kernel.cpp',{
    17:'gallery::save(17,b,int(a.size()),a.front(),a.back());',
    22:'gallery::bfd(b,x,j,r[j],int(a.size()));',
    33:'if(gallery::showBin(b.size(),a.size()))gallery::save(33,b,x,cap-x,anchor,int(b.size()),&bin);',
    44:'if(gallery::showBin(b.size(),a.size()))gallery::save(44,b,a[p],q>=0?a[q]:0,room,int(b.size()),&bin);',
    46:'if(gallery::showBin(b.size(),a.size()+1))gallery::save(46,b,v,int(bin.size()),room,int(b.size()),&bin);',
    48:'if(gallery::hot && (b.size()<=3 || a.size()<=5))gallery::save(48,b,int(a.size()),room,0,int(b.size())-1);',
    61:'gallery::save(61,Sol{},n,cap,lower);',
    62:'gallery::save(62,common,int(common.size()),lower);',
    66:'gallery::save(66,best,tight,alg,lower);',
    68:('auto b=fillbin(a,k);if(b.size()<best.size())best=b;',
        'gallery::attempt(k+1);auto b=fillbin(a,k);if(b.size()<best.size())'+improve(68)[1]),
    69:'gallery::save(69,Sol{},int(cover.pats.size()),int(cover.values.size()));',
    71:'gallery::attempt(k,false,true);if(gallery::hot)gallery::save(71,cover.cur,k,n);',
    72:improve(72,'cover.cur'),
    77:'gallery::attempt(k,!(k%244==1||k<=4));if(gallery::hot)gallery::save(77,cur,k,int(cur.size()));',
    78:'if(gallery::hot)gallery::save(78,b,int(b.size()),int(cur.size()),int(loss(b)));',
    79:improve(79),
    80:('cur=b;','{cur=b;if(gallery::hot)gallery::save(80,cur,int(cur.size()),int(loss(cur)));}'),
    81:('cur=best;','{cur=best;if(gallery::hot)gallery::save(81,cur,int(cur.size()));}'),
    83:'gallery::attempt(k+1);',
    85:improve(85),
    87:'gallery::step=k;gallery::save(87,best,int(best.size()),k,lower);',
    90:('}','return 0;}')
})
insert('repair.hpp',repair,work/'repair.hpp',{
    34:'if(gallery::showCover(cur.size(),left,steps))gallery::save(134,cur,pick,count[pick],int(choices.size()));',
    38:'if(gallery::showCover(cur.size(),left,steps))gallery::save(138,cur,x,y,z,int(cur.size())-1);',
    40:'gallery::pop(cur,x,y,z);',
    54:'if(gallery::hot){Sol ordered;for(auto& ix:order)ordered.push_back(b[ix.second]);'
       'gallery::save(154,ordered,n,take,k,n-take);}',
    58:('pool.insert(pool.end(),r.begin(),r.end());',
        '{pool.insert(pool.end(),r.begin(),r.end());if(gallery::hot&&j+1==n){'
        'gallery::fixed=keep;gallery::save(158,keep,n,take,int(pool.size()));}}'),
    62:'if(gallery::hot)gallery::save(162,keep,take,int(t.size()),int(keep.size()),n-take);'
})
out=lab/'pack.wasm'
subprocess.run([str(compiler),'-std=c++17','-O3','-ffp-contract=off','-fwasm-exceptions',
                '-mllvm','-wasm-use-legacy-eh=false','-mexec-model=reactor','-Wl,--strip-all',
                '-Wl,--export=address','-Wl,--export=dispatch','-Wl,--export=threshold',
                '-I'+str(work),str(root/'bridge.cpp'),'-lunwind','-o',str(out)],check=True)
out.chmod(0o644)
for f in (out,lab/'instances.json'):
    print(f.name,f.stat().st_size,sha256(f.read_bytes()).hexdigest())
