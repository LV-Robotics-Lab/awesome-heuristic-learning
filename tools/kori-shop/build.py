"""Compile the pinned release, wrapping stdin/stdout and tapping state."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
from extract import SITE,HERE

def build(work,sdk):
    src=(SITE/'shop.cpp.txt').read_text().splitlines()
    assert len(src)==197 and 'test.flip(a,b)' in src[169]
    def after(line,payload):
        src[line-1]+='\n'+payload
    def replace(a,b,payload=''):
        for i in range(a,b+1):src[i-1]=''
        src[a-1]=payload
    replace(4,5)
    after(16,(HERE/'probe.hpp').read_text())
    after(26,' int id=0;')
    after(43,'     if(inspecting)visits.push_back(1000*43+x);')
    after(44,'     if(inspecting&&!degree[x])visits.push_back(1000*44+x);')
    after(48,'     if(inspecting)visits.push_back(1000*48+x);')
    after(49,'     if(inspecting)visits.push_back(1000*49+x);')
    after(50,'     if(inspecting){info[3*x]=value;visits.push_back(1000*50+x);}')
    after(51,'   if(inspecting){info[3*x+1]=b<0?-1:degree[b];if(b>=0)visits.push_back(1000*51+x);}')
    after(52,'   if(inspecting){info[3*x+2]=x%M==M-1?-1:degree[x+1];if(x%M!=M-1)visits.push_back(1000*52+x);}')
    after(54,'''   if(!inspecting){
      id=used;
      records[id].cost=value;
      records[id].next.assign(next.begin(),next.end());
   }''')
    after(62,'''   auto &rec=records[used+1];
   rec.trial=trial; rec.rule=r; rec.dispatch.reserve(4*N);''')
    after(88,'''   rec.dispatch.insert(rec.dispatch.end(),{x,best,finish,rank[pick]});''')
    after(115,'   critical=path;')
    replace(119,122,'''extern "C" int shopRun(int selected,int sd){
 mode=selected;seed=sd;budget=16384;used=split=front=0;rng.seed(seed);
 J=input[0];M=input[1];N=J*M;
 if(J<1||M<1||J>50||M>20||N>1000)return 0;
 records.clear();records.resize(budget+1);changes.clear();
 inspecting=false;''')
    replace(124,124,' for(int i=0;i<N;++i){ma[i]=input[2+i*2];p[i]=input[3+i*2];}')
    replace(136,136)
    replace(145,145,'''     changes.insert(changes.end(),{used,best.value,steps,restarts,side,worse});
     records[best.id].best=1;''')
    after(151,'''   if(!kick){
     auto &rec=records[s.id];rec.step=steps;rec.restart=restarts;
     rec.chosen=1;rec.before=best.value;
   }''')
    replace(156,156,'''     for(int i=0;i<front && used<budget;i++){
       s.build(restarts++);
       auto &rec=records[s.id];rec.step=steps;rec.restart=restarts;
       rec.before=best.value;rec.frontload=1;
       save(s);
     }''')
    after(157,'     records[s.id].chosen=1;')
    after(164,'     int wasKick=kick;')
    after(171,'''       auto &rec=records[test.id];
       rec.parent=s.id;rec.a=a;rec.b=b;rec.step=steps;rec.restart=restarts;
       rec.until=tabu[a*N+b];rec.allowed=accept;rec.path=critical;
       rec.kick=wasKick;rec.before=best.value;''')
    after(189,'     records[chosen.id].chosen=1;')
    replace(193,196,''' output={used,initial,best.value,restarts,stuck,side,worse,better,split,best.id};
 for(int x=0;x<N;++x)output.push_back(best.end[x]-p[x]);
 output.insert(output.end(),changes.begin(),changes.end());
 return int(output.size());''')
    after(197,'''// Re-evaluate the selected recorded machine order with the original exact evaluator.
// This isolated pass leaves the search count, incumbents and random stream intact.
extern "C" int shopStage(int idx){
 if(idx<1||idx>used)return 0;
 const auto &rec=records[idx];
 int saved=used;
 State v;
 for(int x=0;x<N;x++)v.link(x,rec.next[x]);
 info.resize(3*N);visits.clear();
 inspecting=true;v.eval();inspecting=false;used=saved;
 if(v.value!=rec.cost)return 0;
 output={idx,rec.cost,rec.parent,rec.a,rec.b,rec.step,rec.restart,rec.until,rec.trial,rec.rule,
   rec.allowed,rec.chosen,rec.best,rec.frontload,rec.kick,rec.before,
   int(rec.path.size()),int(rec.dispatch.size())};
 for(const V *a:{&v.end,&v.prev,&v.next,&queue1,&info})output.insert(output.end(),a->begin(),a->end());
 output.insert(output.end(),rec.path.begin(),rec.path.end());
 output.insert(output.end(),rec.dispatch.begin(),rec.dispatch.end());
 output.insert(output.end(),visits.begin(),visits.end());
 return int(output.size());
}''')
    cpp=work/'probed.cpp'
    cpp.write_text('\n'.join(src)+'\n')
    subprocess.run([str(sdk/'em++'),str(cpp),'-std=c++17','-O3','-fno-exceptions','-UNDEBUG','--no-entry',
        '-sFILESYSTEM=0','-sENVIRONMENT=web,worker,node','-sMODULARIZE=1','-sEXPORT_ES6=1',
        '-sSTACK_SIZE=1MB','-sINITIAL_MEMORY=16MB','-sALLOW_MEMORY_GROWTH=1',
        '-sEXPORTED_FUNCTIONS=_shopInput,_shopRun,_shopStage,_shopData',
        '-sEXPORTED_RUNTIME_METHODS=HEAP32','-o',str(SITE/'engine.mjs')],
        env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1'),check=True)
    shutil.copyfile(sdk/'LICENSE',SITE/'Emscripten-LICENSE.txt')

if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]))
