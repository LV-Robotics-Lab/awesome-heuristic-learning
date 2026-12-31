"""Yield at completed Python statements without changing the controller arithmetic."""
# For semicolon-separated lines, choose the last statement actually run on
# that branch. The sensor, policy, motor and physics clocks remain separate.
STOPS = {
    ('run.py', 'one'): {
        22: 'result, _out',
    },
    ('exam/kao2.py', 'ju'): {
        23: 'start, d.qpos, p',
        24: 'settle, d.time, d.qpos, d.ctrl',
        27: 'setup, nd, mass, ip, idir, tb, gaps, glen, sgn',
        36: 'sample, t, last["q"][0], last["gyro"][2]',
        37: 'lost, t, age',
        39: 'queue, i, i+nd, len(buf), bool(pol.ruan)',
        40: 'begin, i0, i0*DT',
        44: 'accept, i, tgt, bool(soft)',
        46: 'pd, tau, TR[-1], VR[-1], bool(soft)',
        47: 'motor, d.ctrl, lim',
        48: 'clear, t',
        49: 'shove, t, d.xfrc_applied[b]',
        50: 'twist, t, d.xfrc_applied[b]',
        51: 'physics, d.time, d.qpos, d.qvel[:3], d.xfrc_applied[b]',
        53: 'contact, i, X[-1], TI[-1], TO[-1], [int(n in o) for n in feet], i0',
    },
    ('exam/kao2.py', 'judge'): {
        66: 'limits, r, ev.copy()',
        69: 'travel, f[b], np.abs(s[a:]).max(), a, b, h',
        74: 'still, t.max(), ty.max(), bool(mv.any()), len(t)',
        76: 'motion, r, ev.copy()',
    },
    ('exam/kao2.py', 'baohu'): {
        88: 'protect, chi, k, int(on[0]) if len(on) else None',
        97: 'safe, _out, V[-250:].max(), X[-1,3], TI[k:].max()',
    },
    ('exam/fang3.py','one'): {
        16: 'start, d.qpos, dict(chaoxiang=y)',
        18: 'settle, d.time, d.qpos, d.ctrl[X_]',
        19: 'clocks, r1*TK, r2*TK, r3*TK, dt',
        21: 'packet, k*TK, msg[X_[0]], msg[ig+2]',
        23: 'write, t, iz',
        24: 'sdk, k*TK, d.ctrl[X_], bool(p.ruan)',
        26: 'physics, d.time, d.qpos, d.qvel[:3], d.xfrc_applied[b]',
        27: 'record, i, A[0][-1], A[1][-1], A[4][-1], [int(n in o) for n in feet], i0, A[2][-1], A[3][-1]',
        28: 'begin, i0, i0*dt',
    },
    ('zou4.py','step'): {
        63: 'read, q, o["dq"], o["gyro"], o["acc"], o["age"], v, s.mo, s.rp',
        64: 'limp, _out, s.mo, o["age"], s.rp',
        67: 'tilt, s.rp, gy',
        71: 'bias, s.np, s.bias',
        72: 'rise, s.k',
        73: 'standing, s.mo',
        77: 'weigh, s.n, s.f, s.w, s.c',
        78: 'walk, s.mo, s.ph',
        80: 'gait, s.mo, s.ph, r, v',
        85: 'aim, go, aim, wz, s.iv, s.yaw, s.y',
        86: 'feet, p, f, st',
        89: 'inverse, q1, ff, B',
        93: 'braked, s.mo, s.k, s.ta',
        95: 'stand, s.k, s.zy',
        99: 'predict, s.v, ok',
        101: 'velocity, s.v, e, b',
        102: 'assist, g, load, s.w',
        104: 'target, _out, s.mo',
    },
}

NESTED = {
    ('run.py', 'one'): {'kao2.ju', 'fang3.one'},
    ('exam/kao2.py', 'ju'): {'pol.step', 'judge', 'baohu'},
    ('exam/fang3.py', 'one'): {'p.step', 'kao2.judge'},
}


