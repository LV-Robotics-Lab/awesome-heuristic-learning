"""Pause a live program at observations, decisions, branches and plan updates.

Executed after core.py in a clean worker. A hidden lane advances only to the
same physical boundary as the visible one. The original environment step
remains atomic. Scalar helper calls in its RK4 solve are counted at return.
"""
import base64

# Keys address statements of the checked source. The strings after a marker
# name are local (or global) variables to read, never expressions to run.
STOPS = {
    "A": {13:"tick row values", 18:"speed speed"},
    "B1_2": {27:"pixels x y c s u v",30:"estimate a b u v",31:"prior",34:"refine a b u v",
             71:"state root",75:"plan plan best",80:"layer layer",85:"plan plan best",
             95:"edit plan best i",96:"pick t",97:"predict prediction"},
    "B2_2": {26:"pixels c d e f v w",30:"estimate a b v w",31:"prior",37:"refine a b v w gain",
             38:"correct",49:"state x",52:"plan plan",56:"horizon stop",
             105:"edit plan best j stop",106:"pick u",107:"predict pred"},
    "B3_2": {11:"tick i r",13:"estimate a b u v",14:"prior",22:"refine a b u v",
             77:"state start",106:"beam beam end",108:"beam beam end",
             111:"best path peak",113:"predict prior"},
    "C1_2": {13:"tick row values",86:"horizon n",92:"plan best top",102:"edit best top j",
             108:"plan best score",122:"prior",125:"state z",126:"energy e",
             127:"search",128:"best plan",131:"pump t",133:"predict prev"},
    "C2_2": {37:"pixels c s d r u v",41:"estimate x y u v",42:"prior",46:"state origin",
             47:"energy E",49:"horizon N",103:"edit winner best mode",106:"best winner",
             107:"predict pred"},
    "C3_2": {45:"pixels c s d t w v",47:"state z",48:"prior",51:"refine z",52:"pick move",
             53:"predict pred",62:"energy e",63:"brake",66:"short",80:"swing pick best",
             83:"horizon horizon",129:"plan plan best",134:"best plan"}
}
SUSPEND = ("decide","observe","estimate","search","choose")
SETTINGS = {}


def ast_call(name, line, value=None):
    args = [ast.Constant(line)]
    if value is not None:
        args.append(value)
    return ast.Call(ast.Name(name, ast.Load()), args, [])


class Instrument(ast.NodeTransformer):
    def __init__(self, key, tree):
        self.key = key
        self.sites = []
        self.stops = dict(STOPS[key])
        self.functions = {n.name for n in tree.body if isinstance(n, ast.FunctionDef)}
        self.active = None
        self.end = None

    def visit_FunctionDef(self, node):
        self.active = node.name
        new = self.generic_visit(node)
        self.active = None
        return new

    def collect(self, name, n, value):
        i = len(self.sites)
        self.sites.append((self.active, name, n))
        return ast.copy_location(ast_call("__sample", i, value), value)

    def visit_Call(self, node):
        self.generic_visit(node)
        if self.active:
            name = getattr(node.func, "id", "")
            if name in SUSPEND:
                return ast.copy_location(ast.YieldFrom(node),node)
            if name in self.functions:
                return self.collect(name,node.lineno,node)
            if getattr(node.func,"attr","")=="index":
                return self.collect("bytes.index",node.lineno,node)
        return node

    def visit_If(self, node):
        self.generic_visit(node)
        if not self.active:
            return node
        if node.lineno in self.stops:
            self.stops.pop(node.lineno)
            node.test = ast.copy_location(ast.YieldFrom(ast_call("__gate",node.lineno,node.test)),node.test)
        else:
            node.test = self.collect("if",node.lineno,node.test)
        return node

    def visit_IfExp(self, node):
        self.generic_visit(node)
        if self.active:
            node.test = self.collect("if",node.lineno,node.test)
        return node

    def visit_Return(self, node):
        self.generic_visit(node)
        if self.active == "decide":
            self.end = node.lineno
        return node

    def instruction(self, node):
        self.generic_visit(node)
        if self.active and node.lineno in self.stops:
            self.stops.pop(node.lineno)
            marker = ast.Expr(ast.Yield(ast_call("__mark", node.lineno)))
            return [node, ast.copy_location(marker,node)]
        return node

    visit_Assign = instruction
    visit_AugAssign = instruction
    visit_Expr = instruction


def compile_policy(name):
    source = name+".py"
    tree = ast.parse(PY_FILES[source], filename=source)
    x = Instrument(name, tree)
    tree = ast.fix_missing_locations(x.visit(tree))
    if x.stops or not x.end:
        raise RuntimeError(f"Program/source mismatch {name} {list(x.stops)}")
    SETTINGS[name] = (compile(tree,source,"exec"),x.sites,x.end)


