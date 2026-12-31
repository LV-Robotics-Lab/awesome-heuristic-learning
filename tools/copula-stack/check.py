"""Check the installed letters workcell, upstream fixture criteria and browser evidence.

No rendering, no network access. Run with a working Python 3.10+ interpreter.
"""
import argparse
from collections import Counter
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent
PINS = json.loads((HERE/'upstream.json').read_text())


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return sha256(data).hexdigest()


def installed(docs):
    lab = docs/'lab'
    folder = lab/'copula/stack'
    manifest = json.loads((folder/'manifest.js').read_text().removeprefix('export default ').rstrip().removesuffix(';'))
    need(manifest['ref'] == PINS['ref'], 'commit')
    expected = {name.split('/')[-1]: value for name, value in PINS['sha256'].items()
                if name.startswith('experiments/letters/src/')}
    need(manifest['originals'] == expected, 'original file list')
    for name, value in expected.items():
        need(value == digest((folder/'original'/name).read_bytes()), name)
    for name, value in manifest['generated'].items():
        need(value == digest((folder/name).read_bytes()), name)
    need(digest((lab/'copula/LICENSE.txt').read_bytes()) == PINS['sha256']['LICENSE'], 'source license')
    need(digest((lab/'copula/piper.bin').read_bytes()) == PINS['sha256']['experiments/letters/public/piper.bin.gz'], 'mesh')
    engine = gzip.decompress((lab/'solve/vendor/mujoco.bin').read_bytes())
    need(digest(engine) == 'a6036fb18586ae3173f4cb4daf4abc6c6866942c826f5b89bffc0e8f48c0f691', 'engine')
    need(digest((lab/'solve/vendor/init.js').read_bytes()) == '01d239e5291c48fa6134abb0ed72a7c5466288e14812999b0c6a8a919356ad10', 'init')
    print('Verified', len(expected), 'original files and', len(manifest['generated']), 'adapted files and notices.')


def criteria(r):
    """Conditions at the end of the upstream test-stack.mjs."""
    case, trial = r['test'], r['index']
    if case == 'blank':
        need(not r['aligned'] and r['time'] == 0 and r['reason'] == 'Markers obscured', trial)
        return
    if case == 'original':
        need(not r['aligned'] and r['misses'] >= 5 and r['reason'] == 'Time limit', trial)
        return
    if case == 'partial':
        need(not r['unsafe'] and r['held'] >= 90, trial)
    need(r['aligned'] and not r['misses'], trial)
    if case == 'clear':
        need(not r['splits'], trial)
        return
    i = 0 if case == 'drag' else r['top']
    need(r['splits'][0][0] == i, trial)
    if case == 'drag':
        need(r['droppedOn'][0][2] > 12 and r['droppedOn'][1][2] < 6 and r['splits'][0][2], trial)
    else:
        need(r['firstPick'] == i, trial)
    need(i in r['twoFingerLifts'], trial)


def get_record(name):
    data = json.loads((HERE/name).read_text())
    need(data['engine'] == '3.3.8' and data['seed'] == 3632321, name)
    return data


def trace(run):
    r, v = run['outcome'], run['visits']
    i = r['index']
    if r['test'] in ('drag', 'original'):
        need(v['startDrag'] == 2 and v['push'] == 400, i)
    if i == 46:
        need(v['hold'] == 900 and v['wait'] == 12 and v['upper'] == 1, i)
    if i == 47:
        need(v['reject'] == 1 and not v.get('joints') and not v.get('physics'), i)
    if i not in (48, 49):
        return
    owners = run['owners']
    path = 'tick › Simulation.advance'
    need(owners['physics']['calls'][0]['path'] == path+' › mj_step', i)
    need(owners['write']['calls'][0]['path'] == path+' › ctrl.set', i)
    counts = Counter()
    for call in owners['capture']['calls']:
        counts[call['path']] += call['n']
    need(counts[path+' › readFrame › TableCamera.capture › readRenderTargetPixels'] == 1, i)
    need(counts[path+' › readFrame › sideViews › readRenderTargetPixels'] == (2 if i == 49 else 0), i)
    if i == 48:
        need(v['oldCommand'] == run['steps'] and not v.get('parallax'), i)
        need(any(c['path'].endswith('agent.control › I · joint step › P · plan')
                 for c in owners['oldCommand']['calls']), i)
    else:
        need(v['parallax'] == 2 and v['upper'] == v['pick'] == 1 and v['loaded'] > 0, i)
        need(owners['parallax']['owner'] == path+' › LetterEye.observe', i)
        need(owners['feedback']['owner'] == path+' › LetterEye.control › Policy.step', i)