def instrument(tree, path):
    class Pause(ast.NodeTransformer):
        def visit_FunctionDef(self, node):
            key = (path, node.name)
            if key not in STOPS:
                return node
            # No target function here contains another named function.
            self.children = NESTED.get(key, ())
            self.places = {}
            for number, expression in STOPS[key].items():
                hits = [x for x in ast.walk(node) if isinstance(x, ast.stmt) and x.lineno == number]
                # fang3: record the six measurements after the complete zip loop.
                pos = min if (path == 'exam/fang3.py' and number == 27) else max
                selected = pos(hits, key=lambda x: x.col_offset)
                self.places[selected] = expression
            out = super().generic_visit(node)
            assert not self.places
            return out

        def visit_Call(self, node):
            self.generic_visit(node)
            if getattr(self, 'children', None) and ast.unparse(node.func) in self.children:
                return ast.copy_location(ast.YieldFrom(value=node), node)
            return node

        def generic_visit(self, node):
            out = super().generic_visit(node)
            if node not in getattr(self, 'places', {}):
                return out
            label, values = self.places.pop(node).split(', ', 1)
            pause = ast.parse(f"yield _stop({node.lineno}, '{label}', {values})").body[0]
            ast.increment_lineno(pause, node.lineno-1)
            if label == 'clear':
                # Show release of a shove only when a load was present.
                pause = ast.copy_location(ast.If(test=ast.parse('_had_load()', mode='eval').body,
                                                 body=[pause], orelse=[]), node)
            if isinstance(node, ast.Return):
                assign = ast.copy_location(ast.Assign(
                    targets=[ast.Name(id='_out', ctx=ast.Store())], value=node.value), node)
                node.value = ast.Name(id='_out', ctx=ast.Load())
                return [assign, pause, node]
            return [out, pause]

    return ast.fix_missing_locations(Pause().visit(tree))


monitor = sys.monitoring
monitor.use_tool_id(monitor.PROFILER_ID, 'Go2 exam')
known = {}
calls = []
active = False
player = None


def route(frame):
    chain = []
    while frame:
        label = known.get(frame.f_code)
        if label:
            chain.append(label)
        frame = frame.f_back
    return ' › '.join(reversed(chain))


def entered(code, offset):
    if active:
        key = route(sys._getframe(1))
        if calls and calls[-1]['path'] == key:
            calls[-1]['n'] += 1
        else:
            calls.append(dict(path=key, n=1))


monitor.register_callback(monitor.PROFILER_ID, monitor.events.PY_START, entered)


def register(module):
    def add(fn, prefix):
        c = fn.__code__
        known[c] = prefix+c.co_qualname
        monitor.set_local_events(monitor.PROFILER_ID, c, monitor.events.PY_START)
    for obj in vars(module).values():
        if getattr(obj, '__module__', None) != module.__name__:
            continue
        prefix = module.__name__+'.' if module.__name__ != 'pol' else ''
        if inspect.isfunction(obj):
            add(obj, prefix)
        if inspect.isclass(obj):
            for f in vars(obj).values():
                if inspect.isfunction(f):
                    add(f, prefix)
    for fn in (mj_resetData, mj_step):
        add(fn, 'mujoco.')


