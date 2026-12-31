"""Hoist three estimator closures on Clang. The planner is ordinary C."""
from pathlib import Path
import re


def estimator(text):
    helpers = []
    for name, fields, args in [
        ('lim', 'mjModel *model, Body R', 'model, R'),
        ('align_yaw', 'Sample *sample', 'sample'),
        ('imu_velocity','double *qvel, double *arm, double *orientation','qvel, arm, orientation'),
    ]:
        header = re.compile(r'^    void ' + name + r'\(([^)]*)\) \{', re.M)
        fn, = header.finditer(text)
        end = text.index('\n    }', fn.end()) + 6
        helpers.append('static inline void local_' + name + '(' + fields + ', ' + fn[1] + ') {' +
                       text[fn.end():end] + '\n')
        text = text[:fn.start()] + text[end:]
        text = re.sub(r'\b' + name + r'\(', 'local_' + name + '(' + args + ', ', text)
    assert text.count('int f(') == 1
    text = text.replace('int f(', '\n'.join(helpers) + '\nint f(')
    text = text.replace('__attribute__((optimize("no-associative-math"))) ', '')
    marker = 'Row *restrict projections, int rank, int flush) {'
    assert text.count(marker) == 1
    return text.replace(marker, marker + '\n#pragma clang fp reassociate(off)')