def compare(source, output):
    data = get_record('results.json')
    need(data['ref'] == PINS['ref'], 'pin')
    need(len(data['rows']) == 54, 'incomplete matrix')
    changes, total = Counter(), Counter()
    deltas = {}
    rows = []
    for i, run in enumerate(data['rows']):
        r = run['outcome']
        need(r['index'] == i, i)
        criteria(r)
        trace(run)
        expected = {**r, **run['reference']}
        if source is not None:
            need(expected == source[i], i)
        actual_diff = {k for k in expected if expected[k] != r.get(k)}
        need(actual_diff == set(run['referenceDifferences']), i)
        changes.update(actual_diff)
        n = run['steps']
        checks, visits = run['equality'], run['visits']
        need(n == round(500*r['time']) == checks['commands'] == visits.get('write', 0) == visits.get('physics', 0), i)
        need(n*14 == checks['controlValues'], i)
        need((n+1)*(32+13*len(r['word'])) == checks['stateValues'], i)
        need(sum(run['exposures'].values()) * 1440 * 800 == checks['allRGBPixels'], i)
        need(visits['capture'] == run['exposures']['top'] and visits['result'] == 1, i)
        total.update(checks)
        total.update(run['exposures'])
        total['settled'] += r['aligned']
        picks, public = r['splits'], expected['splits']
        if picks and public:
            deltas[i] = abs(picks[0][1]-public[0][1])
        rows.append(dict(fixture=i, test=r['test'], word=r['word'], release_s=expected['time'],
                         local_s=r['time'], release_settled=int(expected['aligned']),
                         local_settled=int(r['aligned']), retries=r['misses'], ticks=n,
                         waits=r['held'], lifted=' '.join(map(str, r['twoFingerLifts'])),
                         release_mm=public[0][1] if public else '',
                         local_mm=picks[0][1] if picks else '', reason=r['reason'] or '',
                         differing_fields=' '.join(sorted(actual_diff)), **run['exposures']))
    print('Chrome', data['browser'], 'totals', dict(total))
    print('Differing fields', dict(changes), 'maximum rise gap (mm)', round(max(deltas.values()), 4),
          'fixture', max(deltas, key=deltas.get))
    if output:
        with output.open('w', newline='') as f:
            w = csv.DictWriter(f, fieldnames=rows[0], lineterminator='\n')
            w.writeheader()
            w.writerows(rows)


def original(root, name):
    raw = (root/name).read_bytes()
    need(digest(raw) == PINS['sha256']['experiments/letters/'+name], name)
    return json.loads(raw)


