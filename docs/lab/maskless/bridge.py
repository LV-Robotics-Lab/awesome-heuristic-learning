"""Observation points for the two pinned Maskless generators in Pyodide."""
import ast
from collections import Counter
import hashlib
import io
import json
from pathlib import Path
import sys
from types import CodeType
import zlib

import numpy as np
import PIL
from PIL import Image
import scipy

functions = {}
names = {}
probes_by_id = {}
paths = Counter()
outputs = {}
run = None
table = None
raw = None
clip = None
variant = None
known = {'uniform_filter', 'bincount', 'einsum', 'pad', 'resize', 'fromarray',
         'convert', 'argmax', 'exp', 'clip', 'sqrt', 'sum', 'moveaxis', 'maximum',
         'minimum', 'min', 'open', 'frombuffer', 'decompress', 'asarray', 'astype', 'array', 'absolute'}


def trail(frame):
    path = []
    while frame:
        if id(frame.f_code) in names:
            path.append(names[id(frame.f_code)])
        frame = frame.f_back
    return tuple(reversed(path))


def entered(code, offset):
    paths[trail(sys._getframe(1))] += 1


def calling(code, offset, fn, arg):
    tag = getattr(fn, '__name__', None)
    if tag in known:
        paths[trail(sys._getframe(1))+(tag,)] += 1


def mark(name, node):
    end = node.end_col_offset if node.lineno==node.end_lineno else 2**16
    key = (name, node.lineno, node.col_offset, end)
    return ast.copy_location(ast.Expr(ast.Yield(ast.Constant(key))), node)


class Watch(ast.NodeTransformer):
    """Resume with None after a completed assignment. Keep all right sides intact."""
    def __init__(self, ref):
        self.which = {
            (14, 't'): 'seed', (16, 'x'): 'resize', (18, 'k'): 'color',
            (19, 'j'): 'texture', (20, 'Y'): 'grid', (22, 'M'): 'target',
            (30, 'Z'): 'votes', (31, 'G'): 'support', (32, 'L'): 'consistency',
            (33, 'm'): 'prior', (34, 'u'): 'evidence', (35, 'u'): 'balance',
            (36, 'm'): 'smooth', (37, 'E'): 'update', (39, 'E'): 'anchor',
            (40, 'O'): 'previous'}
        if ref:
            self.which = {(n+(1 if n>=16 else 0)+(1 if n>=33 else 0)+
                           (1 if n>=37 else 0)+(3 if n>=39 else 0), key): tag
                          for (n, key), tag in self.which.items()}
            self.which.update({(34, 'K'): 'pool', (39, 'm'): 'align', (41, 'Q'): 'lift'})
        self.row = 29 if ref else 28
        self.affinity = 30 if ref else 29
        self.seen = []

    def visit_Assign(self, node):
        dest = node.targets[-1]
        if not isinstance(dest, ast.Name):
            return node
        name = self.which.get((node.lineno, dest.id))
        if node.lineno == self.affinity and dest.id == 'B':
            if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name) and node.value.func.id == 'n':
                name = 'softmax' if 'softmax' not in self.seen else 'affinity'
        if name:
            self.seen.append(name)
            return [node, mark(name, node)]
        return node

    def visit_For(self, node):
        node = self.generic_visit(node)
        if node.lineno==15:
            node.body.insert(0,mark('input',node))
        return node

    def visit_AugAssign(self, node):
        if node.lineno!=self.row:
            return node
        # One pause per completed row, each with eleven real offset trials.
        cond = ast.Compare(ast.Name('e',ast.Load()),[ast.Eq()],[ast.Constant(16)])
        return [node,ast.copy_location(ast.If(cond,[mark('search',node)],[]),node)]


