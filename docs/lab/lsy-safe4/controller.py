"""Single-aircraft execution bridge. The policy and plans are loaded by digest."""
import ast,sys,json
import numpy as np

AHEAD=3
samples=(np.arange(12,dtype='f')+.5)/12

def overhead(v):
    return np.maximum(v,0)**2

def measure(routes,w):
    """Float32 adaptation of the JAX point-mass objective, vectorized over candidates."""
    hit()
    def apply(m,b):
        return np.einsum('kij,nkj->nki',m,b)
    caps=w['lim']
    T=routes[...,0]
    offset=np.zeros_like(routes[...,0:3])
    offset[...,1:]=routes[...,1:3]
    gates=w['at']+apply(w['tilt'],offset)
    assert np.all(w['dir']==1)
    knots=np.stack([gates,apply(w['yaw'],routes[...,3:6]),apply(w['yaw'],routes[...,6:9])],axis=-2)
    starts=np.roll(knots,1,axis=1)
    starts[:,0]=w['ref']
    coef=quintic(starts,knots,T)
    t=T[...,None]*samples
    x,_,a,j=np.moveaxis(poly(coef[:,:,None],t,4),-2,0)
    a[...,2]+=G
    norm2=np.square(a).sum(-1)
    turn=np.linalg.norm(np.cross(a,j),axis=-1)/norm2
    loss=.6*overhead(np.sqrt(norm2)-caps['fmax'])+2.4*overhead(3-a[...,2])+.15*overhead(turn-caps['rate'])
    loss+=400*(overhead(.12-x[...,2])*(t>.3)+np.maximum(np.abs(x[...,:2])-2.8,0).sum(-1)**2)
    poles=w['poles']
    d=np.linalg.norm(x[...,None,:2]-poles[:,:2],axis=-1)-POLE_R
    loss+=3000*overhead(caps['pole']-np.where(x[...,None,2]>poles[:,2]+.1,9,d)).sum(-1)
    local=np.einsum('...gi,gij->...gj',x[...,None,:]-w['gates'],w['rots'])
    X,Y,Z=np.moveaxis(np.abs(local),-1,0)
    ring=overhead(np.abs(np.maximum(Y,Z)-(GATE_IN+GATE_OUT)/2)-(GATE_OUT-GATE_IN)/2)
    post=np.where(local[...,2]<-GATE_IN,np.sqrt(overhead(X-.05)+overhead(Y-.05)),9)
    gap=np.minimum(np.sqrt(X*X+ring),post)
    loss+=3000*overhead(caps['gate']-gap).sum(-1)
    legs=loss.sum(-1)*T/12
    legs+=w['unseen']*60*overhead(caps['look']-.7/np.maximum(.3,routes[...,3]))
    relative=((routes-w['prior'])/spread)**2
    return ((legs+caps['reg']*relative.sum(-1)+caps['time']*T)*w['use']).sum(-1)

def refine(knots,world,seed):
    """Single-world CEM. Four rounds of 48 proposals, eight elites."""
    hit()
    w={key:v[0] for key,v in world.items() if key!='lim'}
    w['lim']={key:v[0] for key,v in world['lim'].items()}
    mu=best=knots[0]
    sd=w['sd']
    best_score=measure(knots,w)[0]
    low=np.broadcast_to(LOW.astype('f'),mu.shape).copy()
    low[0,0]=.06
    high=np.maximum(HIGH.astype('f'),mu)
    zs=np.asarray(draw(int(seed),4*48*4*9).to_py(),dtype='f').reshape(4,48,4,9)
    for z in zs:
        proposals=np.clip(mu+sd*z*spread*w['free'],low,high)
        proposals[0]=mu
        costs=measure(proposals,w)
        rank=np.argsort(costs,kind='stable')[:8]
        top=rank[0]
        if costs[top]<best_score:best,best_score=proposals[top],costs[top]
        elites=proposals[rank]
        mu=elites.mean(0)
        dev=np.sqrt((((elites-mu)/spread)**2).mean(0))
        sd=.5*(sd+np.clip(dev,.03,2))
    return best[None],sd[None],np.array([best_score])

