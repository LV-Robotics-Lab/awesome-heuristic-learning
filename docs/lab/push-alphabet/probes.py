"""Capture source stops without changing the planner, simulation state or validation."""
import ast
from collections import Counter
from pyodide.ffi import run_sync
from importlib.machinery import PathFinder
import json
import sys

# Map the first line of a statement to the instant just AFTER it executes.
# For the return we instead stop right before returning the completed result.
STOPS = {
    "preview.py": {148:"layout", 157:"rest", 165:"check", 184:"score"},
    "bimanual_rss.py": {930:"assign", 1015:"sense", 1056:"reuse", 1066:"action",
                        1101:"guard", 1159:"feedback", 1210:"observe", 1267:"coverage"},
    "mpc_letter.py": {548:"candidates", 568:"rank", 586:"plan", 595:"retry"},
    "twin_world.py": {177:"send",117:"frame"},
}
WATCH = {"preview","run","run_bimanual","act","_plan","_prescreen","_feasible",
         "_rollouts","_rollout","control_step","_guard","step_frames","after_step",
         "move","_robot_stream_dual","_sim_get_push_state","_robot_solve_ik","hold","_split"}
calls = Counter()
live = None


def path(frame):
    parts = []
    while frame:
        code = frame.f_code
        name = code.co_qualname if code.co_name=="__call__" else code.co_name
        if name == 'preview':
            parts.append(name)
            break
        if not name.startswith('<') and code.co_filename.startswith(('/original/', '/mujoco.py')):
            parts.append(name)
        frame = frame.f_back
    return ' › '.join(reversed(parts))


def entered(n=1):
    calls[path(sys._getframe(1))] += n


class Hooks(ast.NodeTransformer):
    def __init__(self, filename):
        self.markers = STOPS.get(filename, {})

    def generic_visit(self, node):
        super().generic_visit(node)
        if isinstance(node, ast.FunctionDef) and node.name in WATCH:
            instruction = ast.parse('_pa_entered()').body[0]
            node.body.insert(int(ast.get_docstring(node) is not None),ast.increment_lineno(instruction, node.lineno-1))
        if isinstance(node, ast.stmt) and node.lineno in self.markers:
            marker = self.markers[node.lineno]
            instruction = ast.parse(f'_pa_stop({marker!r})').body[0]
            ast.increment_lineno(instruction, node.lineno-1)
            return [instruction,node] if marker in ("score","send") else [node,instruction]
        return node


class Loader:
    @staticmethod
    def find_spec(name, folder, target=None):
        if name not in ("push_alphabet.preview","push_alphabet.twin_world","push_phrase_bimanual",
                        "bimanual_rss","pushmpc.multi_twin","pushmpc.mpc_letter","pushmpc.planner"):
            return
        spec = PathFinder.find_spec(name, folder)
        spec.loader = Loader()
        return spec

    @staticmethod
    def create_module(spec):
        return None

    @staticmethod
    def exec_module(mod):
        file = mod.__file__
        with open(file, encoding='utf-8') as f:
            code = ast.parse(f.read(), file)
        tree = Hooks(file.split('/')[-1]).visit(code)
        mod._pa_entered, mod._pa_stop = entered, stop
        exec(compile(ast.fix_missing_locations(tree), file, 'exec'), mod.__dict__)


def stop(key):
    frame = sys._getframe(1)
    live.emit(key, frame)


def scalar(x):
    if hasattr(x,'tolist'):
        return x.tolist()
    return float(x)


