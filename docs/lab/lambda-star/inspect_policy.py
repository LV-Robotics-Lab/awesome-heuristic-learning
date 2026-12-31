
"""Inspect two pinned policies. Only complete native ticks advance the checkpoint."""
import copy
from hashlib import sha256
import json
import lzma
from pathlib import Path
import sys
import zlib


COUNT = 1460
STRIDE = 40
BOX = {
    'final': [[1036,1040,1045],[1429,1433,1437,1440],[2430,2436,2439,2440,2441],
              [2569,2659],[2959,3000],[3144,3146],[4220,4223,4232,4234]],
    'mid': [[922,926,931],[1307,1311,1315,1318],[2210,2216,2219,2220,2221],
            [2295,2384],[2523,2558],[2702,2704],[3641,3644,3653,3655]],
}


def encode(data):
    return json.dumps(data,sort_keys=True,allow_nan=False,separators=(',',':'))


class Inputs:
    """Keep recent rows as bytes and older blocks compressed. Decode a fresh dict for every tick."""
    def __init__(self,path):
        self.reader=lzma.open(path,'rb')
        self.blocks=[]
        self.key=-1

    def row(self,i):
        key,offset=divmod(i,STRIDE)
        if self.key!=key:
            if key<len(self.blocks):
                raw=zlib.decompress(self.blocks[key])
            elif key==len(self.blocks):
                raw=b''.join(self.reader.readline() for _ in range(STRIDE))
                self.blocks.append(zlib.compress(raw,1))
            else:
                raise IndexError('Missing observation prefix')
            self.key=key
            self.lines=raw.splitlines()
        return self.lines[offset]


class PauseAtLine(Exception):
    pass


def projection(obs):
    # Only observed objects, never terrain, map geometry, movement interpolation or inferred units.
    return {
        'seconds':obs['game_seconds'],'loop':obs['game_loop'],'iteration':obs['iteration'],
        'resources':[obs['minerals'],obs['vespene'],obs['supply_used'],obs['supply_cap']],
        'units':[[side,x['tag'],x['unit_type'],x['x'],x['y'],x['health'],x['health_max']]
                 for side,key in enumerate(('own_units','enemy_units','neutral_units')) for x in obs[key]]
    }


class Steps:
    """Use CPython's line and call hooks on the seven original leaf code objects."""
    def __init__(self):
        self.m=sys.monitoring
        self.tool=next(i for i in range(5,-1,-1) if self.m.get_tool(i) is None)
        self.m.use_tool_id(self.tool,'Command check')
        event=self.m.events
        self.mask=event.PY_START | event.LINE | event.CALL | event.PY_RETURN
        for ev,method in ((event.PY_START,self.start),(event.LINE,self.line),(event.CALL,self.call),(event.PY_RETURN,self.ret)):
            self.m.register_callback(self.tool,ev,method)
        self.codes=[]

    def arm(self,run,target):
        self.target=target
        self.run=run
        self.answer=None
        self.wait=None
        self.calls={}
        self.marker=0
        self.leaf=-1
        self.prior=[]
        self.entries=[]
        self.codes=run.codes
        for code in self.codes:
            self.m.set_local_events(self.tool,code,self.mask)

    def close(self):
        for code in self.codes:
            self.m.set_local_events(self.tool,code,0)
        self.codes=[]

    def start(self,code,offset):
        self.leaf+=1
        assert code is self.codes[self.leaf]
        frame=sys._getframe(1).f_back
        # tick → visit (parallel) → visit (action) → actual policy function.
        names=[]
        while frame and frame.f_code.co_filename==self.run.runner:
            label=frame.f_code.co_name
            if label=='visit':
                label+='('+frame.f_locals['node']['id']+')'
            names.append(label)
            frame=frame.f_back
        self.path=' › '.join(list(reversed(names))+[code.co_name])
        self.calls[self.path]=1
        self.wait=None

    def call(self,code,offset,fn,arg):
        if getattr(getattr(fn,'__code__',None),'co_filename',None)==self.run.policy.filename:
            path=self.path+' › '+fn.__name__
            self.calls[path]=self.calls.get(path,0)+1

    def line(self,code,lineno):
        if self.wait is not None and self.wait!=lineno:
            line=self.wait
            self.wait=None
            self.capture(line,sys._getframe(1),None)
        if lineno in self.run.lines[self.leaf][:-1]:
            self.wait=lineno

    def ret(self,code,offset,value):
        frame=sys._getframe(1)
        lineno=frame.f_lineno
        assert lineno==self.run.lines[self.leaf][-1],(code.co_name,lineno)
        self.capture(lineno,frame,value)
        self.prior.extend(value['intents'])

    def capture(self,line,frame,returned):
        self.marker+=1
        if self.marker==self.target or self.target<0 and self.leaf==6 and returned is not None:
            local=frame.f_locals
            staged=local.get('out',[]) if returned is None else returned['intents']
            state=local['state']
            notes=local['obs'].get('ctx',{}).get('notes',{})
            self.answer={
                'pos':line,'leaf':self.leaf,'returned':returned is not None,
                'owner':self.path,'calls':[{'path':k,'n':v} for k,v in self.calls.items()],
                'count':len(staged),'confirmed':len(self.prior),
                'intents':self.prior+staged,
                'memory':len(state.get('enemy_units',{})),
                'phase':state.get('phase'),'mode':state.get('army_mode'),
                'roles':len(state.get('roles',{})),
                'notes':{k:notes[k] for k in ('drone_target','army_need','enemy_estimate','incoming',
                                               'staging','army_center','composition') if k in notes}
            }
            if self.leaf!=6 or returned is None:
                raise PauseAtLine
        self.calls.clear()


