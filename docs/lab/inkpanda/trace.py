"""Pause at measured Python results. Resuming advances one policy call or one world.step at a time."""
from types import CodeType
from collections import Counter
from inspect import isfunction

M=sys.monitoring
BEGIN,END,RESUME,YIELD,LINE=(M.events.PY_START,M.events.PY_RETURN,M.events.PY_RESUME,
                           M.events.PY_YIELD,M.events.LINE)
files={'plain.py','arena.py','quality.py','metrics.py','scene.py','mujoco.py'}


def path(frame):
    parts=[]
    while frame:
        code=frame.f_code
        if code.co_filename.rsplit('/',1)[-1] in files and not code.co_name.startswith('<'):
            parts.append(code.co_qualname.rsplit('.<locals>.',1)[-1])
        frame=frame.f_back
    return ' › '.join(reversed(parts))


def compact(x):
    return np.round(np.array(x),7)


class Observation:
    def __init__(self,p,w):
        self.tool=next(i for i in range(5,-1,-1) if M.get_tool(i) is None)
        self.w=w
        self.p=p
        self.early=p["act"].__code__.co_filename=="round1/plain.py"
        self.idx=0
        self.tick=0
        self.calls=Counter()
        self.queue=[]
        self.codes={}
        self.actions=0
        self.force=None
        self.placed=0
        self.closed=False
        self.sub=0
        self.stage=0
        self.events={BEGIN:self.enter,RESUME:self.enter,YIELD:self.emit,END:self.leave,LINE:self.line}
        def add(code):
            name=code.co_name
            if name.startswith('<'):return
            flags=BEGIN
            if name in ('move','writing','run'):
                flags|=RESUME|YIELD
            if name in ('thin','graph','network','order','pose','act','ink_mask','score','compare',
                        'mj_step','step','update','observe','_sample_camera'):
                flags|=END
            if code is p['act'].__code__ or code is p['writing'].__code__:
                flags|=LINE
            self.codes[code]=flags
            for inner in code.co_consts:
                if isinstance(inner,CodeType):add(inner)
        for mod in (p,vars(arena),vars(quality),vars(metrics),vars(scene),vars(mj)):
            for f in mod.values():
                if getattr(f,'__module__',None)!=mod['__name__']:continue
                if isfunction(f):add(f.__code__)
                elif isinstance(f,type):
                    for fun in vars(f).values():
                        if isfunction(fun):add(fun.__code__)
        M.use_tool_id(self.tool,'Panda marker')
        for ev,fn in self.events.items():M.register_callback(self.tool,ev,fn)
        for code,mask in self.codes.items():M.set_local_events(self.tool,code,mask)

    def close(self):
        if self.closed:return
        for code in self.codes:M.set_local_events(self.tool,code,0)
        for ev in self.events:M.register_callback(self.tool,ev,None)
        M.free_tool_id(self.tool)
        self.closed=True

    def stop(self,f,kind,*,line=None,**values):
        op=dict(idx=self.idx,tick=self.tick,kind=kind,file=f.f_code.co_filename.removeprefix('/ink/'),
            raw=line or f.f_lineno,owner=path(f),calls=[dict(path=k,n=v) for k,v in self.calls.items()],
            sub=self.sub,cycle=str(self.tick),**values)
        self.queue.append(op)
        self.calls.clear()
        self.idx+=1

    def enter(self,code,offset):
        f=sys._getframe(1)
        k=path(f)
        self.calls[k]+=1

    def line(self,code,line):
        f=sys._getframe(1)
        if code is self.p['act'].__code__:
            if line==(369 if self.early else 383):
                obs=f.f_locals['obs']
                self.stop(f,'state',line=line-1,q=compact(obs['q']),pen=obs['pen'],stamp=obs['pen_tick'])
            elif line==(375 if self.early else 389) and self.tick>500:
                obs=f.f_locals['obs']
                if obs['pen'] and obs['pen_tick']==self.tick-2:
                    item=self.p['locs'][-1]
                    self.stop(f,'relative',line=line-1,local=item if self.early else item[1])
        elif line==(356 if self.early else 370):
            a=f.f_locals
            self.stop(f,'trajectory',line=line-1,n=len(a['qs']),depth=a['depth'],grasp=a['g'],speed=a['speed'],
                visible=len(self.p['locs'][-14:] if self.early else a['recent']),offset=a['offset'],thin=bool(a['thin']),lagSeconds=compact(self.p['lag']),
                delayMs=float(np.mean(self.p['lag']))*1000,yieldFrame=True)

    def emit(self,code,offset,result):
        f=sys._getframe(1)
        if code.co_name=='run' and f.f_lineno in (105,133,137):return
        n=f.f_lineno
        if n==98:kind='move'
        else:kind={122:'lower',124:'close',125:'hold',130:'lift',134:'steady',
                   135:'approach',136:'hover',372:'write',358:'write'}[n]
        self.stage+=1
        self.stop(f,kind,command=compact(result),transfer=bool(self.w.lifted))

    def leave(self,code,offset,result):
        f=sys._getframe(1)
        name=code.co_name
        if name=='thin':
            self.stop(f,'thin',line=170,skeleton=np.stack(np.nonzero(result)[::-1],axis=1),yieldFrame=True)
        elif name=='graph':
            self.stop(f,'graph',edges=len(result[0]),nodes=sum(d>2 for d in result[1].values()),yieldFrame=True)
        elif name=='network':
            self.stop(f,'network',segments=len(result),yieldFrame=True)
        elif name=='order':
            self.stop(f,'order',strokes=[np.round(p,2) for p in result],yieldFrame=True)
        elif name=='pose':
            self.stop(f,'estimate',xyz=result,observations=len(self.p['samples']),yieldFrame=True)
        elif name=='act' and result is not None:
            self.actions+=1
            self.stop(f,'limits',command=compact(result),limitHits=int((f.f_locals['q']!=result).sum()))
        elif name=='mj_step':
            self.sub+=1
            self.stop(f.f_back,'physics',line=115,tau=compact(self.w.data.qfrc_actuator[:7]),
                tip=self.w.data.site_xpos[self.w._tip].copy(),t=self.w.data.time)
        elif name=='update':
            if len(self.w.ink_points)>self.placed:
                w=self.w
                n=len(w.ink_points)
                if n>self.placed:
                    self.stop(f,'ink',line=124,dots=w.ink_points[self.placed:],force=w.quality.nib_force,fragments=w.quality.fragments)
                    self.placed=n
        elif name=='_sample_camera':
            a=dict(seen=result is not None,sampled=self.w.tick)
            self.stop(f,'visible' if a['seen'] else 'blocked',**a)
        elif name=='observe' and self.tick==0 and self.actions==0:
            self.stop(f,'begin',line=148,pen=result['pen'],stamp=result['pen_tick'],q=compact(result['q']),
                pose=self.w.pose,material=self.w.params,yieldFrame=True)
        elif name=='step':
            w=self.w
            self.stop(f,'settle',held=bool(w.held),lifted=bool(w.lifted),force=w.quality.nib_force,
                stamp=result['pen_tick'],pen=result['pen'],t=w.data.time,failed=w.failed,cycleEnd=True)
        elif name=='ink_mask':
            self.stop(f,'mask',pixels=np.flatnonzero(result),yieldFrame=True)
        elif name=='compare':
            self.stop(f,'compare',glyphs=result,yieldFrame=True)
        elif name=='score':
            self.stop(f,'done',line=165,result=result,last=True,cycleEnd=True)

    def drain(self):
        pending,self.queue=self.queue,[]
        return pending


