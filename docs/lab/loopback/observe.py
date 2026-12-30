"""Insert suspension points into the fixed, reviewed v1.1.0 Python functions.

Expressions are retained. A yielded return value or branch test is evaluated
once, then reused. No rewriting is performed on text supplied by a visitor.
"""

import ast
from collections import namedtuple
import sys

Reading = namedtuple("Reading", "point value frame owner detail")
ACT = {"thr, trq", "act", "ux, uy", "u_act"}
MOVES = {"vx", "vy", "x_pos", "y_pos", "y_alt", "vel", "theta", "omega"}
ACTIONS = {"selected", "eff_thrust", "thrust", "du", "ax", "ay"}
REWARDS = {"step_rewards", "reward_sum", "ep_sum"}
TESTED = {"wind", "health", "drift", "rho", "raw_px", "px", "obs", "wall_factor", "target_y",
          "d_haz", "d_goal", "err", "crash_pen", "haz_pen", "touchdown", "ep_score",
          "final_speed", "raw_progress"}
FUNC = ("anchor_h0", "delta", "predict_raw")
SEPARATOR = " › "


def callers(frame):
    """Read Python frame identities at the instant the statement completes."""
    names = []
    while frame and "__lb_observe__" in frame.f_globals:
        names.append(frame.f_code.co_name)
        frame = frame.f_back
    return list(reversed(names))


def _reading(point, value):
    frame = sys._getframe(1)
    owner = SEPARATOR.join(callers(frame))
    # Do not retain live frames across Python/JavaScript resumes.
    state = dict(frame.f_locals) if frame.f_code.co_name.startswith("_eval_") else None
    detail = {}
    if frame.f_code.co_name == "predict_raw":
        local = frame.f_locals
        if "coord" in local and "dvec" in local:
            index = local["coord"]
            detail = {"coord": index, "weight": local["weight"], "element": local["dvec"][index],
                      "terms": tuple(local["terms"])}
    return Reading(point, value, state, owner, detail)


def expression(code):
    return ast.parse(code, mode="eval").body


def compact(source):
    return " ".join(line.strip() for line in source.strip().splitlines())


