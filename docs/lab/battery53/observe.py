"""Log the operations of the unchanged scalar expression, preserving float arithmetic."""
import dis
import json
import math
import operator
import struct
import sys

# Zaixi, https://x.com/lizaixi01/status/2138879382521602555
f=lambda t,q,s:.792+1.56*q+t*(345-.135*t+.186*s)*1e-6

ops = {i.offset: i.positions for i in dis.get_instructions(f)}
events = []


class Reading(float):
    def __new__(cls, value, key):
        out = float.__new__(cls, value)
        out.key = key
        return out

    def _record(self, left, right, op):
        caller = sys._getframe(2)
        assert caller.f_code is f.__code__
        where = ops[caller.f_lasti]
        value = op(float(left), float(right))
        tag = len(events)
        events.append([
            op.__name__, where.col_offset, where.end_col_offset,
            getattr(left, 'key', None), getattr(right, 'key', None),
            float(left), float(right), value,
        ])
        return Reading(value, tag)

    def __rmul__(self, other):
        return self._record(other, self, operator.mul)

    def __mul__(self, other):
        return self._record(self, other, operator.mul)

    def __radd__(self, other):
        return self._record(other, self, operator.add)

    def __add__(self, other):
        return self._record(self, other, operator.add)

    def __rsub__(self, other):
        return self._record(other, self, operator.sub)


def observe(t, q, s):
    events.clear()
    estimate = f(Reading(t,'t'), Reading(q,'q'), Reading(s,'s'))
    assert float(estimate) == f(t,q,s)
    return json.dumps([float(estimate),events],separators=(',',':'))


def evaluate(data):
    # The only values that enter f are t, q and s. The fourth column is for scoring.
    records = struct.iter_unpack('<4d', data.to_bytes())
    scores = [abs(f(t,q,s)/(capacity/1.1) - 1) for t,q,s,capacity in records]
    return 100 * math.fsum(scores) / len(scores)
