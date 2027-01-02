"""Leave numerical kernels intact. Replace construction of the fixed reduced URDF only."""
from pathlib import Path
import sys
root, out = map(Path, sys.argv[1:])
s = (root/'native/src/balance.cpp').read_text()
for line in ('"robot.hpp"', '<pinocchio/parsers/urdf.hpp>', '<pinocchio/algorithm/model.hpp>', '<pinocchio/algorithm/joint-configuration.hpp>'):
    s=s.replace('#include '+line+'\n','\n')
begin=s.index('  pinocchio::Model full;')
end=s.index('  if (reduced.nq != 36',begin)
s=s[:begin]+'#include "fixed-model.hpp"'+s[begin:end].count('\n')*'\n'+s[end:]
(out/'balance.cpp').write_text(s)

# Record the actual control path and values. The release runs 15 actuator
# calculations in each inner loop, so store whole vectors at the loop exit.
src=(root/'native/src/controller.cpp').read_text().splitlines()
assert len(src)==472 and 'actor_.infer(' in src[418]
pre={232:"",413:"if(i==0) tap(413);",418:"tap(418);"}
post={
 233:"used=0; tap(233);",
 234:"tap(234); snapshot(0,in.q);",
 258:"tap(258); state_log[90]=positions[0][2]; state_log[91]=positions[1][2];",
 259:"tap(259);",
 263:"tap(263);",
 275:"tap(275);",
 345:"tap(344);",
 359:"tap(359); state_log[92]=next.phase;",
 406:"tap(next.steps==0?399:402);",
 420:"snapshot(1,raw);",
 422:"snapshot(2,raw);",
 427:"tap(425); tap(426); snapshot(3,desired);",
 441:"tap(439); snapshot(4,target);",
 450:"tap(445); snapshot(5,target);",
 469:"tap(469); trace_log[0]=used;"
}
prefix="""#include <algorithm>
namespace {
unsigned trace_log[24],used;
float state_log[96];
void tap(unsigned n){ trace_log[++used]=n; }
template<class T> void snapshot(unsigned n,const T& a){
  std::copy_n(a.begin(),15,state_log+15*n);
}
}
extern "C" unsigned* wbc_trace(){return trace_log;}
extern "C" float* wbc_state(){return state_log;}
"""
src[418]=src[418].replace('!actor_.infer(next.histories, raw)','(tap(419), !actor_.infer(next.histories, raw))')
src[421]='    { tap(422); '+src[421].strip()+' }'
src[451]=src[451].replace('actor_.issued','{ tap(452); actor_.issued')+' }'
(out/'controller.cpp').write_text(prefix+'\n'.join(pre.get(i,'')+'\n'+s+'\n'+post.get(i,'') for i,s in enumerate(src,1))+'\n')
