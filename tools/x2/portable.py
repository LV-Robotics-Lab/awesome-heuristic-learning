"""Move four GCC nested functions to file scope for Clang, carrying each captured value explicitly."""
import hashlib
import json
from pathlib import Path
import re


def check_sources(code, surfaces=False):
    expected = json.loads(Path(__file__).with_name('sources.json').read_text())
    for name, digest in expected.items():
        if not surfaces and (not name.startswith('code/') or '/meshes/' in name):
            continue
        file = (code / name[5:]) if name.startswith('code/') else (code.parent / name)
        if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError('Unexpected cbwbt_blog file ' + name)


def estimator(text):
    closures = {
        'lim': ('mjModel *model', 'model'),
        'align_yaw': ('Sample *sample', 'sample'),
        'imu_velocity': ('double *qvel, double *arm, double *orientation', 'qvel, arm, orientation'),
        'run': ('mjModel *model, mjData *state, double *saved, double targets[][31], '
                'double *qvel, double *arm, double *orientation, Sample *sample, '
                'double *predicted, double *inertial, int *prior',
                'model, state, saved, targets, qvel, arm, orientation, sample, predicted, inertial, &last_trial'),
    }
    helpers = []
    for name, (fields, args) in closures.items():
        header = re.compile(r'^([ ]+)(void|double) ' + name + r'\(([^)]*)\) \{', re.M)
        fn, = header.finditer(text)
        end = text.index('\n' + fn[1] + '}', fn.end()) + len(fn[1]) + 2
        body = text[fn.end():end]
        if name == 'run':
            assert body.count('last_trial') == 2
            body = body.replace('last_trial', '(*prior)')
        helpers.append('static inline ' + fn[2] + ' local_' + name + '(' + fields + ', ' + fn[3] + ') {' + body + '\n')
        text = text[:fn.start()] + text[end:]
        text = re.sub(r'\b' + name + r'\(', 'local_' + name + '(' + args + ', ', text)
    assert text.count('int f(') == 1
    text = text.replace('int f(', '\n'.join(helpers) + '\nint f(')
    text = text.replace('__attribute__((optimize("no-associative-math"))) ', '')
    marker = 'Row *restrict projections, int rank) {'
    assert text.count(marker) == 1
    return text.replace(marker, marker + '\n#pragma clang fp reassociate(off)')
