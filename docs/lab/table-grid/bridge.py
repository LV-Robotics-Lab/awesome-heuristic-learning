"""Suspend the pinned table predictors on their own arrays, cuts and scores."""
import ast
from collections import Counter
import hashlib
from io import BytesIO
import json
from pathlib import Path
import sys
from types import CodeType
import numpy as np
from PIL import Image
import PIL


# Keys select one statement when an upstream line contains several assignments.
MARKS = {
    "hl1k": {4:"x",6:"k",7:"x",8:"b",13:"c",17:"s",18:"q",21:"u",
             25:"(s, (y, r))",26:"(_, (z, h))",27:"m",35:"p"},
    "hl16k": {197:"A",199:"K",202:"L",205:"append",91:"append",96:"append",84:"append",167:"O",169:"X",173:"C",
              174:"C",175:"append",184:"L",188:"(I, M, K)",189:"C",193:"X[-1]"},
}
programs={}
names={}
paths=Counter()
current=None
inputs={}
allowed={"rot90","reduceat","roll","bincount","argmax","rint","quantile","percentile",
         "diff","clip","where","sum","unique","zeros","arange","cumsum",
         "argsort","intersect1d","any","log1p","frombuffer"}


def stack(frame):
    out=[]
    while frame is not None:
        if id(frame.f_code) in names:
            out.append(names[id(frame.f_code)])
        frame=frame.f_back
    return tuple(reversed(out))


def entered(code,offset):
    paths[stack(sys._getframe(1))]+=1


def called(code,offset,fn,arg):
    label=getattr(fn,"__name__",None)
    if label in allowed:
        paths[stack(sys._getframe(1))+(label,)]+=1


class Inspect(ast.NodeTransformer):
    """yield from preserves helper return values and the caller's own locals."""
    def __init__(self,key):
        self.stops=MARKS[key]
        self.nested={"g"} if key=="hl1k" else {"A4","A5","t","k"}
        self.used=set()
        self.scope=""

    def visit_FunctionDef(self,node):
        previous,self.scope=self.scope,node.name
        self.generic_visit(node)
        self.scope=previous
        return node

    def visit_Call(self,node):
        self.generic_visit(node)
        if self.scope in ("predict","A5") and isinstance(node.func,ast.Name) and node.func.id in self.nested:
            return ast.copy_location(ast.YieldFrom(node),node)
        return node

    def mark(self,node,label):
        if self.stops.get(node.lineno)!=label:
            return node
        self.used.add(node.lineno)
        stop=ast.Expr(ast.Yield(ast.Constant(node.lineno)))
        return [node,ast.copy_location(stop,node)]

    def visit_Assign(self,node):
        self.generic_visit(node)
        return self.mark(node,ast.unparse(node.targets[0]))

    def visit_AugAssign(self,node):
        return self.mark(node,ast.unparse(node.target))

    def visit_Expr(self,node):
        self.generic_visit(node)
        if isinstance(node.value,ast.Call) and isinstance(node.value.func,ast.Attribute):
            return self.mark(node,node.value.func.attr)
        return node


