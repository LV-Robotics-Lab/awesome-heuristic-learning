"""Wrap terminal I/O, preserve strategy branches and add a clock-matched probe."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
from prepare import SITE,HERE,SOURCES

class Edit:
    def __init__(self,name):
        self.name=name
        self.lines=(SITE/(name+'.txt')).read_text().replace('clock()','obs::tick()').splitlines()
    def after(self,n,s):
        self.lines[n-1]+='\n'+s
    def replace(self,a,b,s):
        for i in range(a,b+1):self.lines[i-1]=''
        self.lines[a-1]=s
    def save(self,path):
        (path/self.name).write_text('\n'.join(self.lines)+'\n')

def color(src):
    c=src['color.cpp']
    assert len(c.lines)==142
    c.after(13,'#include "probe.hpp"')
    c.after(30,'    if(obs::capture)obs::current.reset(1,steps,starts,0);')
    c.after(40,'        if(obs::capture)obs::current.add(u,color,sat[u],degree[u],m,t,l);')
    c.after(55,'''    if(obs::capture){
        obs::reduction.reset(10,steps,starts+1,k);obs::reduction.board=x;
        obs::reduction.add(-1,-1,k0,k,restart);
    }''')
    c.after(61,'        if(obs::capture)obs::reduction.add(u,b,k0,k,restart,d[b],t);')
    c.after(81,'''    if(obs::capture){
        obs::current.reset(4,steps,starts,k);obs::current.board=x;
    }''')
    c.after(97,'''        if(obs::capture)obs::current.add(u,to,was,total,dm,it,forbid[u*k+was],cnt[u*k+was],cnt[u*k+to],best,act.size(),t);''')
    c.replace(107,111,'''extern "C" int kernel(int vertices,int edges,int selected,int seed,int recording){
    n=vertices;int m=edges;mode=selected;if(mode!=0&&mode!=1&&mode!=6)return 0;
    int ms=150;
    g.assign(n,{});steps=starts=0;rng.seed(seed);
    int base=0;
    for(int i=0;i<n;i++){
        for(int j=0;j<i;j++)if(obs::graph[base+j/8]&(128>>(j%8))){g[i].push_back(j);g[j].push_back(i);}
        base+=i/8+1;
    }
    obs::clean();obs::begin(recording,ms);''')
    c.after(114,'    if(obs::capture)obs::init=obs::current;')
    c.replace(118,118,'''        while(!expired()){
            V q=dsatur();
            if(colors(q)<colors(best)){best=q;if(obs::capture)obs::improved=obs::current;}
        }''')
    c.after(133,'                if(obs::capture){obs::improved=obs::current;obs::seeding=obs::reduction;}')
    c.replace(139,142,'''    obs::header(init,colors(best),steps,starts,lower,0,best);
    if(obs::capture){
        obs::init.read();obs::shift.read();obs::mirror.read();obs::seeding.read();obs::improved.read();
        if(mode!=0&&obs::current.kind>=4&&obs::current.run!=obs::improved.run)obs::current.read();
    }
    return 1;
}''')
    b=src['board.hpp']
    b.replace(52,52,'''        if(legal(z)){
            best=z;
            if(obs::capture){
                obs::shift.reset(2,steps,starts,k);
                for(int i=0;i<n;i++)obs::shift.add(p[i],z[p[i]],i/s,i%s,s,k);
            }
            break;
        }''')
    b.after(59,'''            if(obs::capture){
                obs::mirror.reset(3,steps,starts,q);
                auto idx=[&](int r,int c){return r<s&&c<s?p[r*s+c]:-1;};
                for(int a=0;a<q/4;a++)for(int r=0;r<q;r++){
                    int c=o.mark[a][r],v=q-1-r,h=q-1-c;
                    obs::mirror.add(idx(r,c),4*a,idx(r,h),idx(v,c),idx(v,h),r,c,q,o.calls,s);
                }
            }''')
    p=src['partial.hpp']
    p.after(10,'    if(obs::capture){obs::current.reset(5,steps,starts,k);obs::current.board=x;}')
    p.after(26,'        if(obs::capture)obs::current.add(u,to,-1,pool.size()+1,dm,it,until,best,t);')

def clique(src):
    c=src['search.cpp']
    assert len(c.lines)==148
    c.after(12,'#define KG_CLIQUE 1\n#include "probe.hpp"')
    c.after(45,'''        if(obs::capture){
            obs::current.reset(6,steps-1,runs,width);
            obs::keep(q.back(),-1,0,n,q.size(),-1);
        }''')
    c.after(59,'''            if(obs::capture){
                int rank=0;while(top[rank]!=q.back())rank++;
                obs::keep(q.back(),-1,0,k,q.size(),rank,score[rank]/1024,score[rank]%1024);
            }''')
    c.after(77,'    if(obs::capture)obs::current.reset(7,steps,runs,pd);')
    c.after(80,'        int ejected=-1;')
    c.after(90,'            if(obs::capture)ejected=old;')
    c.after(92,'        if(obs::capture)obs::keep(u,ejected,s,t,q.size(),easy,stale,ejected<0?0:ban[ejected]);')
    c.replace(98,101,'''extern "C" int kernel(int vertices,int edges,int selected,int seed,int recording){
    n=vertices;m=edges;mode=selected;
    if(mode!=0&&mode!=1&&mode!=4&&mode!=3)return 0;
    b=(n+63)/64;int ms=180;gen.seed(seed);
    best.clear();ranked.clear();q.clear();
    steps=runs=spectral_best=spectral_us=0;
    for(int i=0;i<n;i++){fill(edge[i],edge[i]+b,0);pen[i]=ban[i]=d[i]=0;}
    obs::clean();obs::begin(recording,ms);
    int cursor=0;''')
    c.replace(106,107,'            int z=obs::graph[cursor++];')
    c.replace(144,148,'''    V inv(n);for(int i=0;i<n;i++)inv[p[i]]=i;
    V result;for(int i:best)result.push_back(inv[i]);
    obs::header(0,best.size(),steps,runs,0,spectral_best,result);
    if(obs::capture){
        for(auto clip:{&obs::greedy,&obs::spectral,&obs::local}){
            for(int i=0;i<int(clip->rows.size());i+=12){
                clip->rows[i]=inv[clip->rows[i]];
                if(clip->rows[i+1]>=0)clip->rows[i+1]=inv[clip->rows[i+1]];
                if(clip->kind==8)clip->rows[i+7]=inv[clip->rows[i+7]];
            }
            clip->read();
        }
    }
    return 1;
}''')
    b=src['band.hpp']
    b.lines[1]=b.lines[1].replace("void dsyevd_", "int dsyevd_")
    b.after(41,'                int pass=-1;')
    b.after(43,'                    if(obs::capture){pass++;obs::current.reset(8,steps,runs,k);}')
    b.after(46,'                        if(ok&&obs::capture)obs::keep(u,-1,pass,lim,q.size(),width,b,h,r,j,guess,c);')

def build(work,sdk):
    folder=work/'instrumented'
    folder.mkdir(exist_ok=True)
    sources={n:Edit(n) for n in SOURCES}
    color(sources);clique(sources)
    for item in sources.values():item.save(folder)
    shutil.copyfile(HERE/'probe.hpp',folder/'probe.hpp')
    env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1')
    for task,name in [('color','color.cpp'),('clique','search.cpp')]:
        libs=[str(work/'netlib.a')] if task=='clique' else []
        subprocess.run([str(sdk/'em++'),str(folder/name),*libs,'-O3','-std=c++17','-ffp-contract=off','-fno-exceptions','--no-entry',
            '-sFILESYSTEM=0','-sENVIRONMENT=web,worker,node','-sMODULARIZE=1','-sEXPORT_ES6=1',
            '-sINITIAL_MEMORY=32MB','-sSTACK_SIZE=1MB','-sALLOW_MEMORY_GROWTH=1',
            '-sEXPORTED_FUNCTIONS=_graphInput,_runGraph,_graphData',
            '-sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP32','-o',str(SITE/(task+'.mjs'))],
            env=env,check=True)
        (SITE/(task+'.wasm')).chmod(0o644)
    shutil.copyfile(sdk/'LICENSE',SITE/'Emscripten-LICENSE.txt')

if __name__=='__main__':build(*(Path(p).resolve() for p in sys.argv[1:]))
