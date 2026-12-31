import {runtime} from '../jepa2265/source.js';
import {entered,invoke} from '../calls.js';
import {verified} from '../upstream.js';
import {codeHash,commit} from './settings.js';
import {get} from './model.js';

const root='https://github.com/trotsky1997/embodied-hl-15/blob/'+commit+'/';

// The actor sees only a task name and a callable that renders a fresh image.
// sys.setprofile observes actual frame entries and returns without rewriting
// the generators or estimating the path from the latest command.
const bridge=String.raw`
import ast, hashlib, importlib, json, linecache, sys
import numpy as np
from pathlib import Path
from js import mwCamera, mwCall
_root='/mw_actor/'
_filenames=set()
def _stack(frame):
    path=[]
    while frame is not None:
        c=frame.f_code
        if c.co_filename in _filenames:
            path.append(c.co_filename.split('/')[-1][:-3]+'.'+c.co_name)
        frame=frame.f_back
    return ' › '.join(reversed(path))
def _image(cam=0):
    pixels=mwCamera(int(cam),_stack(sys._getframe(1)))
    return np.frombuffer(pixels.to_py(),dtype=np.uint8).reshape(384,384,3).copy()
def _start(task, names):
    global _policy, _gen, _filenames, visually, components
    files=json.loads(names)
    for name in tuple(_filenames):
        sys.modules.pop(Path(name).stem,None)
    _filenames={_root+name for name in files if name.endswith('.py')}
    if _root not in sys.path:
        sys.path.insert(0,_root)
    sys.dont_write_bytecode=True
    importlib.invalidate_caches()
    linecache.clearcache()
    from dispatch import make_policy
    from policy import components
    _policy=make_policy(task)
    _gen=_policy.actions(_image)
    # Compile only the read-only visual diagnostic from the verified
    # terminal evaluator. Do not import the command-line job runner.
    name='/terminal_eval.py'
    tree=ast.parse(Path(name).read_text(),filename=name)
    node=next(n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef) and n.name=='visually')
    exec(compile(ast.Module([node],type_ignores=[]),name,'exec'),globals())
def _profile(frame,event,value):
    if event not in ('call','return'):
        return
    c=frame.f_code
    if c.co_filename not in _filenames or c.co_name.startswith('<'):
        return
    if event=='call':
        if c.co_name!='last_error':
            mwCall(_stack(frame))
        return
    # A generator yield is a return event. Take the innermost active yield
    # which supplied this action, before the outer dispatch validation.
    if 'yield' not in _info and c.co_flags & 32 and value is not None:
        loc=frame.f_lineno
        _info['yield']=[Path(c.co_filename).name,loc,linecache.getline(c.co_filename,loc).strip()]
    if c.co_name=='locate' and value is not None:
        _info['locate']=[np.asarray(v).tolist() for v in value]
    elif c.co_name in ('stereo_goal','tip','cap'):
        _info[c.co_name]=None if value is None else np.asarray(value).tolist()
    elif c.co_name=='path' and value is not None:
        _info['path']=len(value[0])
def _advance():
    global _info
    _info={}
    sys.setprofile(_profile)
    try:
        a=next(_gen)
    finally:
        sys.setprofile(None)
    _info['command']=a.tolist()
    _info['error']=_policy.last_error
    return json.dumps(_info,separators=(',',':'))
def _separation(pixels):
    frame=np.frombuffer(pixels.to_py(),dtype=np.uint8).reshape(384,384,3)
    sys.setprofile(_profile)
    try:
        return json.dumps(visually(frame))
    finally:
        sys.setprofile(None)
`;

export async function python(signal){
  const [runtimePy,bytes]=await Promise.all([runtime(['numpy']),get('programs.json',signal).then(b=>verified(b,codeHash))]);
  signal?.throwIfAborted();
  const bundle=JSON.parse(new TextDecoder().decode(bytes));
  if(bundle.project!==commit)throw Error('Unexpected controller revision');
  runtimePy.FS.mkdirTree('/mw_actor');
  runtimePy.FS.writeFile('/terminal_eval.py',bundle.evaluator);
  let capture;
  globalThis.mwCall=entered;
  globalThis.mwCamera=(index,path)=>invoke(path+' › image',()=>capture(index));
  runtimePy.runPython(bridge);
  const [start,advance,diagnostic]=['_start','_advance','_separation'].map(n=>runtimePy.globals.get(n));
  return function init(task,kind,read){
    const files=bundle[kind==='timed'?'timed':'quality'];
    const text=name=>bundle.source[files[name]];
    const overrides=JSON.parse(text('enabled_overrides.json'));
    const main=(overrides[task]||'policy')+'.py';
    for(const [name,path] of Object.entries(files)){
      runtimePy.FS.writeFile('/mw_actor/'+name,bundle.source[path]);
    }
    const order=new Set([main,'dispatch.py','policy.py']);
    if(task==='StickPull'){order.add('override_stickpull.py');order.add('tip_geometry.py')}
    const blocks=Array.from(order,name=>({name,src:text(name),url:root+files[name]}));
    if(kind!=='quality')blocks.push({name:'terminal_eval.py',src:bundle.evaluator,url:root+'basketball_terminal_suite/terminal_eval.py'});
    // Show the exact dispatch choice next to the active module and helpers.
    const manifest='enabled_overrides.json';
    blocks.push({name:manifest,src:text(manifest),url:root+files[manifest]});
    const actor={
      blocks,source:blocks[0].url,
      raw:blocks.map(({name,src})=>'# '+name+'\n'+src).join('\n'),
      reset(){
        capture=read;
        start(task,JSON.stringify(Object.keys(files)));
      },
      next(){return JSON.parse(advance())},
      visual(rgb){return JSON.parse(diagnostic(rgb))}
    };
    actor.reset();
    return actor;
  };
}