def setup():
    codes={}
    for key in MARKS:
        path="/grid/"+key+".py"
        tree=ast.parse(Path(path).read_bytes(),filename=path)
        names_by_line={n.lineno:n.targets[0].id for n in ast.walk(tree)
                       if isinstance(n,ast.Assign) and isinstance(n.value,ast.Lambda)}
        watch=Inspect(key)
        tree=ast.fix_missing_locations(watch.visit(tree))
        assert watch.used==set(MARKS[key]),watch.used
        code=compile(tree,path,"exec")
        def remember(block):
            for sub in block.co_consts:
                if not isinstance(sub,CodeType):
                    continue
                names[id(sub)]=names_by_line.get(sub.co_firstlineno,sub.co_name)
                codes[id(sub)]=sub
                remember(sub)
        remember(code)
        env={"__name__":"table_"+key}
        exec(code,env)
        programs[key]=env["predict"]
    monitor=sys.monitoring
    tool=next(i for i in range(5,-1,-1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool,"Table structure")
    e=monitor.events
    monitor.register_callback(tool,e.PY_START,entered)
    monitor.register_callback(tool,e.CALL,called)
    for code in codes.values():
        monitor.set_local_events(tool,code,e.PY_START|e.CALL)
    return json.dumps({"python":sys.version.split()[0],"numpy":np.__version__,"pillow":PIL.__version__})


def decode(key,data):
    # Match extract.py load(): grayscale, no EXIF rotation, alpha over white.
    blob=data.to_py() if hasattr(data,"to_py") else data
    if len(blob)>4*1024*1024:
        raise ValueError("4 MiB")
    with Image.open(BytesIO(blob),formats=("PNG","JPEG")) as src:
        w,h=src.size
        if min(w,h)<64 or max(w,h)>2048 or w*h>1500000:
            raise ValueError("64–2048 px, 1.5 MP")
        if src.mode!="L" and ("A" in src.getbands() or "transparency" in src.info):
            src=Image.alpha_composite(Image.new("RGBA",src.size,"white"),src.convert("RGBA"))
        gray=np.asarray(src.convert("L"))
    inputs[key]=gray
    return w,h,gray.tobytes(),hashlib.sha256(gray).hexdigest()


def numbers(a):
    return np.asarray(a,dtype=np.int32).tolist()


def scores(a):
    return np.round(np.asarray(a,dtype=float),6).tolist()


class Run:
    def __init__(self,key,name):
        self.key=key
        self.gray=inputs[name]
        self.generator=programs[key](self.gray)
        self.frame="source"
        self.grayref="source"
        self.pixels=b""
        self.rows=[]
        self.cols=[]
        self.merge=[]
        self.route="rules" if key=="hl1k" else "pending"
        self.accepted=[]
        self.axes=[None,None]
        self.axis=0
        self.repeat=0
        self.turn=0
        self.scale=1
        self.event={}
        paths.clear()

    def image(self,key,a,mask=False):
        self.frame=key
        array=np.ascontiguousarray(a,dtype=np.uint8)
        h,w=array.shape
        self.pixels=array.tobytes()
        self.event.update(width=w,height=h,mask=mask)
        if not mask:
            self.grayref=key

    def mark(self,pos,owner):
        e=self.event
        e.update(pos=pos,owner=owner,calls=[[" › ".join(p),n] for p,n in paths.items() if p],
                 frame=self.frame,gray=self.grayref,rows=self.rows,cols=self.cols,spans=self.merge,
                 route=self.route,turn=self.turn,scale=self.scale,accepted=self.accepted.copy(),
                 axes=self.axes.copy(),axis=self.axis)
        paths.clear()
        return json.dumps(e,separators=(",",":"),allow_nan=False),self.pixels

    def completed(self,result):
        k,y,x,spans=result
        self.turn=int(k)
        self.rows,self.cols,self.merge=numbers(y),numbers(x),numbers(spans)
        self.frame=self.grayref
        self.event={"last":True}
        self.pixels=b""
        line=36 if self.key=="hl1k" else 203 if self.route=="ruled" else 206
        return self.mark(line,"predict")

    def small(self,pos,d):
        e=self.event
        if pos==4:
            e["ink"]=int(d["x"].max())
        if pos==6:
            self.turn=int(d["k"])
        if pos==7:
            self.image("upright",np.rot90(self.gray,self.turn))
        if pos in (8,13):
            field=d["b" if pos==8 else "c"]
            self.image("threshold" if pos==8 else "strokes",field,True)
            e["ink"]=int(field.sum())
        if pos in (17,18,21):
            self.axis=int(bool(d["w"]))
            self.frame=self.grayref
            e["spacing"]=float(d["s"])
            if pos in (18,21):
                e["possible"]=numbers(d["q" if pos==18 else "u"])
        if pos==25:
            self.rows=numbers(d["y"])
        if pos==26:
            self.cols=numbers(d["z"])
        if pos==27:
            e["nodes"]=int(d["m"].size)
        if pos==35:
            self.merge=numbers(d["p"])
            if len(self.merge)>16:
                return False
        return True

    def large(self,pos,d):
        e=self.event
        if pos==197:
            self.image("restored",d["A"])
        if pos==199:
            self.scale=float(d["E"])
            self.turn=int(d["F"])
            e["stroke"]=float(d["H"])
            e["ink"]=int(d["N"].sum())
            self.image("scale-"+str(self.scale),d["N"],True)
        if pos==91:
            self.image("upright",self.generator.gi_frame.f_locals["G"])
            self.axis=len(d["F"])-1
            e["possible"]=numbers(d["A"])
        if pos==96:
            self.axis=len(d["J"])-1
            e["possible"]=numbers(d["O"])
            e["joins"]=int(d["J"][-1].sum())
        if pos==84:
            self.merge=numbers(d["G"])
            if len(self.merge)>16:return False
        if pos==202:
            self.route="ruled" if d["L"] is not None else "votes"
            self.image("upright",d["G"])
            if d["L"] is not None:
                self.rows,self.cols=map(numbers,d["L"][0])
        if pos==205:
            e["views"]=len(d["D"])
            e["edgePixels"]=sum(int(x.sum()) for x in d["J"])
        if pos==167:
            self.frame=self.grayref
            self.turn=int(self.generator.gi_frame.f_locals["M"])
            self.scale=1
            self.axes=[dict(at=numbers(a),features=int(mat.shape[1])) for a,mat in d["M"][0]]
            e["views"]=len(d["M"])
        if pos in (169,173,174,175):
            q=self.axis=int(d["A"])
            row=self.axes[q].copy()
            if pos==169:
                row["native"]=scores(d["X"])
            if pos==173:
                row["consensus"]=scores(d["C"])
            if pos==174:
                row["final"]=scores(d["C"])
            if pos==175:
                if q:self.cols=numbers(d["L"][-1])
                else:self.rows=numbers(d["L"][-1])
            self.axes[q]=row
        if pos in (184,188,189):
            self.axis=int(d["E"])
            s=d["L"] if pos==184 else d["C"]
            e.update(candidates=len(s),positive=int((s>=0).sum()))
            if pos==184:e.update(view=int(d["h"]),features=int(d["A"].shape[1]))
        if pos==193:
            if len(self.accepted)>=16:return False
            i=int(d["N"])
            a,b,q=(int(d[name][i]) for name in ("I","M","K"))
            # Score intervals use half-open slot ranges in the current axis.
            self.accepted.append([q,a,1,b-a] if d["E"] else [a,q,b-a,1])
            e["score"]=float(d["C"][i])
        return True

    def next(self):
        while True:
            try:
                pos=next(self.generator)
            except StopIteration as stop:
                return self.completed(stop.value)
            self.event={}
            self.pixels=b""
            gen=self.generator
            chain=[]
            while gen.gi_yieldfrom is not None:
                chain.append(names[id(gen.gi_frame.f_code)])
                gen=gen.gi_yieldfrom
            frame=gen.gi_frame
            if not (self.small if self.key=="hl1k" else self.large)(pos,frame.f_locals):
                continue
            owner=names[id(frame.f_code)]
            return self.mark(pos," › ".join(chain+[owner]))


def begin(key,name):
    global current
    current=Run(key,name)


def resume():
    return current.next()
