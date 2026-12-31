"""Test-only synchronous depth port. The policy has no AST instrumentation."""
# The caller prepends the public MuJoCo adapter through the Model and Data
# definitions. This port exchanges ordinary arrays without trace callbacks.
policy=types.ModuleType('direct_policy')
exec(compile(raw,SOURCE,'exec'),policy.__dict__)


class Direct:
    dt=.001

    def __init__(self,config):
        self.arm=Model(config)
        self.home=np.asarray(config['home'])
        self.bin=np.asarray(config['bin'])
        self.count=config['count']
        self.sigma=config['sigma']
        self.focal=config['focal']
        self.normal=np.random.default_rng(config['seed'])
        self.detail=np.random.default_rng(np.random.SeedSequence([config['seed'],7]))

    @property
    def now(self):
        return js.nero_clock()*self.dt

    def tick(self,target,steps=1):
        return arr(js.nero_tick('direct',steps,*target))

    def sense(self,which='wrist',detail=False):
        assert which=='wrist'
        rng=self.detail if detail else self.normal
        d,x,R=js.nero_depth('direct',detail)
        lut=1+rng.permutation(self.count)
        if not detail:
            self.order=lut.tolist()
        z=arr(d).reshape(540,960)+rng.normal(0,self.sigma,(540,960))
        js.nero_image(z.ravel())
        return z,None,self.focal,arr(x),arr(R).reshape(3,3)

    def start_attempt(self,pixels,info):
        packet=dict(info,audit_order=self.order)
        if 'index' in info:
            packet['rank']=info['index']
        js.nero_begin(pixels.astype('uint32'),json.dumps(packet,default=lambda v:v.tolist()))

    def finish_attempt(self):
        js.nero_end()

    def phase(self,name):
        js.nero_phase(name)

    def report(self,**kw):
        js.nero_report(json.dumps(kw))


def prepare(text):
    global port
    port=Direct(json.loads(text))


def execute():
    policy.clear(port,min(24,2*port.count+2),'wrist')
    return ''
