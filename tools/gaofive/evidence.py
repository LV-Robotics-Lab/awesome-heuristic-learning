"""Produce per-start CSVs from fresh local comparisons. No site runtime consumes these."""
import csv
import json
import sys
from pathlib import Path

def logs(file):
    return [json.loads(line) for line in Path(file).read_text().splitlines() if line]

def index(rows):
    table={(v['task'],v['index']):v for v in rows}
    assert len(table)==len(rows)==500
    return table

native,chrome,tang=map(lambda f:index(logs(f)),sys.argv[1:4])
assert native.keys()==chrome.keys()
folder=Path(__file__).parent
with (folder/'gao.csv').open('w',newline='') as output:
    csvout=csv.writer(output,lineterminator='\n')
    csvout.writerow('task trial seed linux_ok mac_ok chrome_ok linux_mm mac_mm chrome_mm linux_deg mac_deg chrome_deg commands frames_read matching_frames differing_commands'.split())
    for key,m in sorted(native.items()):
        w=chrome[key]
        ok,mm,deg,count,reads=m['published']
        assert m['seed']==w['seed']
        assert m['frames']==w['frames']==count
        assert len(m['reads'])==len(w['reads'])==reads
        assert [x[0] for x in m['reads']]==[x[0] for x in w['reads']]
        mismatch=[str(p[0]) for p,q in zip(m['reads'],w['reads']) if p!=q]
        csvout.writerow([m['task'],m['index']+1,m['seed'],int(ok),int(m['ok']),int(w['ok']),
                        *[f'{n:.9f}' for n in (mm,m['mm'],w['mm'],deg,m['deg'],w['deg'])],
                        count,reads,reads-len(mismatch),' '.join(mismatch)])

tasks={'letters':'jepa','push':'tracking','marker':'marker','cube':'cube','bud':'airpods'}
with (folder/'tang.csv').open('w',newline='') as output:
    csvout=csv.writer(output,lineterminator='\n')
    csvout.writerow('task pair seed shift_x_mm shift_y_mm A_x_mm A_y_mm B_x_mm B_y_mm residual_mm tracked max_endpoint_error_mm'.split())
    for key,s in sorted(tang.items()):
        assert s['tracked']==s['browser_tracked']
        assert s['max_endpoint_error_mm']<1e-7
        csvout.writerow([tasks[s['task']],s['index']+1,s['seed'],
                         *[f'{n:.9f}' for n in (*s['shift'],*s['a'],*s['b'],s['residual_mm'])],
                         int(s['tracked']),f"{s['max_endpoint_error_mm']:.5g}"])
