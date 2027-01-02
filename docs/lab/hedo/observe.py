"""Observe the two original Python files in memory without changing any numerical updates."""
import sys
import types
import numpy as np


class Cloth:
    def __init__(self, example, rule):
        self.history = []
        self.calls = {}
        self.step = self.iteration = 0
        self.first = 0.
        env = types.ModuleType('rule')
        sys.modules['rule'] = env
        env._tap = self.tap
        src = rule.split('\n')
        for line in (37, 51, 56, 67, 69):
            code, mark, comment = src[line-1].partition('#')
            src[line-1] = code.rstrip() + '; _tap() ' + mark + comment
        exec(compile('\n'.join(src), 'rule.py', 'exec'), env.__dict__)
        src = example.split('\n')
        src[0] = 'def drive():'
        for line in (26, 27, 29, 30, 31):
            src[line-1] += '; _tap()'
        src[31] = src[31].replace('print(', '_report(')
        env = {'_tap':self.tap, '_report':self.report}
        code = '\n'.join([src[0]] + ['    '+s for s in src[1:]] + ['        yield'])
        exec(compile(code, 'example.py', 'exec'),env)
        self.run = env['drive']()

    def chain(self, f):
        parts = []
        while f and f.f_code.co_filename in ('example.py','rule.py'):
            parts.append(f.f_code.co_name)
            f = f.f_back
        return ' › '.join(reversed(parts))

    def count(self, f, event, arg):
        if event != 'call' or f.f_code.co_filename not in ('example.py', 'rule.py'):
            return
        if f.f_code.co_name.startswith('<') or f.f_code.co_name=='drive':
            return
        path = self.chain(f)
        self.calls[path] = self.calls.get(path,0) + 1

    def report(self, message):
        self.tap(sys._getframe(1),message)

    def tap(self, f=None, message=None):
        if f is None:
            f = sys._getframe(1)
        p, d = f.f_lineno, f.f_locals
        e = dict(pos=p,owner=self.chain(f),calls=[dict(path=k,n=v) for k,v in self.calls.items()])
        self.calls.clear()
        if p == 26:
            self.step = d['step']+1
            self.iteration = 1
            value = f"{self.step} / 150"
            e['xyz'] = d['x'].astype(np.float32).reshape(-1)
        elif p == 27:
            self.first = float(d['first'])
            e['xyz'] = d['x'].astype(np.float32).reshape(-1)
            value = f"{self.first:.3e} N"
        elif p == 29:
            self.iteration = d['iteration']+1
            value = f"{self.iteration}/10 · {np.linalg.norm(d['g']):.2e} N"
        elif p == 51:
            value = str(d['S']['new'])
        elif p == 56:
            value = f"{len(d['S']['step'])} · {d['G']:.2e} N"
        elif p == 37:
            value = ' '.join(f'{x:.3g}' for x in d['S']['fit'])
        elif p == 67:
            value = f"{len(d['P'])} · {np.linalg.norm(d['d']):.2e} m"
        elif p == 69:
            value = f"{np.linalg.norm(d['d']):.2e} m"
        elif p == 30:
            e['xyz'] = d['x'].astype(np.float32).reshape(-1)
            value = f"{d['x'][:,2].min():+.5f} m"
        elif p == 31:
            value = f"{self.step / 300:.4f} s"
        elif p == 32:
            e['report'] = message
            value = message.split()[-1]
        else:
            raise RuntimeError(p)
        e.update(step=self.step,it=self.iteration,cycle=(self.step-1)*10+self.iteration,value=value)
        self.history.append(e)

    def advance(self):
        self.history = []
        old = sys.getprofile()
        try:
            sys.setprofile(self.count)
            next(self.run)
        finally:
            sys.setprofile(old)
        self.history[-1].update(cycleEnd=True,last=self.step==150)
        return self.history
