"""Compare Chrome to the independent native run. Match each seed within each setup."""
import csv
import json
import math
import sys
from pathlib import Path


def read(file):
    data = list(csv.DictReader(Path(file).open()))
    result = {(r['group'], int(r['seed'])):r for r in data}
    assert len(result) == len(data) == 2000
    return result


def compare(native, browser, version):
    a, b = read(native), read(browser)
    assert a.keys() == b.keys()
    result = dict(chrome=version, engine='MuJoCo 4.2.0', runs=len(a),
                  torque_and_state_checks=sum(int(row['cycles']) for row in b.values()),
                  groups={}, failures=[])
    fields='time x y peak_offset tilt J1 J2 J3 t1 t2 t3 release1 release2 release3'.split()
    for name in ['course','unitree','stock','stress']:
        keys = sorted(i for i in a if i[0]==name)
        assert [k[1] for k in keys] == list(range(90031000,90031500))
        diffs={}
        for field in fields:
            ds = [abs(float(a[i][field])-float(b[i][field])) for i in keys]
            assert all(map(math.isfinite,ds))
            worst=ds.index(max(ds))
            diffs[field]={'max_abs':ds[worst],'seed':keys[worst][1] if ds[worst] else None}
        correct=sum((a[k]['reason'],a[k]['ok'])==(b[k]['reason'],b[k]['ok']) for k in keys)
        for k in keys:
            if b[k]['ok']=='0' or a[k]['ok']=='0':
                result['failures'].append(dict(group=name,seed=k[1],native=a[k]['reason'],browser=b[k]['reason'],
                                              seconds=float(b[k]['time']),offset_m=float(b[k]['y']),
                                              peak_tilt_deg=float(b[k]['tilt'])))
        result['groups'][name]=dict(n=len(keys), matched=correct,
            native_pass=sum(int(a[k]['ok']) for k in keys),browser_pass=sum(int(b[k]['ok']) for k in keys),
            max_error=diffs)
        print(name,correct,diffs['y'])
        assert correct==len(keys)
    Path(__file__).with_name('browser.json').write_text(json.dumps(result,indent=2)+'\n')


if __name__=='__main__':
    compare(*sys.argv[1:])
