"""Replace terminal I/O and timing. Search calls, score functions and random inputs stay untouched."""
from pathlib import Path
import subprocess
import shutil
import os
import sys
from prepare import SITE,HERE

def build(work,sdk):
    src=(SITE/'solve.cpp.txt').read_text().splitlines()
    assert len(src)==108 and 'search(next,hole' in src[70]
    def replace(a,b,payload):
        for i in range(a,b+1):src[i-1]=''
        src[a-1]=payload
    def after(n,payload):
        src[n-1]+='\n'+payload
    replace(4,4,'')
    replace(6,7,'')
    replace(9,9,'')
    after(50,(HERE/'probe.hpp').read_text())
    after(51,'''    lastDepth=depth;
    auto &visit=trail[depth];
    visit.h=h; visit.hole=hole; visit.prev=prev; visit.before=int(expanded); visit.count=0; visit.seen=0; visit.gate=52;''')
    after(52,'    visit.gate=53;')
    after(53,'    visit.gate=54;')
    after(54,'    visit.gate=55;')
    after(57,'        visit.seen|=1<<next;')
    after(59,'''        auto &edge=visit.children[visit.count++];
        edge.next=next; edge.tile=t; edge.before=int(expanded);''')
    after(67,'        edge.line=line; edge.conflict=h2;')
    after(70,'        edge.h2=h2;')
    after(71,'        edge.ok=ok; edge.after=int(expanded);')
    replace(79,86,'''extern "C" int puzzleRun(int selected) {
    if(selected!=1&&selected!=2&&selected!=4)return 0;
    version=selected;cap=4000000;
    if(initialized<0)init();
    banks=clamp(version-1,0,P);
    if(initialized<banks) {
        initialize();
        initialized=banks;
    }
    rounds.clear();roundCount=0;readInput();''')
    replace(91,98,'')
    replace(101,101,'')
    replace(103,103,'''            const auto begin=expanded;
            const bool ok=search(loc[0],-1,0,h);
            keepRound(begin);
            if(ok||expanded>=cap) break;''')
    replace(105,108,'''        output={best,int(expanded),limitDepth,roundCount};
        for(int i=0;i<best;i++)output.push_back(path[i]);
        output.insert(output.end(),rounds.begin(),rounds.end());
        return int(output.size());
}''')
    cpp=work/'instrumented.cpp'
    cpp.write_text('\n'.join(src)+'\n')
    shutil.copyfile(SITE/'patterns.h.txt',work/'patterns.h')
    subprocess.run([str(sdk/'em++'),str(cpp),'-O3','-std=c++17','-fno-exceptions','--no-entry',
        '-sFILESYSTEM=0','-sENVIRONMENT=web,worker,node','-sMODULARIZE=1','-sEXPORT_ES6=1',
        '-sINITIAL_MEMORY=32MB','-sSTACK_SIZE=1MB','-sALLOW_MEMORY_GROWTH=1',
        '-sEXPORTED_FUNCTIONS=_puzzleInput,_puzzleRun,_puzzleRead,_puzzleData',
        '-sEXPORTED_RUNTIME_METHODS=HEAP32','-o',str(SITE/'engine.mjs')],
        env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1'),check=True)
    shutil.copyfile(sdk/'LICENSE',SITE/'Emscripten-LICENSE.txt')

if __name__=='__main__':build(*(Path(p).resolve() for p in sys.argv[1:]))