class Run:
    def __init__(self,seed,name):
        self.p,self.w,self.target,self.cells=start(seed,name)
        self.closed=False
        self.tr=Observation(self.p,self.w)
        self.phase='start'

    def close(self):
        if self.closed:return
        self.tr.close()
        self.w.finish()
        self.closed=True

    def next(self):
        t,w,p=self.tr,self.w,self.p
        if self.phase=='start':
            self.obs=w.observe()
            self.phase='plan'
        elif self.phase=='plan':
            p['reset'](self.target.copy())
            self.phase='act'
        elif self.phase=='act':
            t.tick=w.tick
            if not w.failed and w.tick<arena.MAX_TICKS:
                t.stage=0
                a=p['act'](self.obs)
                if a is not None:
                    assert t.stage==1,'Unexpected number of yielded commands'
                    self.a=a
                    self.phase='step'
                else:
                    self.phase='score'
            else:
                self.phase='score'
            if self.phase=='score':
                w.finish()
                metrics.score(w,self.target,self.cells)
                self.close()
        elif self.phase=='step':
            self.obs=w.step(self.a.tolist())
            self.phase='act'
        else:
            raise RuntimeError('Cannot step a completed program')
        return packet(t.drain())

driver=None


def begin(seed,name):
    global driver
    if driver is not None:
        driver.close()
        driver=None
    gc.collect()
    driver=Run(seed,name)


def advance():
    try:
        return driver.next()
    except BaseException:
        driver.close()
        raise
