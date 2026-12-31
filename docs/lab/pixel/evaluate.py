"""Bridge the released evaluator to an actual Chipmunk world.

The release is installed in memory with its hashes checked. For interactive
work we add four suspension sites to run_worker, leaving every decision and
action statement in the evaluator and the entire policy bundle untouched.
"""
import ast
import json
from pathlib import Path
import base64
import sys

import cv2
import numpy as np
import scipy

sys.path[:0] = ["/pixel/claude_exploration_setup/push_t", "/pixel"]
import eval_pusht as evaluation
import pcp_runtime as rt

cv2.setNumThreads(1)


class Environment:
    """Gym PushT-v0, pixels_agent_pos only. Port of gym-pusht 0.1.5."""
    def __init__(self, physics):
        self.physics = physics

    def observe(self):
        state = np.frombuffer(self.physics.state().to_py(), np.float64).copy()
        pixels = np.frombuffer(self.physics.sensor().to_py(), np.uint8).reshape(96, 96, 3).copy()
        obs = {"pixels": pixels, "agent_pos": state[:2].copy()}
        # privileged() writes these fields only to the evaluator's log.
        info = {"block_pose": state[4:7], "pos_agent": state[:2], "is_success": False}
        return obs, info

    def reset(self, seed):
        rs = np.random.RandomState(seed=seed)
        self.physics.reset(rs.randint(50, 450), rs.randint(50, 450),
                           rs.randint(100, 400), rs.randint(100, 400),
                           rs.randn() * 2 * np.pi - np.pi)
        return self.observe()

    def step(self, action):
        coverage = self.physics.step(float(action[0]), float(action[1]))
        reward = np.clip(coverage / 0.95, 0.0, 1.0)
        terminated = coverage > 0.95
        obs, info = self.observe()
        info.update(coverage=coverage, is_success=terminated)
        return obs, reward, terminated, False, info


# Pause after reset, after validation of a full chunk, after the actual
# issue callback and after executing one target. These occur inside the
# evaluator's real loop, including its early stop and terminal hold path.
PAUSE = {71: "reset", 92: "chunk", 98: "issue", 109: "step"}


def interactive_worker():
    source = Path(evaluation.__file__)
    tree = ast.parse(source.read_text(), filename=str(source))
    run, = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "run_worker"]
    stops = set()

    class Pause(ast.NodeTransformer):
        def visit(self, node):
            result = super().visit(node)
            if not isinstance(node, ast.stmt):
                return result
            # Pause at the outer if. Its body may be skipped.
            line = node.lineno
            if line not in PAUSE:
                return result
            stops.add(line)
            pause = ast.parse("yield " + repr(PAUSE[line])).body[0]
            return [result, ast.increment_lineno(pause, node.end_lineno - 1)]

    Pause().visit(run)
    assert stops == set(PAUSE)
    scope = {}
    code = compile(ast.Module([run], []), str(source), "exec")
    exec(code, vars(evaluation), scope)
    return scope["run_worker"]


worker = interactive_worker()
versions = dict(python=sys.version.split()[0], numpy=np.__version__, scipy=scipy.__version__,
                opencv=cv2.__version__)


class Session:
    def __init__(self, physics, tracing=False):
        self.env = Environment(physics)
        evaluation.make_env = lambda task: self.env
        self.out = Path("/tmp/pcp")
        self.out.mkdir(exist_ok=True)
        self.cursor = None
        self.observer = None
        if tracing:
            from observe import Observer
            self.observer = Observer(self.env, rt)

    def reset(self, seed):
        if self.cursor is not None:
            self.cursor.close()
        self.seed = int(seed)
        self.output = self.out / f"episodes_{self.seed}.jsonl"
        self.output.unlink(missing_ok=True)
        self.job = ("pusht", "/pixel/sim_tasks/push_t/policy", [self.seed], str(self.out), set())
        self.cursor = worker(self.job)
        return self.advance()

    def advance(self):
        try:
            kind = next(self.cursor)
        except StopIteration as done:
            record, = done.value
            self.output.unlink(missing_ok=True)
            self.cursor = None
            if record["error"]:
                raise ValueError(record["error"])
            return json.dumps(dict(kind="end", issued=record["steps"], reward=record["max_reward"],
                                   success=record["success"]))
        here = self.cursor.gi_frame.f_locals
        policy = here["policy"]
        result = dict(kind=kind, issued=here.get("issued", 0))
        if self.observer is not None:
            if kind == "reset":
                self.observer.bind(policy)
                raw = policy.vision.Yu.astype("<f4", copy=False).tobytes()
                result["background"] = base64.b64encode(raw).decode("ascii")
            result["events"] = self.observer.drain()
        if kind == "chunk":
            result.update(targets=here["chunk"].tolist(), debug=here["dbg"])
        elif kind == "issue":
            result.update(target=here["row"].tolist(), terminal=here["terminal"],
                          callbacks=policy.n_issued, plan_index=policy.plan_k,
                          predicted=None if policy.block_pred is None else policy.block_pred.tolist())
        elif kind == "step":
            result.update(reward=float(here["reward"]), best=here["rec"]["max_reward"],
                          coverage=here["info"]["coverage"], success=here["term"])
        return json.dumps(result)


json.dumps(versions)
