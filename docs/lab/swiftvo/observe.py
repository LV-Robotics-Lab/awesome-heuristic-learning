"""Observe the pinned, unchanged Python program. No stored pose drives inference."""
import ast
import hashlib
import json
import sys

import numpy as np

SOURCE_SHA = 'af971f642ed71ffaa64a0fbf194319357aaacb8edebfd03f71ae4576facf6c47'
SIZES = (465,354,246)
WIDTH = 512
HEIGHT = 288
FRAME_BYTES = WIDTH * HEIGHT * 3


def install(source):
    global Agent, names
    raw = source.encode('utf8')
    if len(raw) != 9093 or hashlib.sha256(raw).hexdigest() != SOURCE_SHA:
        raise ValueError('Unverified SwiftVO source')
    env = {'__name__':'swiftvo'}
    exec(compile(raw,'swiftvo.py','exec'),env)
    Agent = env['Agent']
    tree = ast.parse(raw)
    # Gather labels from the same source the user can inspect. These labels
    # describe locals for the UI. They never participate in a calculation.
    names = {}
    for node in ast.walk(tree):
        if isinstance(node,ast.Name) and isinstance(node.ctx,ast.Store):
            names.setdefault(node.lineno,[]).append(node.id)
    return json.dumps(dict(python=sys.version.split(' ')[0],numpy=np.__version__))


def short(value):
    if isinstance(value,(float,int,np.number)):
        return float(value)
    if isinstance(value,np.ndarray):
        if value.size<=3:return list(map(short,value.reshape(-1)))
        return '×'.join(map(str,value.shape))
    if isinstance(value,(list,tuple)):return 'n='+str(len(value))
    return ''


def fields(line,v):
    keys=[]
    for key in names.get(line,[]):
        if key not in keys and key in v:keys.append(key)
    text=[]
    for key in keys[:4]:
        s=short(v[key])
        if s!='':text.append([key,s])
    return text


def sequence(array):
    return np.asarray(array).ravel().tolist()


def digest_pose(mat):
    return [float(mat[0,3]),float(mat[2,3]),float(np.arctan2(mat[0,2],mat[0,0]))]


class Cancelled(Exception):
    pass