# Observe real function entries. The independent visual sampling below is outside the trace.
recording=False
def hit():
    if recording:
        frame=sys._getframe(1)
        pair=(frame.f_back.f_code.co_name,frame.f_code.co_name)
        calls[pair]=calls.get(pair,0)+1

def point(line,value):
    global current_curve,recording
    if recording:
        if line==116:
            recording=False
            current_curve=curve()
            recording=True
        events.append([line,sys._getframe(1).f_code.co_name,np.asarray(value).tolist(),[[a,b,n] for (a,b),n in calls.items()]])
        calls.clear()

watch={109:'K',166:'new[0]',198:'_[0]',205:'self.left[0]',116:'self.states[0,self.k[0],0]',
       121:'self.left[0]',129:'np.linalg.norm(self.detour,axis=-1).max()',130:'now[0,0]',
       152:'go[0]',268:'self.gain[0]',312:'thrust[0]'}
class Trace(ast.NodeTransformer):
    def visit_FunctionDef(self,node):
        self.generic_visit(node)
        node.body.insert(0,ast.parse('hit()').body[0])
        return node
    def generic_visit(self,node):
        super().generic_visit(node)
        if isinstance(node,ast.Return) and self.points and node.lineno==314:
            save=ast.Assign([ast.Name('control',ast.Store())],node.value)
            return [save,ast.parse('point(314,control[0,13:16])').body[0],ast.Return(ast.Name('control',ast.Load()))]
        if isinstance(node,ast.stmt) and node.lineno in self.points:
            return [node,ast.parse('point(%d,%s)'%(node.lineno,self.points[node.lineno])).body[0]]
        return node

def initialize(text):
    global plans,spread
    files=json.loads(text)
    plans={k:json.loads(files['plans/'+k+'.json']) for k in ('safe4','race6')}
    for name in ['geometry.py','plan.py','policy.py']:
        tree=ast.parse(files[name])
        tree.body=[node for node in tree.body if not isinstance(node,(ast.Import,ast.ImportFrom))
                   and (name!='plan.py' or node.lineno<=45)]
        tracer=Trace()
        tracer.points=watch if name=='policy.py' else {}
        tracer.visit(tree)
        exec(compile(ast.fix_missing_locations(tree),name,'exec'),globals())
    spread=SCALE.astype('f')

def observation(obs):
    return {k:np.asarray(v,dtype=np.int32 if k.startswith('gate_sequence') else np.float32)[None]
            for k,v in json.loads(obs).items()}

def reset(key,obs):
    global pilot,recording
    recording=False
    plan=plans['safe4' if key=='ablate' else key]
    pilot=RacePolicy(plan['knots'],plan['params'],1,plan['features'])
    initial=observation(obs)
    pilot.reset(initial)
    # The official controller calls act once to warm up JAX. reset() keeps the changed knots.
    pilot.act(initial)
    pilot.reset(initial)
    if key=='ablate':pilot.features=pilot.features-{'refine'}

def curve():
    # Draw current unbent quintics through up to three future pass states.
    i=int(pilot.k[0])
    count=min(3,5-i)
    if count<=0:return []
    end=pilot.states[0,i:i+count]
    begin=np.concatenate([pilot.ref,end[:-1]],0)
    dt=pilot.knots[0,i:i+count,0].copy()
    dt[0]=max(pilot.left[0],1e-3)
    c=quintic(begin,end,dt)
    return poly(c[:,None],dt[:,None]*np.linspace(0,1,13))[:,:,0].reshape(-1).tolist()

def decide(obs):
    global recording,events,calls
    state=observation(obs)
    old=curve()
    events,calls=[],{}
    recording=True
    action=pilot.act(state)[0].astype('f')
    recording=False
    return json.dumps(dict(u=action.tolist(),old=old,path=current_curve,events=events,knots=pilot.knots[0].ravel().tolist(),
                           ref=pilot.ref[0,0].tolist()),separators=(',',':'),allow_nan=False)