class Series:
    def __init__(self,root,key,driver):
        self.key=key
        self.policy=driver.PolicyInstance.from_directory(root/'policies'/key)
        self.runner=self.policy.tick.__code__.co_filename
        nodes=self.policy.root['root']['children']
        self.nodes=[item['function'] for item in nodes]
        self.lines=BOX[key]
        self.codes=[self.policy.env['ACTIONS'][name].__code__ for name in self.nodes]
        assert len(self.codes)==len(self.lines)
        for code,lines in zip(self.codes,self.lines):
            assert set(lines).issubset({row[2] for row in code.co_lines()})
        self.total=self.same=self.at=self.empty=0
        self.first=None
        self.fingerprint=sha256()
        self.before=None
        self.snapshots={}
        self.save()

    def save(self):
        self.snapshots[self.at]=(copy.deepcopy(self.policy.state),self.total,self.same,self.first,self.empty,
                                 self.fingerprint.copy())

    def seek(self,target,reset):
        if not 1<=target<=COUNT:
            raise ValueError('Unknown observation')
        if not reset and self.at+1==target and self.before is None:
            self.target=target
            self.next_marker=1
            return
        nearest=0 if reset else max(k for k in self.snapshots if k<target)
        state,self.total,self.same,self.first,self.empty,h=self.snapshots[nearest]
        self.at=self.policy.ticks=nearest
        self.policy.state=copy.deepcopy(state)
        self.fingerprint=h.copy()
        self.target=target
        self.next_marker=1
        self.before=None

    def commit(self,commands,expected):
        match=commands==expected
        self.total+=len(commands)
        self.at+=1
        self.same+=int(match)
        self.empty+=int(match and not commands)
        if not match and self.first is None:
            self.first=self.at
        self.fingerprint.update(encode(commands).encode()+b'\n')
        assert self.policy.ticks==self.at
        if self.at%STRIDE==0:
            self.save()
        return match

    def silent(self):
        rec=json.loads(archive.row(self.at))
        result=self.policy.tick(rec['observation'])
        self.commit([x['intent'] for x in result['emitted_intents']],rec['commands'])

    def advance(self):
        if self.at>=self.target:
            raise StopIteration
        rolling=self.at+1<self.target
        if rolling:
            bound=min(self.at+STRIDE,self.target-1)
            while self.at+1<bound:
                self.silent()
        else:
            if self.before is None:
                self.before=copy.deepcopy(self.policy.state)
            # If the previous visit stopped in the middle of tick(), restart it
            # from the identical state. Partial results never enter the next tick.
            self.policy.state=copy.deepcopy(self.before)
        rec=json.loads(archive.row(self.at))
        obs=rec['observation']
        inputs=projection(obs) if rolling or self.next_marker==1 else None
        trace.arm(self,-1 if rolling else self.next_marker)
        result=None
        try:
            result=self.policy.tick(obs)
        except PauseAtLine:
            assert not rolling
        finally:
            trace.close()
        row=trace.answer
        if row is None:
            raise ValueError(('Missing trace stop',self.next_marker,trace.marker))
        row.update(ordinal=self.at+1,rolling=rolling,last=False,stepsDone=self.at)
        if inputs is not None:
            row['input']=inputs
        if result is not None:
            commands=[x['intent'] for x in result['emitted_intents']]
            expected=rec['commands']
            assert commands==row['intents']
            equal=self.commit(commands,expected)
            self.before=None
            row.update(last=not rolling,complete=True,match=equal,recorded=expected,
                       by=[x['function'] for x in result['emitted_intents']],confirmed=len(commands),
                       equal=[i<len(commands) and i<len(expected) and commands[i]==expected[i]
                              for i in range(max(len(commands),len(expected)))],
                       digest=self.fingerprint.hexdigest(),stepsDone=self.at)
        else:
            self.next_marker+=1
        row.update(total=self.total,same=self.same,first=self.first,empty=self.empty)
        return row


def setup(root='/lambda'):
    global programs,trace,archive,current
    root=Path(root)
    sys.path.insert(0,str(root/'prompts/tools'))
    import code_policy
    programs={k:Series(root,k,code_policy) for k in BOX}
    trace=Steps()
    archive=Inputs(root/'example_game/final_seed700900009.jsonl.xz')
    current=None
    return encode({'lines':BOX,'python':sys.version.split()[0],'count':COUNT,
                   'policies':{k:{'nodes':v.nodes,'bundle':v.policy.identity['bundle_sha256']}
                               for k,v in programs.items()}})


def begin(policy,ordinal,reset=False):
    global current
    current=programs[policy]
    current.seek(ordinal,reset)


def advance():
    return encode(current.advance())
