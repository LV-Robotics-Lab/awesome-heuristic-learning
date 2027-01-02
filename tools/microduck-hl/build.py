"""Instrument C function scopes and suspend rollout at its original tick boundary."""
import os, re, hashlib, subprocess, json
from pathlib import Path
from tempfile import TemporaryDirectory
import mujoco

T=Path(__file__).resolve().parent
D=T.parents[1]/'docs/lab/microduck-hl'
controller=Path('policies/night01_main/controller.c').read_text()
engine=Path('experiment01/engine.c').read_text()
def edit(s,a,b):
    assert s.count(a)==1, a
    return s.replace(a,b)
# Control flow and all numerical expressions stay in the C source.
controller='\n'.join(line+('TRACE(%d);'%n if re.match(r'^(static|API) (int|double|void) \w+\(.*\)\{$',line) else '')
                 for n,line in enumerate(controller.splitlines(),1))
controller=edit(controller,'int j=nearest(table,n,scale,x);','int j=nearest(table,n,scale,x);region(walk,j,n);')
engine=edit(engine,'#define API __declspec(dllexport)','static int frame,count_step;')
engine=edit(engine,'  double goal[14],queue','  static double goal[14],queue')
engine=edit(engine,'  int t,i,j,k,idx=0,lag=(int)c->lag,stop=-1;', '''  int t,i,j,k,lag=(int)c->lag;
  static int idx,stop;
  if(frame==0){
    idx=0;stop=-1;memset(prior,0,sizeof prior);memset(old,0,sizeof old);memset(obs,0,sizeof obs);''')
engine=edit(engine,'  for(t=0;t<length;t++){','  }\n  for(t=frame;t<length;t++){')
engine=edit(engine,'  }\n  return length;', '    frame=t+1; return frame==length?length:0;\n  }\n  return length;')
with TemporaryDirectory() as tmp:
    path=Path(tmp)
    (path/'control.inc').write_text(controller)
    (path/'walk.inc').write_text(engine)
    exe=Path(os.environ['WASI'])/'bin/clang'
    wasm=path/'policy.wasm'
    subprocess.run([exe,'-O2','-ffp-contract=off','-nostartfiles','-Wl,--strip-all','-Wl,--no-entry','-Wl,--export-memory','-Wl,-z,stack-size=524288','-I',path,'-I',Path(mujoco.__file__).parent/'include',T/'adapter.c','-o',wasm],check=True)
    raw=wasm.read_bytes()
    (D/'policy.wasm').write_bytes(raw)
    (D/'policy.js').write_text("export const sha='"+hashlib.sha256(raw).hexdigest()+"';\n")
