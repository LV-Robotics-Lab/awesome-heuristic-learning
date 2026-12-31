"""Measure sensitivity on the SAME starts. Never treat them as new trials."""
from argparse import ArgumentParser
import csv
import json
from pathlib import Path

import numpy as np

from report import COURSES, SEEDS, load_result

SENSORS = ('both', 'depth', 'lidar')
SPEEDS = ('0.9', '1.2', '0.6')


def folder(root, speed, sensors):
    if (speed, sensors) == ('0.9', 'both'):
        return root/'run'
    return root/'extra'/(speed+'-'+sensors)


def deviation(x, y):
    n = min(len(x),len(y))
    diff = np.flatnonzero(np.any(x[:n] != y[:n], axis=1))
    first = int(diff[0]) + 1 if len(diff) else (n+1 if len(x)!=len(y) else 0)
    return first,round(1000*float(np.linalg.norm(x[:n,:2]-y[:n,:2],axis=1).max()),6)


def compare(root, course, seed):
    name = f'{course}-{seed}'
    reference = {}
    for speed in SPEEDS:
        for sensor in SENSORS:
            run = folder(root,speed,sensor)
            item = dict(course=course, seed=seed, requested=speed, sensor=sensor)
            rows = []
            for d,tag in (('native','native'),('trace','chrome')):
                outcome,x,digest = load_result(run/d,name)
                rows.append((outcome,x))
                reference[speed,sensor,tag] = x
                first,mm = deviation(x,reference[speed,'both',tag])
                pace,travel = deviation(x,reference['0.9',sensor,tag])
                item.update({tag+'_'+k:v for k,v in dict(
                    ticks=len(x), status=outcome['status'], clean=int(outcome['clean_point']),
                    pair_N=outcome['peak_pair_n'],point_N=outcome['peak_point_n'],
                    first_sensor_change=first,sensor_peak_mm=mm,
                    first_pace_change=pace,pace_peak_mm=travel,
                    sha256=digest).items()})
            (a,x),(b,y)=rows
            events=json.loads((run/'trace'/(name+'.events.json')).read_bytes())
            h=events['hist']
            assert h['63']==b['scans'] and h['96']==len(y)
            assert h['300']==h['299']==h['57']==len(y)*4
            item.update(same_result=int(all(a[k]==b[k] for k in ('status','clean_point','goals_reached'))),
                        same_ticks=int(len(x)==len(y)),port_peak_mm=deviation(x,y)[1],
                        scans=b['scans'])
            yield item


def summarize(rows):
    groups = {}
    for speed in SPEEDS:
        for sensor in SENSORS:
            block = [r for r in rows if (r['requested'],r['sensor'])==(speed,sensor)]
            out = dict(starts=len(block))
            for col in ('native_clean','chrome_clean','same_result','same_ticks','scans','chrome_ticks'):
                out[col] = sum(r[col] for r in block)
            out['port_peak_mm'] = max(r['port_peak_mm'] for r in block)
            for tag in ('native','chrome'):
                for k in ('sensor','pace'):
                    changed=[r for r in block if r[tag+'_first_'+k+'_change']]
                    out[tag+'_'+k+'_changes']={c:sum(r['course']==c for r in changed) for c in COURSES}
                    out[tag+'_'+k+'_peak_mm']=max(r[tag+'_'+k+'_peak_mm'] for r in block)
            groups[speed+'-'+sensor]=out
    return groups


def report(root,out):
    out.mkdir(parents=True,exist_ok=True)
    rows = [row for c in COURSES for seed in SEEDS for row in compare(root,c,seed)]
    with (out/'modes.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    summary=summarize(rows)
    (out/'modes.json').write_text(json.dumps(summary,indent=2)+'\n')
    for k,s in summary.items():
        print(k,s['native_clean'],s['chrome_clean'],s['same_result'],s['same_ticks'],
              list(s['chrome_sensor_changes'].values()),list(s['chrome_pace_changes'].values()))


if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    args=p.parse_args()
    report(args.root,args.out)
