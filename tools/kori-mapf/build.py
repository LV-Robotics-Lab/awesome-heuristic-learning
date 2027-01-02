"""Compile the original solver and add counters at stable source locations."""
import hashlib, os, subprocess, tempfile
from pathlib import Path
here=Path(__file__).resolve().parent
lab=here.parents[1]/"docs/lab/kori-mapf"
digests={
 "pp.cpp":"46b2c1e8ec87f3714214e46ffd669721d55733a0fca9690aefd6f65b11359009",
 "sipp.h":"017b7f7d3e0e79ccb2a2ddc0ca8cfbfd0e196fbb3ccdbf6ecece315482887a2a",
 "grid.h":"767a5837645785d652059da2b3b0c5ddd0b7c940ff50e92f81978ecc4d689f40",
}
def original(name):
    raw=(lab/"src"/(name+".txt" if name=="pp.cpp" else name)).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==digests[name]
    return raw.decode().splitlines(keepends=True)

with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)
    grid=original("grid.h")
    grid[18]=grid[18].replace("std::clock()","0") # timing columns unused
    src=''.join(grid)
    (p/"grid.h").write_text(src[:src.index('    void dfs(')]+(here/"dfs.inc").read_text()+src[src.index('    void index('):])
    s=original("sipp.h")
    s[1]+="""static vector<int> logbook;
static int calls,delays,swaps,prevExp;
"""
    s[28]+="        calls++;\n"
    s[72]+="                    if(nt>t+1)delays++;\n"
    s[74]="                    if(nt==w.b+1&&w.in_from==u){swaps++;continue;}\n"
    (p/"sipp.h").write_text(''.join(s))
    pp=original("pp.cpp")[:139] # replace only the multi-job command-line front end
    pp[16]=pp[16].replace('throw runtime_error("unconnected task")','abort()')
    pp[122]+="""
        logbook.insert(logbook.end(),{-1,attempts,limit-exp,count,n});
        for(int i:z)logbook.insert(logbook.end(),{i,len[i],risk[i]});
"""
    pp[123]+="            calls=delays=swaps=0;prevExp=sipp.expanded;\n"
    pp[124]+="""
            logbook.insert(logbook.end(),{i,sipp.expanded-prevExp,calls,delays,swaps,(int)p.size()});
            logbook.insert(logbook.end(),p.begin(),p.end());
"""
    pp[127]+="            logbook.push_back(-2);\n" # reservation completed
    pp[135]+="    logbook.insert(logbook.end(),{-3,firstDone,firstExp,ok,attempts,exp,plans,cost,mk});\n"
    (p/"pp.cpp").write_text(''.join(pp))
    subprocess.run([os.environ.get('WASI_CXX','wasm32-wasip1-clang++'),'-std=c++17','-O3','-fno-exceptions',
      '-mexec-model=reactor','-Wl,--strip-all,--export=buffer,--export=dispatch,--export=size,-z,stack-size=4194304',
      '-I',str(p),str(here/'driver.cpp'),'-o',str(lab/'planner.wasm')],check=True)