def setup():
    global table
    table=json.loads(Path('/mask/inputs.json').read_text())
    for key in ('kernel','refine'):
        path='/mask/'+key+'.py'
        namespace={'__name__':'maskless_'+key}
        tree=ast.parse(Path(path).read_text(),filename=path)
        lambdas={x.lineno:x.targets[-1].id for x in ast.walk(tree)
                 if isinstance(x,ast.Assign) and isinstance(x.value,ast.Lambda)}
        result,=[n for n in ast.walk(tree) if isinstance(n,ast.Yield)]
        outputs[key]=('output',result.lineno,result.col_offset,result.end_col_offset)
        probes=Watch(key=='refine')
        tree=ast.fix_missing_locations(probes.visit(tree))
        assert set(probes.which.values())|{'softmax','affinity'}==set(probes.seen)
        exec(compile(tree,path,'exec'),namespace)
        functions[key]=namespace['track']
        code=functions[key].__code__
        names[id(code)]='track'
        probes_by_id[id(code)]=code
        for sub in code.co_consts:
            if isinstance(sub,CodeType) and sub.co_name=='<lambda>':
                names[id(sub)]=lambdas[sub.co_firstlineno]
                probes_by_id[id(sub)]=sub
    for fn in (frames,photo):
        code=fn.__code__
        probes_by_id[id(code)]=code
        names[id(code)]=fn.__name__
    monitor=sys.monitoring
    tool=next(i for i in range(5,-1,-1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool,'Maskless')
    flags=monitor.events
    monitor.register_callback(tool,flags.PY_START,entered)
    monitor.register_callback(tool,flags.CALL,calling)
    for code in probes_by_id.values():
        monitor.set_local_events(tool,code,flags.PY_START|flags.CALL)
    return json.dumps({'python':sys.version.split()[0],'numpy':np.__version__,
                       'scipy':scipy.__version__,'pillow':PIL.__version__})


def checked(array,digest):
    if hashlib.sha256(array).hexdigest()!=digest:
        raise ValueError('Camera decode differs from the captured bytes')
    return array


staged=None


def stage(index,rgb):
    global staged
    staged=index,rgb.to_py().tobytes()


def photo(index):
    p,n,digest=clip['frames'][index]
    data=raw[p:p+n]
    if clip['encoding']=='jpeg':
        if staged is None or staged[0]!=index:
            raise ValueError('Frame out of order')
        rgb=np.frombuffer(staged[1],np.uint8).reshape(clip['height'],clip['width'],3)
    else:
        rgb=np.frombuffer(zlib.decompress(data),np.uint8).reshape(clip['height'],clip['width'],3)
    return checked(rgb,digest)


def frames():
    for i in range(len(clip['frames'])):
        # The original CLI hands the generator contiguous uint8 BGR.
        yield photo(i)[:,:,::-1].copy()


def begin(key,method,payload,replacement):
    global clip,variant,raw,run
    if run is not None:
        run.close()
    variant=method
    clip=table[key]
    raw=payload.to_py().tobytes()
    if replacement is not None:
        initial=np.frombuffer(replacement.to_py(),np.uint8).reshape(clip['height'],clip['width']).copy()
    else:
        data=raw[:clip['seedSize']]
        if clip['encoding']=='jpeg':
            with Image.open(io.BytesIO(data)) as image:
                initial=np.asarray(image)
        else:
            initial=np.frombuffer(zlib.decompress(data),np.uint8).reshape(clip['height'],clip['width'])
        checked(initial,clip['seedHash'])
    if initial.dtype!=np.uint8 or not np.array_equal(np.unique(initial),np.arange(clip['objects']+1)):
        raise ValueError('Invalid first-frame labels')
    image=photo(0).tobytes()
    paths.clear()
    run=functions[method](frames(),initial)
    return image,initial.tobytes()


def layer(a):
    """Quantize only the visualization copy. Predictions keep their full precision."""
    return np.rint(np.clip(a,0,1)*255).astype(np.uint8).tobytes()


def area(field):
    return np.round(field[1:].sum((1,2)).astype(np.float64),2).tolist()


def observe(kind,line,start,end,state,pred,validate):
    index=int(state.get('i',0))
    meta={'kind':kind,'frame':index,'source':line,'span':[start,end],
          'owner':'track','calls':[(path,n) for path,n in paths.items()]}
    paths.clear()
    visual=rgb=mask=full=b''
    typ='none'
    if kind=='seed':
        meta['mass']=area(state['m'])
    elif kind=='input':
        meta['dimensions']=list(state['x'].shape)
        if index:
            rgb=state['x'][:,:,::-1].tobytes()
    elif kind=='resize':
        meta['dimensions']=list(state['x'].shape)
        visual=state['x'][1::3,1::3,::-1].tobytes()
        typ='rgb'
    elif kind in ('color','texture'):
        keys=state['k' if kind=='color' else 'j']
        meta['active']=int(np.count_nonzero(np.bincount(keys.ravel())))
        visual=keys[1::3,1::3].astype('<u2').tobytes()
        typ='color' if kind=='color' else 'texture'
    elif kind=='grid':
        y=state['Y']
        meta['mean']=float(y.mean())
        visual=np.rint(y).astype(np.uint8).tobytes()
        typ='gray'
    elif kind=='anchor':
        meta['bins']=[int(state[n].shape[1]) for n in ('A','T')]
        hist=np.stack([state[n][1:] for n in ('A','T')],axis=1)
        visual=layer(np.sqrt(hist/hist.max(axis=2,keepdims=True)))
        typ='histogram'
    elif kind=='target':
        meta['mass']=state['S'][1:,0,0].tolist()
        visual=layer(state['M'][1:])
        typ='map'
    elif kind=='search':
        costs=state['B']
        meta['dy']=int(state['d']-8)
        meta['count']=len(costs)
        minimum=np.minimum.reduce(costs[-11:])
        meta['mean']=float(minimum.mean())
        visual=layer(1/(1+.12*minimum))
        typ='match'
    elif kind in ('softmax','affinity'):
        peak=state['B'].max(axis=0)
        meta['mean']=float(peak.mean())
        visual=layer(peak)
        typ='confidence'
    elif kind=='votes':
        meta['dimensions']=list(state['Z'].shape)
        visual=layer(state['Z'][1:].sum(axis=1))
        typ='map'
    elif kind in ('support','pool'):
        matrix=state['G' if kind=='support' else 'K'][1:]
        offsets=state['D']
        meta['shift']=[[int(offsets[k%11]-8),int(offsets[k//11]-8)]
                       for k in matrix.argmax(1)]
        if kind=='pool':
            matrix=matrix/(matrix.max(1,keepdims=True)+1e-10)
        visual=layer(matrix)
        typ='matrix'
    elif kind in ('consistency','prior','evidence','balance','smooth','align','update'):
        name={'consistency':'L','evidence':'u','balance':'u','update':'r'}.get(kind,'m')
        value=state[name]
        meta['mass']=area(value)
        if kind=='evidence':
            value=value/(value.max(axis=(1,2),keepdims=True)+1e-10)
        final=kind==('align' if variant=='refine' else 'smooth')
        visual=layer(value[1:] if final else value[1:,1::3,1::3])
        typ='posterior' if final else 'map'
    elif kind=='lift':
        meta['mass']=area(state['Q'])
        visual=layer(state['Q'][1:,::2,::2])
        meta['viewSize']=[clip['width']//2,clip['height']//2]
        typ='lift'
    elif kind=='output':
        mask=pred.tobytes()
        if validate:
            full=state['m'].astype('<f4',copy=False).tobytes()
        meta['regions']=[]
        for label in range(1,state['m'].shape[0]):
            yy,xx=np.nonzero(pred==label)
            meta['regions'].append([len(xx),float(xx.mean()) if xx.size else None,
                                   float(yy.mean()) if yy.size else None])
    elif kind=='previous':
        meta['last']=index==len(clip['frames'])-1
        meta['dimensions']=list(state['O'].shape)
        meta['viewSize']=list(state['O'].shape[::-1])
        visual=np.rint(state['O']).astype(np.uint8).tobytes()
        typ='gray'
    else:
        raise ValueError(kind)
    meta['visual']=typ
    return json.dumps(meta,allow_nan=False),visual,rgb,mask,full


def resume(validate):
    value=next(run)
    pred=value if isinstance(value,np.ndarray) else None
    key=outputs[variant] if pred is not None else value
    result=observe(*key,run.gi_frame.f_locals,pred,validate)
    if key[0]=='previous' and run.gi_frame.f_locals['i']==len(clip['frames'])-1:
        sentinel=object()
        if next(run,sentinel) is not sentinel:
            raise ValueError('Unexpected extra frame')
    return result
