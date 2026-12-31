"""Observer for the pinned HCU sources. The source files are mounted read-only
by convention. Replace only the worker's JSON pipe with the browser bridge.
"""
import ast
import base64
import hashlib
import json
import sys
from pathlib import Path

from PIL import __version__ as pillow

ROOT = Path('/hcu')
sys.path.insert(0, str(ROOT))
import cases
import policy_worker as driver

PLAN = json.loads((ROOT / 'evidence/holdout/plan.json').read_text())
TRIALS = {spec['seed']: spec for spec in PLAN}
assert len(PLAN) == len(TRIALS) == 96
VIEW = next(ast.literal_eval(node.value) for node in
            ast.parse((ROOT / 'browser.py').read_text()).body
            if isinstance(node, ast.Assign) and node.targets[0].id == 'VIEW')
FILES = {
    '02': 'evidence/02/policy.py',
    '03': 'evidence/03/policy.py',
    'frozen': 'evidence/policy.py',
}


def describe():
    return json.dumps(dict(plan=PLAN, view=VIEW, python=sys.version.split()[0], pillow=pillow))


class Stop(BaseException):
    pass


def simple(value):
    if isinstance(value, dict) and 'ref' in value:
        return {k: value[k] for k in ('ref', 'role', 'name', 'value')}
    return value


def function(frame):
    file, name = frame.f_code.co_filename, frame.f_code.co_name
    if file == 'policy.py' and name in ('act', 'tap_color', 'find', 'norm', 'field'):
        return name
    if file == driver.__file__:
        if name in ('view', 'click', 'fill', 'select', 'wait', 'canvas', 'tap'):
            return 'UI.' + name
        if name == 'load':
            return name
    if file == cases.__file__ and name in ('grade', 'make_case'):
        return name
    return ''


def path(frame):
    names = []
    while frame and frame.f_code.co_filename in ('policy.py', driver.__file__, cases.__file__):
        name = function(frame)
        if name:
            names.append(name)
        frame = frame.f_back
    return ' › '.join(reversed(names))


def context(frame):
    # Only the locals of the active policy frame are projected. The page
    # configuration and answer key are never arguments to the controller.
    snapshot = {}
    while frame and frame.f_code.co_filename == 'policy.py':
        opts = frame.f_locals
        if frame.f_code.co_name == 'act':
            for k in ('oid', 'phase', 'searched', 'typed', 'opened', 'picked', 'update',
                      'waits', 'current', 'last_month', 'delta', 'title', 'priority', 'record'):
                if k in opts:
                    snapshot[k] = simple(opts[k])
            if 'target' in opts and isinstance(opts['target'], int):
                snapshot['target'] = opts['target']
            if 'active' in opts:
                snapshot['enabled'] = [c['ref'] for c in opts['active']]
        frame = frame.f_back
    return snapshot