def interactions(root=None):
    hand = get_record('hand.json')['rows']
    need(len(hand) == 20, 'drops')
    refs = original(root, 'drops.json') if root else None
    identities = [(r['outcome']['word'], r['outcome']['i'], r['outcome']['j']) for r in hand]
    need(identities == [('JEPA', i, j) for i in range(4) for j in range(-1, 4) if i != j]
         + [(word, 1, 0) for word in ('EE', 'AA', 'PP', 'II')], 'drop sequence')
    for n, row in enumerate(hand):
        r = row['outcome']
        expected = {**r, **row['reference']}
        if refs:
            need(expected == refs[n], r)
        need({k for k in r if r[k] != expected[k]} == set(row['referenceDifferences']), r)
        need(row['aligned'] and row['after'] > row['dropped'], r)
        need(row['camera'] == row['dropped'] > row['before'], r)
        need(r['normalN'] > .002 and r['peakMm'] > 30 and r['aimMm'] <= 18 and r['errorMm'] < 2, r)
        need(r['support'] == r['j'] and abs(r['heightMm']-(5 if r['j'] < 0 else 15)) < .5, r)
        need(r['success'] and r['placed'] == len(r['word']), r)
    print('Quick releases', len(hand), 'min load', min(x['outcome']['normalN'] for x in hand),
          'differing fields', dict(Counter(k for x in hand for k in x['referenceDifferences'])))
    observed = original(root, 'pointer.json') if root else None
    data = get_record('pointer.json')
    if observed:
        need(data['baselineCommit'] == observed['baselineCommit'], 'baseline')
    pointer = data['rows']
    need(len(pointer) == 3, 'pointer inputs')
    need({p['label'] for p in pointer} == {'recovery', 'baseline', 'collision'}, 'input trials')
    for row in pointer:
        print(row['label'], row['n'], row['scheduled']['time'], len(row['historicalDifferences']),
              'historical changes', row['delta']['controls']['unequal'], 'action values changed locally')
        need(row['raw']['tick'] == row['n'] == round(row['scheduled']['time']*500), row['label'])
        need(row['raw']['success'] == row['scheduled']['aligned'], row['label'])
        need(row['raw']['success'] == (row['label'] != 'baseline'), row['label'])
        key = row['label']
        need(len(row['calls']) == (4 if key == 'collision' else 8), key)
        need(all(c['drag'] == c['scheduled'] for c in row['calls']), key)
        for field, width in [('applied', 138), ('controls', 14), ('qpos', 44), ('qvel', 40)]:
            compare = row['delta'][field]
            need(compare == dict(n=row['n'] * width, unequal=0, maximum=0), (key, field))
        need(len(row['samples']) == (10 if key == 'collision' else 13), key)
        need(all(s['raw'] == s['scheduled'] for s in row['samples']), key)
        if observed:
            expected = observed[key]['samples']
            diffs = []
            for i, (old, new) in enumerate(zip(expected, row['samples'], strict=True)):
                a = new['scheduled']
                ms = round(a['time']*1000)
                phase = 'Retry' if a['phase'] == 'recover' else a['phase'].title()
                state = ('Miss' if a['reason'] else 'Done') if a['done'] else 'Paused'
                current = [f"00:{ms//1000:02d}.{ms%1000:03d}", phase, f"{a['placed']} / 4",
                           f"{a['visible']} / 4 pairs", state]
                if current != old[:5]:
                    diffs.append(dict(k=i, expected=old[:5]))
            need(diffs == row['historicalDifferences'], (key, diffs))
    screen = json.loads((HERE/'screen.json').read_text())
    need(len(screen['inspector']['rgba']) == 3, 'camera tabs')
    need(screen['trials'][-1]['label'] == 'return to stack', 'unfinished page checks')
    for key in ('desktop', 'phone'):
        view = screen[key]
        need(not (view['overflow'] or view['overlap'] or view['documentOverflow'] > 0), key)
    need(len(set(screen['inspector']['rgba'])) == 3, 'distinct camera views')
    need('Support load at release check' in screen['dragContact'], 'manual support')
    labels = {r['label']: (r['time'], r['placed']) for r in screen['trials']}
    for label, expected in {
        'loaded lift': ('2.300 s', '1 / 4'),
        'A on P preset': ('19.370 s', '4 / 4'),
        'EE single camera': ('50.000 s', '0 / 2'),
        'EE recovery': ('19.370 s', '2 / 2'),
        'camera outage': ('0.000 s', '0 / 2'),
        'camera return': ('1.800 s', '0 / 2'),
        'published mouse input at 19.010': ('19.010 s', '1 / 4'),
        'published mouse input at 32.798': ('32.798 s', '3 / 4'),
        'Shift recovery': ('37.890 s', '4 / 4'),
        'blank overhead': ('0.000 s', '0 / 2')
    }.items():
        need(labels.get(label) == expected, (label, expected))
    for label in ('mouse recovery', 'touch recovery'):
        need(labels[label][1] == '4 / 4', label)
    print('UI observations', len(screen['trials']))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--docs', type=Path, default=HERE.parents[1]/'docs')
    p.add_argument('--letters', type=Path, help='Source directory experiments/letters')
    p.add_argument('--csv', type=Path, help='Optional output path for the 54-fixture table')
    p.add_argument('--matrix-only', action='store_true')
    p.add_argument('--files-only', action='store_true')
    args = p.parse_args()
    installed(args.docs)
    if not args.files_only:
        official = None
        if args.letters:
            official = original(args.letters, 'results.json')
        compare(official, args.csv)
        if not args.matrix_only:
            interactions(args.letters)