for program_name in NAMES:
    compile_policy(program_name)


def chain(frame, boundary):
    parts = []
    while frame is not None:
        fn = frame.f_code.co_qualname
        parts.append(fn)
        if fn in boundary:
            break
        frame = frame.f_back
    if not frame:
        raise RuntimeError("Missing active caller")
    return list(reversed(parts))


def brief(val, depth=0):
    if isinstance(val, (tuple, list)):
        if depth > 1:
            return "×"+str(len(val))
        return [brief(v,depth+1) for v in val[:5]]
    if type(val) in (bool,str,int,float):
        return val
    return type(val).__name__


class Capture:
    """Monitor returns in the unmodified judge and environment implementations."""
    active = None

    def __init__(self):
        monitor = sys.monitoring
        slot = 4
        monitor.use_tool_id(slot, "RGB gauges")
        monitor.register_callback(slot, monitor.events.PY_RETURN, self.returned)
        game = JUDGE["Game"]
        ac = acrobot.AcrobotEnv
        for fn in (JUDGE["make"], game.__init__, ac.reset, game.image, JUDGE["render"], game.step, TimeLimit.step,
                   ac.step, ac._dsdt, acrobot.rk4, ac._terminal):
            monitor.set_local_events(slot,fn.__code__,monitor.events.PY_RETURN)

    def returned(self, code, off, val):
        out = self.active
        if out is None:
            return
        f = sys._getframe(1)
        name = code.co_qualname
        if name in ("Game.image","render"):
            result = positions(val)
        elif name == "AcrobotEnv.reset":
            result = val[0].tolist()
        elif name in ("make","Game.__init__","Game.step"):
            obj = val if name=="make" else f.f_locals["self"]
            result = [obj.steps, obj.status, obj.score]
        elif name == "AcrobotEnv._dsdt":
            result = [float(x) for x in val[:4]]
        elif name == "rk4":
            result = val.tolist()
        elif name == "AcrobotEnv._terminal":
            result = bool(val)
        elif name == "TimeLimit.step":
            env = f.f_locals["self"]
            result = [env._elapsed_steps,env._max_episode_steps,bool(val[3])]
        else:
            result = [float(f.f_locals["torque"]),float(val[1]),bool(val[2])]
        stack = chain(f,("make","Game.image","Game.step"))
        out.append(dict(path=stack,line=f.f_lineno,file=code.co_filename.removeprefix("/gym.zip/"),data=result))

    def observe(self, fn, *args):
        out = []
        self.active = out
        try:
            response = fn(*args)
        finally:
            self.active = None
        return response, out


monitor = Capture()


def freeze(array):
    if isinstance(array,(tuple,list)):
        return tuple(array)
    return array


