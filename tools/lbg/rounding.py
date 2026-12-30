"""Optional deterministic arithmetic control for Gymnasium Acrobot, run in a separate process.

The primary comparison uses an unmodified environment. This extra pass fixes
platform rounding choices for trigonometry and squaring. No program, action,
initial state, integration coefficient or termination test is changed.
"""
import ast
import inspect
import textwrap
from functools import lru_cache
import gmpy2 as mp
import numpy as np
from gymnasium.envs.classic_control import acrobot


def fixed_rounding():
    assert mp.get_context().precision == 53
    assert mp.get_context().round == mp.RoundToNearest

    @lru_cache(maxsize=32768)
    def sine(x):
        return np.float64(mp.sin(mp.mpfr(float(x))))

    @lru_cache(maxsize=32768)
    def cosine(x):
        return np.float64(mp.cos(mp.mpfr(float(x))))

    class Multiply(ast.NodeTransformer):
        count = 0

        def visit_BinOp(self, node):
            self.generic_visit(node)
            if isinstance(node.op, ast.Pow):
                assert isinstance(node.right, ast.Constant) and node.right.value == 2
                assert isinstance(node.left, ast.Name)
                self.count += 1
                node.op = ast.Mult()
                node.right = node.left
            return node

    cls = acrobot.AcrobotEnv
    tree = ast.parse(textwrap.dedent(inspect.getsource(cls._dsdt)))
    convert = Multiply()
    convert.visit(tree)
    assert convert.count >= 3
    scope = dict(vars(acrobot), sin=sine, cos=cosine)
    exec(compile(tree, '<Acrobot with binary64 sin, cos and multiplication>', 'exec'), scope)
    cls._dsdt = scope['_dsdt']
    acrobot.sin, acrobot.cos = sine, cosine
