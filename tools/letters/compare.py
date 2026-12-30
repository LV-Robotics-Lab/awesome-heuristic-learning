"""Compare the original and pausable CPython paths and the local desktop reference."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

from native import author_rows
from build import checked


def browser(path):
    b = gzip.decompress(path.read_bytes())
    count = 50 * 224 * 224 * 3
    a = np.frombuffer(b, np.float32, offset=count).reshape(50, 14 + 16 * 68)
    rows = a[:, 14:].reshape(800, 68)
    return dict(head=np.frombuffer(b, np.uint8, count=count).reshape(50, 224, 224, 3),
                previous=a[:, :14], commands=rows[:, :14].reshape(800, 2, 7), applied=rows[:, 14:16],
                raw=rows[:, 16:24].reshape(800, 2, 4), q=rows[:, 24:]), hashlib.sha256(b).hexdigest()


def records(path):
    out = {}
    for raw in path.read_text().splitlines():
        d = json.loads(raw)
        row = d.get('result', d)
        key = row['seed'], row['mode']
        assert key not in out
        out[key] = d
    return out


def compare(root, source):
    checked(source, 'release')
    original = {}
    policy = source / 'policy.py'
    exec(compile(policy.read_bytes(), str(policy), 'exec'), original)
    native = records(root / 'native.jsonl')
    release = author_rows(source / 'results/code_800.csv')
    runs = [records(root / (k + '.jsonl')) for k in ['lines', 'plain']]
    assert native.keys() == runs[0].keys() == runs[1].keys()
    totals = dict(trials=len(native), strict=0, precise=0, strictMatches=0, fineMatches=0, validityMatches=0,
                  releaseStrictMatches=0, releaseFineMatches=0, triggerTimesMatch=0, cameraCalls=0,
                  commands=0, traceVisits=0, engineSteps=0, imageValues=0, identicalImageValues=0,
                  identicalCommands=0, identicalActions=0, identicalPlans=0, equalContacts=0,
                  sameInputTargets=0, sameInputExact=0, sameInputBits=0, sameInputMaxDelta=0.0)
    details = []
    for (seed, mode), ref in native.items():
        label = f'{mode}-{seed}'
        n = np.load(root / 'native' / (label + '.npz'))
        line, plain = [x[(seed, mode)] for x in runs]
        row = line['result']
        assert row == plain['result'], 'Different browser verdicts'
        assert line['revision'] == 'lines' and plain['revision'] == 'plain'
        b, dig = browser(root / 'web' / (label + '-lines.gz'))
        _, other = browser(root / 'web' / (label + '-plain.gz'))
        assert dig == other, 'Instrumented and original streams differ'
        assert (seed, mode) == (line['layout'], line['task']) == (plain['layout'], plain['task'])
        assert (line['counts']['image'], line['counts']['send'], line['counts']['step']) == (50, 800, 800)
        assert line['counts']['39'] == 200 and line['counts']['47'] == line['counts']['59'] == 100
        assert np.array_equal(b['previous'][1:], b['commands'][15:-1:16].reshape(-1, 14))
        assert np.array_equal(b['previous'][0], n['previous'][0])
        # A separate same-input test isolates decoding from camera and physics variations.
        # The pinned program reads only I[0]. This check supplies a one-view batch.
        agent = original['Policy']()
        same_input = np.stack([agent(rgb[None], prev) for rgb, prev in zip(b['head'], b['previous'])])
        delta = np.abs(same_input.reshape(-1, 2, 7) - b['commands'])
        totals['sameInputTargets'] += delta.size
        totals['sameInputExact'] += int((delta == 0).sum())
        assert same_input.dtype == b['commands'].dtype == np.dtype('float32')
        totals['sameInputBits'] += int((same_input.reshape(-1, 2, 7).view('u4') == b['commands'].view('u4')).sum())
        totals['sameInputMaxDelta'] = max(totals['sameInputMaxDelta'], float(delta.max()))
        err = np.abs(n['head'].astype(np.int16) - b['head'])
        diff = np.abs(n['commands'] - b['commands'])
        match = (diff == 0).all(axis=(1, 2))
        events = [[x['t'], x['event'], x['valid']] for x in row['events']]
        same = [x[:2] for x in ref['events']] == [x[:2] for x in events]
        totals['triggerTimesMatch'] += int(same)
        flags = release[seed, mode]
        assert flags == ref['release']
        for field, title in [('strict', 'strictMatches'), ('precise', 'fineMatches'), ('valid', 'validityMatches')]:
            totals[title] += int(row[field] == ref[field])
        totals['releaseStrictMatches'] += int(row['strict'] == flags['strict'])
        totals['releaseFineMatches'] += int(row['precise'] == flags['precise'])
        for field in ('strict', 'precise', 'steps'):
            totals[field if field != 'steps' else 'commands'] += row[field]
        totals['traceVisits'] += line['operations']
        totals['engineSteps'] += line['steps']
        totals['cameraCalls'] += line['images']
        totals['imageValues'] += err.size
        totals['identicalImageValues'] += int((err == 0).sum())
        totals['identicalCommands'] += int(match.sum())
        totals['identicalPlans'] += int(match.reshape(50, 16).all(axis=1).sum())
        totals['identicalActions'] += int((diff == 0).sum())
        totals['equalContacts'] += int((b['raw'] == n['raw']).all(axis=(1, 2)).sum())
        fields = ['strict', 'precise', 'valid', 'done', 'renew']
        details.append(dict(seed=seed, mode=mode, native={k: ref[k] for k in fields},
                            browser={k: row[k] for k in fields}, release=flags,
                            sameTriggerTimes=same, nativeEvents=ref['events'], browserEvents=events,
                            meanAbsChannelError=float(err.mean()), maxAbsChannelError=int(err.max()),
                            firstHeadMaxDelta=int(err[0].max()), sameCommands=int(match.sum()),
                            maxJointDeltaRad=float(diff[:, :, :6].max()),
                            maxGapDeltaMM=float(diff[:, :, 6].max()) * 70,
                            sameGripOverride=int((n['applied'] == b['applied']).all(axis=1).sum()),
                            sameInputMaxDelta=float(delta.max()), policiesIdentical=True,
                            firstFrameChanges=int((err[0] != 0).sum()), observedBranches=line['conditions'],
                            webTraceSHA256=dig, paths=line['paths']))
    totals['meanAbsChannelError'] = sum(d['meanAbsChannelError'] for d in details) / len(details)
    totals['maxJointDeltaRad'] = max(d['maxJointDeltaRad'] for d in details)
    totals['maxGapDeltaMM'] = max(d['maxGapDeltaMM'] for d in details)
    return dict(totals=totals, trials=details)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('directory', type=Path)
    p.add_argument('release', type=Path)
    p.add_argument('--out', type=Path)
    opts = p.parse_args()
    data = compare(opts.directory, opts.release)
    if opts.out:
        opts.out.write_text(json.dumps(data, indent=2, allow_nan=False) + '\n')
    print(json.dumps(data['totals'], indent=2))