class Player:
    def __init__(self, name, seed):
        self.name = name
        self.filename = name+".py"
        self.seed = seed
        self.count = 0
        self.edits = STOPS[name]
        code, self.sites, self.end_line = SETTINGS[name]
        ns = {"__mark": self.mark,"__gate": self.gate,"__sample":self.sample}
        exec(code, ns)
        self.run_policy = ns["decide"]
        self.game, self.setup = monitor.observe(arena,seed)
        self.digest = sha256()
        self.committed = True
        self.answer = None
        self.trail = [state(self.game)[:2]]

    def sample(self, i, result):
        record = self.aggregate[i]
        if record is None:
            owner, target, line = self.sites[i]
            route = chain(sys._getframe(1),("decide",))
            if route[-1] != owner and "<genexpr>" not in route[-1]:
                raise RuntimeError("Helper owner changed")
            if target!="if":
                route.append(target)
            record = self.aggregate[i] = dict(path=route,target=target,line=line,file=self.filename,n=0,at=len(self.events),order=self.entered)
            self.entered += 1
            if target == "if":
                record["yes"] = 0
            else:
                record["data"] = brief(result)
        record["n"] += 1
        if record["target"] == "if" and result:
            record["yes"] += 1
        return result

    def gate(self, line, condition):
        yield self.record(STOPS[self.name][line],line,chain(sys._getframe(1),("decide",)),[bool(condition)])
        return condition

    def mark(self, line):
        f = sys._getframe(1)
        kind, *keys = self.edits[line].split()
        loc = f.f_locals
        data = [loc[k] if k in loc else f.f_globals[k] for k in keys]
        if kind == "tick":
            row = len(data[1])-1
            data = [row, self.ticks[row], data[1][-1]]
        elif kind == "layer":
            data = [len(data[0]),len(data[0][0][1])]
        elif kind == "beam":
            arr, horizon = data
            data = [arr[0][1],arr[0][0],len(arr),horizon]
        elif kind in ("refine","estimate") and len(data)>1:
            data = [data[:4],*data[4:]]
        elif self.name=="B1_2" and kind=="state":
            data = [data[0][0]]
        return self.record(kind,line,chain(f,("decide",)),[freeze(x) for x in data])

    def record(self, phase, line, path, data, filename=None):
        event = dict(phase=phase,line=line,path=path,data=data,file=filename or self.filename)
        self.events.append(event)
        return event

    def begin(self):
        if self.game.status != "playing" or not self.committed:
            raise RuntimeError("Unexpected image boundary")
        self.events = []
        self.entered = 0
        self.aggregate = [None]*len(self.sites)
        self.answer = None
        self.committed = False
        self.frame, self.image_calls = monitor.observe(self.game.image)
        self.ticks = positions(self.frame)
        self.physics = []
        self.generator = self.run_policy(self.frame)
        op = self.image_calls[0]
        return self.record("input",op["line"],op["path"],self.ticks,op["file"])

    def commit(self):
        if self.answer is None or self.committed:
            raise RuntimeError("No command to apply")
        add_hash(self.digest,self.frame,self.answer)
        _, self.physics = monitor.observe(self.game.step,self.answer[0])
        self.committed = True
        self.count += 1
        self.trail.append(state(self.game)[:2])
        self.trail = self.trail[-18:]
        if self.count != self.game.steps:
            raise RuntimeError("Physics count differs")
        op = self.physics[-1]
        return self.record("apply",op["line"],op["path"],[self.answer[0]-1,self.count,self.game.status],op["file"])

    def next(self):
        if self.committed:
            return self.begin()
        if self.answer is not None:
            return self.commit()
        try:
            return next(self.generator)
        except StopIteration as end:
            self.answer = end.value
            return self.record("decide",self.end_line,["decide"],list(self.answer))

    def finish_decision(self):
        if self.committed:
            self.begin()
        while self.answer is None:
            self.next()

    def packet(self):
        return dict(name=self.name,steps=self.count,status=self.game.status,score=self.game.score,answer=self.answer,
                    applied=self.committed,events=self.events,helpers=sorted((r for r in self.aggregate if r), key=lambda r:r['order']),
                    setup=self.setup if not self.count else [],image=self.image_calls,physics=self.physics,
                    state=state(self.game),trail=self.trail,resetULP=self.game.reset_ulp,
                    digest=self.digest.hexdigest() if self.game.status!="playing" else None,
                    rgb=base64.b64encode(self.frame).decode("ascii"),ticks=self.ticks)


class Race:
    def __init__(self, name, seed):
        if name not in NAMES or seed not in CASES:
            raise ValueError("Unknown program or start")
        self.seed = seed
        self.kind, self.fingerprint = CASES[seed][:2]
        self.focus = name
        self.lanes = {key:Player(key,seed) for key in NAMES if key[1:]==name[1:]}
        for lane in self.lanes.values():
            lane.begin()
        if len({lane.frame for lane in self.lanes.values()}) != 1:
            raise RuntimeError("Different initial RGB")
        self.done = False

    def pick(self, name):
        if name not in self.lanes:
            raise ValueError("Invalid lane")
        self.focus = name

    def advance(self, kind):
        live = [x for x in self.lanes.values() if x.game.status=="playing"]
        if not live:
            return
        primary = self.lanes[self.focus]
        if primary not in live:
            primary = live[0]
            self.focus = primary.name
        if kind=="call" and (primary.committed or primary.answer is None):
            primary.next()
            return
        for x in live:
            x.finish_decision()
        for x in live:
            x.commit()
        self.done = all(x.game.status != "playing" for x in live)

    def packet(self):
        return dict(focus=self.focus, seed=self.seed, kind=self.kind, done=self.done,
                    fingerprint=self.fingerprint, lanes=[x.packet() for x in self.lanes.values()])


race = None


def request(value):
    global race
    cmd = json.loads(value)
    task = cmd["kind"]
    if task == "sources":
        out = dict(versions=VER, starts=[[key, value[0]] for key, value in CASES.items()], files=PY_FILES)
    else:
        if task=="reset":
            race = Race(cmd["name"],cmd["seed"])
        elif task=="select":
            race.pick(cmd["name"])
        elif task in ("call","step","finish"):
            for _ in range(8 if task=="finish" else 1):
                if race.done:
                    break
                race.advance(task)
        else:
            raise ValueError("Unknown request")
        out = race.packet()
    return json.dumps(out, ensure_ascii=False, allow_nan=False, separators=(",",":"))