class Observe(ast.NodeTransformer):
    """Attach a source range and a result to each selected Python statement."""

    def __init__(self, path, rows, *, main, environment):
        self.path = path
        self.rows = rows
        self.text = path.read_text(encoding="utf-8")
        self.lines = self.text.splitlines()
        self.main = main
        self.environment = environment
        self.fn = ""
        self.in_loop = False

    def location(self, node, key, expr):
        label = compact("\n".join(self.lines[node.lineno - 1:node.end_lineno]))
        end = node.end_lineno
        if isinstance(node, ast.If):
            end = node.body[0].lineno - 1
            label = compact("\n".join(self.lines[node.lineno - 1:end]))
        index = len(self.rows)
        self.rows.append(dict(key=key, fn=self.fn, line=node.lineno,
                              end=end,
                              file=self.path.name, code=label))
        return ast.Expr(ast.Yield(ast.Call(
            expression("__lb_observe__"), [ast.Constant(index), expr], []
        )))

    def visit_FunctionDef(self, node):
        prior = self.fn
        self.fn = node.name
        if node.name in FUNC or self.environment or node.name.startswith("_build_"):
            self.generic_visit(node)
        self.fn = prior
        return node

    def visit_For(self, node):
        if self.environment and ast.unparse(node.target) == "step_idx":
            self.in_loop = True
            self.generic_visit(node)
            self.in_loop = False
            # Initial physical state only, before any samples or policy calls.
            init = ast.parse("yield __lb_observe__(-1, None)").body[0]
            return [init, node]
        return self.generic_visit(node)

    def visit_If(self, node):
        condition = "test"
        if self.environment:
            expr = ast.unparse(node.test)
            if expr.startswith("step_idx > 0"):
                condition = "sticky"
            elif expr == "rounding_jitter":
                condition = "quantize"
            elif expr.startswith("abs(theta)") or expr.startswith("d_haz <"):
                condition = "risk"
            else:
                return self.generic_visit(node)
        elif self.fn not in ("anchor_h0", "delta"):
            return self.generic_visit(node)
        save = ast.Assign([ast.Name("_lb_test", ast.Store())], node.test)
        node.test = expression("_lb_test")
        wait = self.location(node, condition, expression("_lb_test"))
        self.generic_visit(node)
        return [save, wait, node]

    def visit_Call(self, node):
        self.generic_visit(node)
        # The unmodified second controller drives its own simulator in lockstep.
        if self.main and isinstance(node.func, ast.Name) and node.func.id in {
            "anchor_h0", "fn", "policy_fn"
        }:
            return ast.YieldFrom(node)
        return node

    def visit_Assign(self, node):
        name = ast.unparse(node.targets[0])
        if isinstance(node.targets[0], ast.Tuple):
            name = name[1:-1]
        if self.environment:
            self.generic_visit(node)
            if not self.in_loop and name not in {"touchdown", "ep_score", "final_speed", "raw_progress"}:
                return node
            key = name
            if name in ACT:
                key = "reuse" if "prev_" in ast.unparse(node.value) else "apply"
            elif name not in TESTED | MOVES | ACTIONS:
                return node
        elif self.fn == "predict_raw" and name == "weighted":
            # 'yield from' inside a comprehension is invalid. Expand only its
            # single for-clause, preserving expression ASTs and call order.
            comp = node.value
            assert isinstance(comp, ast.ListComp) and len(comp.generators) == 1
            gen = comp.generators[0]
            assert not gen.ifs and not gen.is_async
            body = ast.Expr(ast.Call(expression("weighted.append"), [self.visit(comp.elt)], []))
            loop = ast.For(gen.target, gen.iter, [body], [])
            node.value = expression("[]")
            # Only one of the static and observation-routed paths is reachable.
            if node.lineno in self.inactive_lines:
                return [node, loop]
            return [node, loop, self.location(node, name, expression(name))]
        elif self.fn == "predict_raw":
            self.generic_visit(node)
            if name not in ("base", "dyn_w", "total", "prod") or node.lineno in self.inactive_lines:
                return node
            key = name
        elif self.fn in ("anchor_h0", "delta"):
            self.generic_visit(node)
            key = "component"
        else:
            return node
        return [node, self.location(node, key, expression(name))]

    def visit_AugAssign(self, node):
        name = ast.unparse(node.target)
        if not self.environment or name not in REWARDS | {"haz_pen", "crash_pen"}:
            return node
        return [node, self.location(node, name, expression(name))]

    def visit_Return(self, node):
        if self.environment:
            key = "score"
        elif self.fn in FUNC:
            key = self.fn
            if key == "predict_raw" and node.lineno in self.inactive_lines:
                return node
        else:
            return node
        save = ast.Assign([ast.Name("_lb_value", ast.Store())], node.value)
        return [save, self.location(node, key, expression("_lb_value")),
                ast.Return(expression("_lb_value"))]

    def compile(self, scope, target=None):
        source = ast.parse(self.text, str(self.path))
        # The files are fixed and verified. Determine immutable flags from
        # their original module so the listing omits dead compiler alternatives.
        self.inactive_lines = set()
        if self.environment:
            source.body = [n for n in source.body if isinstance(n, ast.FunctionDef) and n.name == target]
            assert len(source.body) == 1
        else:
            predict, = [n for n in source.body if isinstance(n, ast.FunctionDef) and n.name == "predict_raw"]
            active = bool(scope["_ACTIVE_DELTAS"])
            dynamic = scope["DYNAMIC_ROUTING"]
            branches = [stmt for stmt in predict.body if isinstance(stmt, ast.If)]
            anchor_exit, routing = branches
            if not active:
                self.inactive_lines.update(range(anchor_exit.end_lineno + 1, predict.end_lineno + 1))
            else:
                self.inactive_lines.update(range(anchor_exit.lineno, anchor_exit.end_lineno + 1))
                omit = routing.orelse if dynamic else routing.body
                for node in omit:
                    self.inactive_lines.update(range(node.lineno, node.end_lineno + 1))
        self.visit(source)
        ast.fix_missing_locations(source)
        globals_ = {**scope, "__lb_observe__": _reading}
        exec(compile(source, str(self.path), "exec"), globals_)
        return globals_[target or "predict_raw"]
