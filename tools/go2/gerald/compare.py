"""Join the independent logs. Do not pass native measurements to the browser."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
from native import reference_measure
from prepare import TESTS, PIN


class RecordLog:
    # Keep offsets only. An optional full-archive run can exceed a gigabyte.
    def __init__(self, path):
        self.path = path
        self.at = {}

    def __getitem__(self, key):
        with self.path.open('rb') as stream:
            stream.seek(self.at[key])
            return json.loads(stream.readline())

    def items(self):
        for key in self.at:
            yield key, self[key]


def load(path):
    data, metadata = RecordLog(path), {}
    with path.open('rb') as stream:
        while True:
            offset = stream.tell()
            line = stream.readline()
            if not line:
                break
            row = json.loads(line)
            if 'revision' in row:
                metadata = row
                assert row['revision'] == PIN['revision']
            else:
                data.at[row['test'],row['seed']] = offset
    return metadata,data


def delta(a,b):
    return {k:round(abs(v-b[k]),8) for k,v in a.items()
            if type(v) in (int,float) and k in b and type(b[k]) in (int,float) and k!='seed'}


def sample_error(a,b):
    # Match by step index. A trajectory may end earlier if the measured
    # start time differs. Compare only common indices, report both lengths.
    groups = dict(baseXYZ_m=(1,4),quaternion=(4,8),jointRad=(8,20),baseVelocity_m_s=(20,23),
                  baseOmegaRadS=(23,26),velRadS=(26,38),ctrlNm=(38,50),sensor=(50,None))
    maxima = {k:0 for k in groups}
    first = None
    shared = 0
    right = {x[0]:x for x in b}
    for left in a:
        i = left[0]
        if i not in right:
            continue
        w = right[i]
        assert len(left)==len(w)
        assert all(map(math.isfinite,left+w))
        shared += 1
        if first is None and left!=w:
            first=i
        for k,(start,end) in groups.items():
            maxima[k] = max(maxima[k],max(abs(z-y) for z,y in zip(left[start:end],w[start:end])))
    return dict(compared=shared,firstUnequal=first,maximum=maxima)


def compare(meta, native, browser, trimmed=None):
    rows = []
    totals = Counter()
    by_test = {k: Counter() for k in TESTS}
    for k,a in native.items():
        test,seed=k
        group=by_test[test]
        b=browser[k]
        assert a['heightDigest']==b['heightDigest'], ('height field',k)
        ref,kind,x,y = a['reference'],a['kind'],a['result'],b['result']
        assert x['seed']==y['seed']==seed
        success = x['passed']==y['passed']
        failures = x['reasons']==y['reasons']
        trace = b['trace']
        if trace:
            assert trace['traceDigest']==b['digest'] and trace['drawn']==b['steps']
        if trimmed:
            trial = trimmed[k]
            assert a['steps']==trial['steps'] and a['heightDigest']==trial['heightDigest'], k
            assert trial['result']==x and trial['digest']==a['digest'], ('lean XML',k)
        row=dict(test=test,seed=seed,kind=kind,source=ref,native=x,browser=y,
                 nativeSteps=a['steps'],browserSteps=b['steps'],sameVerdict=success,sameReasons=failures,
                 delta=delta(x,y),nativeDigest=a['digest'],browserDigest=b['digest'],
                 heightSHA=a['heightDigest'],samples=sample_error(a['samples'],b['samples']))
        if trace:
            row['trace']=trace
            group['traces']+=1
            group['traceSteps']+=trace['drawn']
            group['traceEvents']+=trace['events']
            group['decisions']+=trace['reads']
            group['targetAngles']+=trace['angles']
        group['checkpoints']+=row['samples']['compared']
        if ref:
            row['nativeReferenceMatch']=a['referenceMatch']
            row['browserReferenceMatch']=reference_measure(y,ref,kind)
            # Published rows have extra diagnostics not returned by run.one.
            # Only compare score fields found in both, retaining both originals.
            shared = ref.keys() & x.keys() & y.keys()
            group[kind+'NativeSameSharedFields']+=int(all(x[j]==ref[j] for j in shared))
            group[kind+'BrowserSameSharedFields']+=int(all(y[j]==ref[j] for j in shared))
            group[kind]+=1
            group[kind+'NativeMatch']+=int(a['referenceMatch'])
            group[kind+'BrowserMatch']+=int(row['browserReferenceMatch'])
        group['n']+=1
        group['nativePass']+=int(x['passed'])
        group['browserPass']+=int(y['passed'])
        group['sameVerdict']+=int(success)
        group['sameReasons']+=int(failures)
        group['sameSteps']+=int(a['steps']==b['steps'])
        group['sameDigest']+=int(a['digest']==b['digest'])
        group['sameRecordedMeasures']+=int(x==y)
        group['nativeSteps']+=a['steps']
        group['browserSteps']+=b['steps']
        rows.append(row)
    for group in by_test.values():
        totals.update(group)
    assert totals['n']
    print(dict(totals))
    peak = {}
    for row in rows:
        for key,v in row['delta'].items():
            peak[key]=max(v,peak.get(key,0))
        if not row['sameVerdict'] or not row['sameReasons']:
            print('Difference',row['test'],row['seed'],row['native']['reasons'],row['browser']['reasons'])
    print(peak)
    return dict(site='Go2 · zou4',source='https://github.com/geraldpeng6/robot-homework/tree/'+PIN['revision']+'/walk',
                runtime=meta,scratchXMLCheck=bool(trimmed),
                checks='expected.json tolerance from check.py. Exam 4 compares passed and reasons.',
                checkpoints='Step 1, every 25th step, and the last step. Only common indices are compared.',
                digest='SHA-256 of little-endian f64 qpos, qvel, ctrl, sensordata, xfrc_applied at every mj_step.',
                totals=totals,byTest=by_test,maximumScoreDelta=peak,rows=rows)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('native',type=Path)
    p.add_argument('browser',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--trimmed',type=Path)
    a=p.parse_args()
    meta, native=load(a.native)
    assert meta['models']=='original'
    _,browser=load(a.browser/'chrome.jsonl')
    trimmed=load(a.trimmed)[1] if a.trimmed else None
    data=compare(dict(native=meta,browser=json.loads((a.browser/'runtime.json').read_text())),
                 native,browser,trimmed)
    a.output.write_text(json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    main()