class Trace:
    def __init__(self, file, source):
        self.file = file
        self.pixel_loop = next(i for i, line in enumerate(source.splitlines(), 1)
                               if line.strip().startswith('for y in range(h)'))
        self.calls, self.checks, self.lines = [], [], []
        self.position = {}
        self.scan = {}
        self.last = {}
        self.target = None

    def __call__(self, frame, event, arg):
        if event != 'call':
            return
        name = function(frame)
        if not name:
            return
        owner = path(frame)
        if self.calls and self.calls[-1]['path'] == owner:
            self.calls[-1]['n'] += 1
        else:
            self.calls.append(dict(path=owner, n=1))
        if name in ('act', 'tap_color', 'grade', 'make_case'):
            return self.watch
        if name in ('find', 'field', 'UI.canvas'):
            frame.f_trace_lines = False
            return self.helper

    def helper(self, frame, event, arg):
        if event == 'return':
            if function(frame) == 'UI.canvas' and arg is not None:
                self.scan.update(size=arg.size, rgbSHA256=hashlib.sha256(arg.tobytes()).hexdigest())
            else:
                self.checks.append(dict(
                    at=frame.f_back.f_lineno, name=frame.f_code.co_name,
                    pattern=frame.f_locals.get('pattern', ''), result=simple(arg)))
        return self.helper

    def watch(self, frame, event, arg):
        name = frame.f_code.co_name
        if event == 'line':
            if not self.lines or self.lines[-1] != frame.f_lineno:
                self.lines.append(frame.f_lineno)
            # Avoid one trace callback per pixel. The actual loop still runs.
            # Its winning length/side and coordinate come directly from locals.
            if name == 'tap_color' and frame.f_lineno == self.pixel_loop:
                frame.f_trace_lines = False
        elif event == 'return':
            self.position[name] = frame.f_lineno
            if name == 'tap_color':
                self.pixels(frame)
            elif name == 'act':
                self.last = context(frame)
            elif name == 'grade':
                self.target = frame.f_locals.get('target')
        return self.watch

    def pixels(self, frame):
        local = frame.f_locals
        if 'best' in local:
            self.scan.update(best=local['best'], point=local.get('point'),
                             rgb=local.get('rgb', local.get('target')))

    def take(self, op, owner, pos, **data):
        packet = dict(op=op, owner=owner, pos=pos, calls=self.calls, checks=self.checks,
                      lines=self.lines, file='cases.py' if op in ('mount', 'grade') else self.file,
                      scan=dict(self.scan), **data)
        self.calls, self.checks, self.lines = [], [], []
        return packet


class Trial:
    def __init__(self, seed, stage, history):
        self.spec = TRIALS[seed]
        self.file = FILES[stage]
        self.source = (ROOT / self.file).read_text()
        self.trace = Trace(self.file, self.source)
        self.history = json.loads(history) if history is not None else None
        self.index = 0
        self.count = 0
        self.packet = None

    def exchange(self, packet):
        if self.history is not None:
            # Engines without JSPI must repeat the deterministic Python
            # prefix. Check every request and reuse only this run's own
            # responses, never repeat a write to the page.
            if self.index == len(self.history):
                self.packet = packet
                raise Stop
            record = self.history[self.index]
            assert record['op'] == packet['op'] and record['args'] == packet.get('args', [])
            self.index += 1
            return record['value']
        import js
        from pyodide.ffi import run_sync
        msg = json.loads(run_sync(js.hcuGate(json.dumps(packet, ensure_ascii=False))))
        if msg.get('cancel'):
            raise Stop
        return msg['value']

    def request(self, op, *args):
        if self.count >= 70:
            raise RuntimeError('70 operations exceeded')
        self.count += 1
        method = sys._getframe(1)
        caller = method.f_back
        if caller.f_code.co_name == 'tap_color':
            self.trace.pixels(caller)
        return self.exchange(self.trace.take(
            op, path(method), caller.f_lineno, args=list(args), action=self.count, local=context(caller)))

    def execute(self):
        trace = self.trace
        task, config = cases.make_case(**self.spec)
        self.exchange(trace.take('mount', 'make_case', trace.position['make_case'],
                                 task=task, config=config, spec=self.spec, action=0))
        act = driver.load(self.source)
        answer = act(driver.UI(), json.loads(json.dumps(task)))
        result = self.exchange(trace.take('finish', 'act', trace.position['act'], action=self.count,
                                          answer=answer, local=trace.last))
        files = [base64.b64decode(item, validate=True) for item in result['files']]
        error = cases.grade(task, config, answer, result['events'], files)
        return trace.take('grade', 'grade', trace.position['grade'], action=self.count,
                          target=trace.target, answer=answer, events=result['events'], error=error,
                          downloads=[f.decode('utf-8-sig', 'replace') for f in files], last=True)


def run_case(seed, stage, history=None):
    trial = Trial(seed, stage, history)
    old_trace, old_request = sys.gettrace(), driver.request
    try:
        driver.request = trial.request
        sys.settrace(trial.trace)
        packet = trial.execute()
    except Stop:
        packet = trial.packet
    finally:
        sys.settrace(old_trace)
        driver.request = old_request
    return json.dumps(packet, ensure_ascii=False)
