"""Move five GCC nested functions to file scope for Clang, carrying each captured value explicitly."""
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
        'lim': ('mjModel *m', 'm'),
        'align_yaw': ('Sample *s', 's'),
        'imu_velocity': ('f64 *v, f64 *arm, f64 *base', 'v, arm, base'),
        'interrupted': ('int end_tick, Sample *s, mjData *d, f64 *q, f64 *v, f64 *base, f64 *last_quat, Filter *obs, Row *P',
                        'end_tick, s, d, q, v, base, last_quat, obs, P'),
        'run': ('mjModel *m, mjData *d, f64 *saved, f64 targets[][31], f64 *v, f64 *arm, f64 *base, '
                'f64 *pred, f64 *sensed, Sample *s, int *prior',
                'm, d, saved, targets, v, arm, base, pred, sensed, s, &trial'),
    }
    helpers = []
    for name, (fields, args) in closures.items():
        header = re.compile(r'^([ \t]+)(void|f64|int) ' + name + r'\(([^)]*)\) \{', re.M)
        fn, = header.finditer(text)
        end = text.index('\n' + fn[1] + '}', fn.end()) + len(fn[1]) + 2
        body = text[fn.end():end]
        if name == 'run':
            assert body.count('trial') == 2
            body = body.replace('trial', '(*prior)')
        helpers.append('static inline ' + fn[2] + ' local_' + name + '(' + fields + ', ' + fn[3] + ') {' + body + '\n')
        text = text[:fn.start()] + text[end:]
        text = re.sub(r'\b' + name + r'\(', 'local_' + name + '(' + args + ', ', text)
    assert text.count('int f(') == 1
    text = text.replace('int f(', '\n'.join(helpers) + '\nint f(')
    text = text.replace('__attribute__((optimize("no-associative-math")))\n', '')
    marker = 'Row *restrict proj, int rank) {'
    assert text.count(marker) == 1
    return text.replace(marker, marker + '\n#pragma clang fp reassociate(off)')