class Observer:
    def __init__(self,index,detailed,history,last,emit):
        self.index=index
        self.detailed=detailed
        self.history=history
        self.last=last
        self.emit=emit
        self.frames={}
        self.paths={}
        self.pairs=[]
        self.checks=[]
        self.heads=[]
        self.result=None
        self.started=False

    def send(self,frame,line,kind,**data):
        path=self.frames[frame]['path']
        event=dict(frame=self.index,pos=line,kind=kind,owner=path,
                   calls=[dict(path=k,n=n) for k,n in self.paths.items()],**data)
        self.paths.clear()
        if not self.started:
            event['prior']=self.history
            self.started=True
        if kind=='pose' and self.last:event['last']=True
        if not self.emit(event):raise Cancelled()

    def enter(self,frame):
        code=frame.f_code
        key=code.co_name
        if key=='step':key='Agent.step'
        elif key=='f':key+='@'+str(code.co_firstlineno)
        parent=self.frames.get(frame.f_back)
        path=(parent['path']+' › ' if parent else '')+key
        self.frames[frame]=dict(path=path,line=None)
        self.paths[path]=1+self.paths.pop(path,0)
        if key=='z':
            v=frame.f_locals
            self.heads.append(dict(before=float(v['r']),size=len(v['x']),terms=[]))
            self.extra=bytes(v['t'])
            self.extra_pos=0

    def coefficient(self,frame,line,v,returned):
        # In detailed mode, show the start of each decoder and checkpoints
        # every 32 additions. Each measured contribution remains inspectable.
        head=self.heads[-1]
        terms=head['terms']
        h=len(self.heads)-1
        if line==142:
            packed=(v['b']-33)*93+v['c']-33
            ext=None
            if packed>=8000:
                ext=self.extra[self.extra_pos]
                self.extra_pos+=1
            j=v['j']
            coeff=(1-2*(j%2))*(j//32)/10**(j//2%16)
            terms.append([float(v['a']),j,coeff,float(v['r']),v['b'],v['c'],ext])
            if self.detailed and (len(terms)==1 or len(terms)%32==0 or len(terms)==head['size']):
                start=head.get('reported',0)
                self.send(frame,line,'terms',head=h,start=start,initial=head['before'],
                          count=head['size'],chunk=terms[start:])
                head['reported']=len(terms)
        elif line==143:
            if len(terms)!=SIZES[h] or self.extra_pos!=len(self.extra):raise ValueError('Packed size')
            head['after']=float(returned)
            if self.detailed:self.send(frame,line,'head',head=h,value=head['after'])
        elif self.detailed and not terms and line in (138,139,140,141):
            self.send(frame,line,'line',text=fields(line,v))

    def visit(self,frame,state,line,ret,value):
        name=frame.f_code.co_name
        if name=='z':
            if line==142 or line==143 or self.detailed:
                self.coefficient(frame,line,frame.f_locals,value)
            return
        if not self.detailed and name not in ('step','pair','check'):return
        if name=='p' and not ret:return
        v=frame.f_locals
        if name=='step':
            if line==9:
                self.send(frame,line,'input',shape=list(v['t'].shape))
                return
            if line==52:
                self.send(frame,line,'vertical',offset=sequence(v['h']))
                return
            if line==68:
                self.raw=sequence(v['z'])
            if line==70:
                self.send(frame,line,'grid',horizontal=self.raw,adjusted=sequence(v['z']),
                          weights=sequence(v['m']),peak=sequence(v['w'].argmax(1)-30))
                return
            if line==94 and v['i']==1:
                self.send(frame,line,'fit',motion=[float(v[k]) for k in ('g','h','l')])
                return
            if line==216:
                out=[float(v[k]) for k in ('g','h','l')]
                if out!=[h['after'] for h in self.heads]:raise ValueError('Head mismatch')
                self.send(frame,line,'correct',motion=out,heads=self.heads)
                return
            if line==222 and ret:
                self.result=digest_pose(value)
                self.send(frame,line,'pose',pose=self.result,matrix=sequence(value))
                return
        if name=='pair':
            if line==25:state['horizontal']=sequence(v['z'])
            if ret:
                # The count and order refer to real calls from the signed source.
                lag=(1,4,12)[len(self.pairs)]
                w=v['w']
                result=sequence(value)
                self.pairs.append(result)
                self.send(frame,line,'pair',lag=lag,match=result,horizontal=state['horizontal'],
                          peak=sequence(w.argmax(1)-6),weights=sequence(w.max(1)/w.sum(1)))
                return
        if name=='check' and ret:
            self.checks.append(sequence(value))
            self.send(frame,line,'check',lag=int(v['m']),residual=sequence(value))
            return
        if self.detailed:
            text=[['→',short(value)]] if ret else fields(line,v)
            self.send(frame,line,'line',text=text)

    def __call__(self,frame,event,arg):
        if frame.f_code.co_filename!='swiftvo.py':return None
        if event=='call':
            self.enter(frame)
        elif event in ('line','return'):
            state=self.frames[frame]
            previous=state['line']
            if previous is not None:
                self.visit(frame,state,previous,event=='return',arg)
            if event=='return':del self.frames[frame]
            else:state['line']=frame.f_lineno
        return self


def compute(images,target,emit):
    """A negative target traces a full stream. A selected frame uses freshly
    evaluated preceding inputs from the same stream to initialize all history."""
    agent=Agent()
    past=[]
    if not (-1<=target<len(images)):raise ValueError('Target index')
    for i,img in enumerate(images):
        if i<target:
            past.append(digest_pose(agent.step(img.copy())))
            continue
        last=i==target or i+1==len(images)
        watch=Observer(i,target>=0,past if i==target else [],last,emit)
        old=sys.gettrace()
        try:
            sys.settrace(watch)
            pose=agent.step(img.copy())
        finally:
            sys.settrace(old)
            watch.frames.clear()
        if digest_pose(pose)!=watch.result or len(watch.heads)!=3:
            raise ValueError('Unfinished trace')
        if last:return


def trace(images,target,live):
    import js
    from pyodide.ffi import run_sync
    buf=images.to_py()
    array=np.frombuffer(buf,dtype=np.uint8).reshape(-1,HEIGHT,WIDTH,3)
    if not 1<=len(array)<=48:raise ValueError('Image count')
    final=None
    def emit(event):
        nonlocal final
        encoded=json.dumps(event,allow_nan=False,separators=(',',':'))
        if event.get('last'):
            final=encoded
            return True
        if live:return run_sync(js.swiftGate(encoded))
        js.swiftCollect(encoded)
        return True
    try:
        compute(array,target,emit)
    except Cancelled:
        return None
    return final