class Trace:
    def __init__(self, output):
        global live
        live = self
        self.output = output
        self.cycle = 1
        self.turn = 0
        self.arms = ['','']
        self.active = ['','']
        self.placed = [0,0]
        self.group = 0
        self.trials = 0
        calls.clear()

    def snapshot(self, tick):
        w = self.world
        return dict(t=tick,b=w.data.qpos.copy(),hands=[w.tip(0),w.tip(1)],speeds=w.speeds())

    def emit(self, key, frame):
        loc = frame.f_locals
        value = None
        update = dict()
        if key == 'layout':
            ws = loc['ws']
            self.world = loc['world']
            self.goals = [[x,y+loc['rig_y'],a] for x,y,a in ws.goals]
            outlines = {k:[list(r.coords) for r in [poly.exterior,*poly.interiors]] for k,poly in ws.foot.items()}
            update['geometry'] = dict(word=ws.word, tags=ws.tags, goals=self.goals,
                                      shapes=outlines,thickness=ws.thickness,inks=ws.inks)
            value = [ws.word,ws.row_length_m]
        elif key == 'assign':
            self.shared = loc['shared']
            value = [[loc['letters'][i] for i in loc['mine'][a]] for a in loc['arms']]
        elif key == 'sense':
            self.turn = loc['steps']
            self.group = 0
            self.cycle += 1
            value = [loc['agents'][a] for a in loc['arms']]
        elif key == 'reuse':
            value = [len(loc['acts']),len(loc['live_now'])]
        elif key in ('action','observe'):
            a = loc['a']
            ctl = loc['ctls'][a]
            phase = ctl.phase() or '—'
            target = self.world.tags[int(ctl.cur[1])].upper() if ctl.cur else ''
            if key == 'action' and (self.arms[a] != phase or self.active[a] != target):
                update['yieldFrame'] = True
            if key == 'observe' and len(ctl.placed_goal) != self.placed[a]:
                update['yieldFrame'] = True
                self.placed[a] = len(ctl.placed_goal)
            self.arms[a] = phase
            self.active[a] = target
            value = [a,phase,loc['sps'][a]] if key=='action' else [a,len(ctl.placed_goal)]
        elif key == 'candidates':
            value = [len(loc['feas']),len(loc['cands']),loc['lead']]
            update['options'] = [self.shared.to_rss(f[6]) for f in loc['cands']]
            self.trials += len(loc['cands'])
        elif key == 'rank':
            value = [len(loc['results']),loc['results'][0][0] if loc['results'] else None]
        elif key == 'plan':
            value = [loc['i'],loc['self'].plan_steps,loc['score']]
            update['options'] = [self.shared.to_rss(loc['pre'])]
        elif key == 'retry':
            value = loc['self'].phase
        elif key == 'guard':
            value = [loc['a'],bool(loc['hit'])]
        elif key == 'send':
            value = [loc['frames'][-1].get(a) for a in (0,1)]
        elif key == 'frame':
            # Stop at the final mj_step of each actual command frame. Time
            # is incremented on the following line outside the substep loop.
            n = frame.f_globals['SUBSTEPS_PER_FRAME']
            if loc['k'] != n:
                return
            value = loc['self'].time + n*frame.f_globals['SUB_DT']
            self.group += 1
        elif key == 'feedback':
            value = loc['poses_after'][:,:2]
        elif key == 'coverage':
            value = [loc['placed'],len(loc['covs'])]
        elif key == 'rest':
            value = loc['world'].time
        elif key == 'check':
            value = [loc['ch'],loc['dx'],loc['dy'],loc['speeds'][loc['k']],bool(loc['within'])]
        elif key == 'score':
            result=loc['result']
            if result['error']:
                raise RuntimeError(result['error'])
            value = [result['n_placed'],result['n_letters']]
            update['result'] = result
        if key in ('layout','frame'):
            update['frame'] = self.snapshot(value if key=='frame' else self.world.time)
        end = key=='score' or (key=='frame' and self.group % 3 == 0)
        if key in ('layout','assign','candidates','plan','check'):
            update['yieldFrame']=True
        event = dict(marker=key,source=frame.f_code.co_filename.split('/')[-1],line=frame.f_lineno,
                     cycle=self.cycle,turn=self.turn,cycleEnd=end,last=key=='score',
                     owner=path(frame),calls=[dict(path=p,n=n) for p,n in calls.items()],
                     arms=self.arms,active=self.active,trials=self.trials,v=value,**update)
        gate = self.output(json.dumps(event,default=scalar,separators=(',',':')))
        if gate is not None:
            run_sync(gate)
        calls.clear()
        if self.group>=15 and key=='frame':
            self.cycle+=1
            self.group=0
