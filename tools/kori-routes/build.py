"""Insert observation points into a temporary copy and build each WASI reactor."""
import hashlib
import os
import subprocess
import sys
from pathlib import Path

root=Path(__file__).resolve().parent
work=Path(sys.argv[1]).resolve()
work.mkdir(parents=True,exist_ok=True)
lab=root.parents[1]/'docs/lab/kori-routes'
compiler=Path(os.environ['WASI_SDK_PATH'])/'bin/clang++'
pins={
    'tsp':'ab5211609070eca5cb9ec56eb49753338532cec166ec4556034dd7c38b525068',
    'cvrp':'57a40f1d0efaa45696e0b27a7811a3ea49ba98bef2e21d0a56abd774ebeccb5a'
}

def save(line,items):
    return f'if(gallery::selected)gallery::save({line},used,{items});'

def patches(task):
    if task=='tsp':
        return {
            21: ('return s;',save(21,'t,s')+' return s;'),
            24: save(24,'t,a,randomize'),
            29: ('seen[x]=true;break;','seen[x]=true;'+save(29,'t,x,int(t.size())')+'break;'),
            32: ('return t;',save(32,'t,int(t.size())')+'return t;'),
            48: save(48,'t,a,b,c,e'),
            65: save(65,'t,x,a,b,saved'),
            76: save(76,'t,a,b,c'),
            81: save(81,'s,a,b,c'),
            95: 'if(i+1==n)gallery::save(95,used,Tour{},n,mode,int(budget));',
            101: 'gallery::attempt(it+1,reset,mn);'+save(101,'cur,reset'),
            103: save(103,'t,reset,int(t.size())'),
            104: save(104,'t,mode>=2||mode==-1'),
            105: save(105,'t,z,it'),
            106: ('best=t;mn=z;','best=t;mn=z;gallery::best=z;gallery::save(106,used,t,z,it);'),
            107: ('cur=t;zcur=z;','cur=t;zcur=z;'+save(107,'cur,zcur')),
            108: ('cur=best;zcur=mn;','cur=best;zcur=mn;'+save(108,'cur,zcur')),
            111: 'gallery::iteration=it;gallery::save(111,used,best,mn,it);',
            112: ('for(int v:best)cout<<v<<" ";cout<<"\\n";',
                  'int order=0;for(int v:best){cout<<v<<" ";gallery::save(112,used,Tour{},v,0,++order,0);}cout<<"\\n";'
                  'gallery::save(112,used,Tour{},best.front(),0,order,1);return 0;')
        }
    return {
        48: save(48,'p,b,ri,at,mn'),
        54: save(54,'p,n,k,Q'),
        62: save(62,'p,lambda,noise,int(edges.size())'),
        72: save(72,'p,a,b,-neg,m-1'),
        79: save(79,'p,k,int(pool.size())'),
        81: save(81,'p,int(pool.size())'),
        92: ('if(kind==1)reverse(a.begin()+u,a.begin()+v+1);','if(kind==1){reverse(a.begin()+u,a.begin()+v+1);'+save(92,'p,i,j,u,v')+'}'),
        95: save(95,'p,i,j,u,v'),
        97: ('if(kind==3)swap(a[u],b[v]);','if(kind==3){swap(a[u],b[v]);'+save(97,'p,i,j,u,v')+'}'),
        101: save(101,'p,i,j,u,v'),
        146: ('if(!best.kind)return;','if(!best.kind){'+save(146,'p,pen,cache')+'return;}'),
        151: save(151,'p,best.kind,best.gain,best.i,best.j'),
        156: save(156,'p,pivot,count'),
        163: save(163,'p,pivot,count'),
        165: save(165,'p,pivot,count'),
        204: 'gallery::save(204,used,Plan{},n,k,Q,int(budget));',
        211: 'gallery::attempt(it+1,reset,mn);'+save(211,'current,reset'),
        212: save(212,'p,reset,k'),
        214: save(214,'p,mode'),
        216: save(216,'p,mode'),
        217: save(217,'p,z'),
        222: ('mn=z;best=p;','mn=z;best=p;gallery::best=z;gallery::save(222,used,p,z,it,legal);'),
        224: ('cur=z;current=p;','cur=z;current=p;'+save(224,'current,cur')),
        225: ('current=best;cur=mn;','current=best;cur=mn;'+save(225,'current,cur')),
        229: 'gallery::iteration=it;gallery::save(229,used,best,mn,it,legal,first);',
        230: ('for(auto& r:best){for(int a:r)cout<<a<<" ";cout<<"\\n";}',
              'int truck=0;for(auto& r:best){int order=0;for(int a:r){cout<<a<<" ";'
              'gallery::save(230,used,Plan{},a,truck,++order,0);}cout<<"\\n";'
              'gallery::save(230,used,Plan{},0,truck,order,1);++truck;}return 0;')
    }

for task,pin in pins.items():
    source=(lab/(task+'.cpp.txt')).read_bytes()
    assert hashlib.sha256(source).hexdigest()==pin
    lines=source.decode().splitlines()
    for number, patch in patches(task).items():
        row=lines[number-1]
        if isinstance(patch,tuple):
            a,b=patch
            assert row.count(a)==1,(number,row)
            lines[number-1]=row.replace(a,b)
        else:
            lines[number-1]=row+patch
    (work/'kernel.cpp').write_text('\n'.join(lines)+'\n')
    out=lab/(task+'.wasm')
    subprocess.run([str(compiler),'-std=c++17','-O3','-ffp-contract=off','-fwasm-exceptions',
                    '-mllvm','-wasm-use-legacy-eh=false','-mexec-model=reactor','-Wl,--strip-all',
                    '-Wl,--export=address','-Wl,--export=dispatch','-I'+str(work),
                    str(root/'bridge.cpp'),'-D_WASI_EMULATED_PROCESS_CLOCKS','-lwasi-emulated-process-clocks','-lunwind','-o',str(out)],check=True)
    out.chmod(0o644)
    print(out.name,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
