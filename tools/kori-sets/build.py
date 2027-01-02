"""Compile both pinned kernels, adding statement-level callbacks for replay."""
from hashlib import sha256
from pathlib import Path
import os
import subprocess
import sys
from data import root,lab

work=Path(sys.argv[1]).resolve()
work.mkdir(exist_ok=True)
compiler=Path(os.environ['WASI_SDK_PATH'])/'bin/clang++'
def build(name,pin,start,end,ms,hooks):
    src=(lab/(name+'.cpp.txt')).read_bytes()
    assert sha256(src).hexdigest()==pin
    lines=src.decode().splitlines()
    for line,change in hooks.items():
        old=lines[line-1]
        if isinstance(change,str):lines[line-1]=old+change
        else:
            a,b=change
            assert old.count(a)==1,(line,a)
            lines[line-1]=old.replace(a,b)
    (work/'kernel.cpp').write_text('\n'.join(lines)+'\n')
    out=lab/(name+'.wasm')
    subprocess.run([str(compiler),'-std=c++17','-O3','-ffp-contract=off','-fwasm-exceptions',
                    '-mllvm','-wasm-use-legacy-eh=false','-mexec-model=reactor','-Wl,--strip-all',
                    '-Wl,--export=address','-Wl,--export=dispatch','-Wl,--export=threshold',
                    '-Wl,--export=winning','-Wl,--export=roundId','-D'+name.upper(),
                    f'-DSTART_LINE={start}',f'-DEND_LINE={end}',f'-DBUDGET={ms}',
                    '-I'+str(work),str(root/'bridge.cpp'),'-lunwind','-o',str(out)],check=True)
    out.chmod(0o644)
    for f in (out,lab/(name+'.csv')):
        print(f.name,f.stat().st_size,sha256(f.read_bytes()).hexdigest())

build('cover','0f3d8852b43101ee6f3da9da2db870915e5e45a5578d9044ef9e1cb4f2336134',95,98,60,{
    20:'if(gallery::phase==0){if(gallery::pickrow(missing.size()))gallery::note(20,loops,cost,record,s,selected,fees[s],missing.size(),gallery::row);++gallery::count;}',
    25:'if(gallery::hot&&gallery::phase!=2&&gallery::count++<4)gallery::note(25,loops,cost,record,s,selected,fees[s],missing.size());',
    28:'gallery::begin(loops,1);',
    34:('record=cost,best=selected;','{gallery::save(loops,cost,record,selected);record=cost,best=selected;}'),
    37:'gallery::begin(loops,0);',
    45:'gallery::row=u;if(gallery::pickrow(missing.size())){gallery::note(45,loops,cost,record,-1,selected,u,cand.size(),missing.size());}',
    50:('continue;','{if(gallery::hot&&!gallery::shown++)gallery::note(50,loops,cost,record,j,selected,u,fees[j],2*cheap[u]);continue;}'),
    58:('add(b);','if(gallery::pickrow(missing.size()))gallery::note(58,loops,cost,record,b,selected,u,fees[b],int(top*1000));add(b);'),
    62:'gallery::begin(loops,2);',
    65:'if(gallery::hot)gallery::note(65,loops,cost,record,-1,selected);',
    69:'gallery::phase=3;if(gallery::hot)gallery::note(69,loops,cost,record,-1,selected,count);',
    86:'gallery::note(86,loops,cost,record,-1,selected,m,n,allowed.size());',
    96:'gallery::note(96,loops,cost,record,-1,selected,initial);',
    98:'gallery::note(98,loops,record,record,-1,best,examined,removals,initial);',
    100:('}','return 0;}')
})
build('cut','49dbf780eef7aacaadcef77d0390d076eb79f948ce039e2a56ba925aa65cd958',141,145,70,{
    23:('record=score;', 'gallery::save(steps,restarts,score,a);record=score;'),
    46:'if(gallery::trace(steps-1))gallery::note(46,steps,score,record,i,a,-gain[i],restarts);',
    47:'if(steps==1)gallery::note(47,steps,score,record,i,a,adj[i].size());',
    55:('return i;', '{if(gallery::trace(steps))gallery::note(55,steps,score,record,i,a,gain[i],ban[i],restarts);return i;}'),
    86:'if(gallery::branch(restarts)&&(z<2||z==9))gallery::note(86,steps,c,record,-1,current,z+1,bestc,restarts);',
    93:'gallery::shown=0;if(gallery::branch(restarts))gallery::note(93,steps,was,record,-1,a,merges,restarts);',
    103:('for(int v:component)a[v]=-a[v];','{for(int v:component)a[v]=-a[v];if(gallery::branch(restarts)&&gallery::shown++<3)gallery::note(103,steps,cost(a),record,i,a,component.size(),diff,merges);}'),
    105:'if(gallery::branch(restarts))gallery::note(105,steps,now,record,-1,a,now-was,delta,merges);',
    108:'gallery::note(108,steps,score,record,-1,a,n,m);',
    110:'gallery::phase=0;',
    121:'if(gallery::branch(restarts))gallery::note(121,steps,score,record,-1,a,restarts);',
    126:('int i=bestmove();','gallery::phase=1;int i=bestmove();'),
    130:('a=candidate;', 'gallery::phase=2;a=candidate;'),
    136:'gallery::mapping(id);',
    145:'gallery::note(145,steps,record,record,-1,best,restarts,merges,accepted);',
    148:('}','return 0;}')
})