def _stop(line, kind, *items):
    global cycle, stage, last_v, cut, hit, physical, first_stops
    boundary = False
    if kind in ('sample', 'lost'):
        cycle += 1
    if kind == 'read':
        if official:
            cycle += 1
        # Highlight each part of the first policy decision and changes to the
        # actual speed command. Substeps remain individually accessible.
        boundary = last_v != items[5]
        last_v = items[5]
        first_stops = cycle == 1
    if kind in ('sample','lost','packet'):
        lost = kind == 'lost'
        boundary = cut != lost
        cut = lost
    if kind in ('standing','walk','gait','braked','limp'):
        mode = items[1] if kind == 'limp' else items[0]
        if mode != stage:
            stage = mode
            boundary = True
    if kind in ('shove','twist') and not hit:
        boundary = hit = True
    if kind == 'physics':
        physical += 1
        if not any(items[3]):
            hit = False
    if kind in ('contact','record'):
        boundary = physical % (4 if official and dt == .005 else 10) == 0
        first_stops = False
    # Alternate the operation shown during continuous playback. Only events
    # actually reached can be a boundary. A solver tick is the fallback.
    if cycle > 1 and cycle % 5 == 0:
        focus = ('read','tilt','bias','rise','weigh','gait','aim','feet','inverse',
                 'predict','velocity','assist','target','pd','motor','physics')
        if kind == focus[(cycle//50) % len(focus)]:
            boundary = True
    if kind == 'settle':
        boundary = round(items[0]/dt) % (4 if dt == .005 else 10) == 0
    if kind in ('start','setup','clocks','begin','limits','travel','still','motion','protect','safe','result'):
        boundary = True
    group = cycle
    if kind == 'settle':
        group = 'S'+str(1+int(round(items[0]/dt)-1)//(4 if dt==.005 else 10))
    event = dict(pos=line, op=kind, items=items, cycle=group, owner=route(sys._getframe(1)),
                 calls=calls.copy(), cycleEnd=bool(boundary or first_stops))
    calls.clear()
    return event


BASE = '/walk/'
POLICY = BASE + 'zou4.py'
tests = ('main', 'push', 'sensor_dead', 'sensor_blink', 'topple', 'slip', 'official2', 'official5')
original_spec = importlib.util.spec_from_file_location


class PolicyLoader(importlib.machinery.SourceFileLoader):
    def get_code(self, fullname):
        return compiled['zou4.py', observed]

    def exec_module(self, module):
        module._stop = _stop
        super().exec_module(module)
        if observed:
            register(module)


def traced_spec(name, path, *args, **kwargs):
    if name == 'pol' and path == POLICY:
        return original_spec(name, path, loader=PolicyLoader(name, path))
    return original_spec(name, path, *args, **kwargs)


def install(text):
    global compiled
    files = json.loads(text)
    compiled = {}
    importlib.util.spec_from_file_location = traced_spec
    for path, source in files.items():
        if path == 'zou4_en.py':
            continue
        filename = BASE+path
        compiled[path, False] = compile(source, filename, 'exec')
        compiled[path, True] = compile(instrument(ast.parse(source, filename), path), filename, 'exec')
    return encode(dict(numpy=np.__version__, python=sys.version.split()[0], tests=tests))


def load_modules(seen):
    global observed
    observed = seen
    sys.path[:] = [p for p in sys.path if p not in ('/walk', '/walk/exam')]
    for path in ('exam/go2.py', 'exam/kao.py', 'exam/kao2.py', 'exam/kao3.py', 'exam/fang3.py', 'run.py'):
        name = os.path.basename(path)[:-3]
        m = sys.modules[name] = ModuleType(name)
        m.__file__ = BASE+path
        m._stop = _stop
        m._had_load = lambda: hit
        exec(compiled[path, seen], vars(m))
        if seen:
            register(m)
    return sys.modules['run']


def start(text, see=True):
    global active, player, cycle, stage, last_v, cut, hit, physical, first_stops, official, dt
    if player is not None:
        player.close()
        player = None
    active = False
    calls.clear()
    test, seed = json.loads(text)
    if test not in tests or type(seed) is not int or seed < 0 or seed > 4294967295:
        raise ValueError('Exam or seed out of range')
    official = test.startswith('official')
    dt = .005 if test == 'official5' else .002
    run = load_modules(see)
    cycle = physical = 0
    stage = '起'
    cut = hit = first_stops = False
    last_v = None
    active = see
    run.init(POLICY, test)
    ans = run.one((POLICY, test, seed))
    if see:
        player = ans
    else:
        return encode(ans)


def resume(limit, continuous):
    global active, player
    rows = []
    for _ in range(limit):
        event = next(player)
        # Freeze values at each stop. The next physical step may modify views.
        if event['op'] == 'result':
            event['last'] = event['cycleEnd'] = True
            assert next(player, None) is None
            active = False
            player = None
        rows.append(encode(event))
        if event.get('last') or (continuous and event['cycleEnd']):
            break
    return '[' + ','.join(rows) + ']'
