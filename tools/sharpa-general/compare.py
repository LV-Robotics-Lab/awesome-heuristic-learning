"""Compare a native and browser sweep, counting numerical review flags only."""
from pathlib import Path
import sys,csv,json
import numpy as np

HERE=Path(__file__).resolve().parent
def main(nfile,bfile):
    def read(p):
        return {row['row']:row for row in (json.loads(s) for s in Path(p).read_text().splitlines())}
    native,browser=read(nfile),read(bfile)
    assert set(native)==set(browser)==set(range(1,251))
    manifest=list(csv.DictReader((HERE/'development.csv').read_text(encoding='utf-8-sig').splitlines()))
    assert len(manifest)==250
    trials=[]
    for i in range(1,251):
        a,b=native[i],browser[i]
        c=manifest[i-1]
        assert a['slot']==b['slot']==c['slot'] and a['pose']==b['pose']==1+(i-1)%25
        assert a['kind']==c['case'] and a['pair']==int(c['pair'])
        assert [s['ms'] for s in a['checks']]==[s['ms'] for s in b['checks']]==[0,10,100,500,1000,1500]
        def diff(key):
            return max(float(np.max(np.abs(np.array(s[key])-t[key]))) for s,t in zip(a['checks'],b['checks']))
        def summarize(x):
            return {k:x[k] for k in ('status','steps','mm','fz','touch','off','missing')}
        trials.append(dict(row=i,slot=a['slot'],pose=a['pose'],condition=a['kind'],pair=a['pair'],
                           native=summarize(a),chrome=summarize(b),max_qpos=diff('qpos'),max_u=diff('targets')))
    summary=dict(rows=len(trials),check_ms=[0,10,100,500,1000,1500],fused=all(x['fast'] for x in browser.values()),
                 review_flags={k:sum(t[k]['status']=='review' for t in trials) for k in ['chrome','native']},
                 gaps={k:sum(t[k]['missing']!=0 for t in trials) for k in ['chrome','native']},
                 differing_times=sum(t['native']['steps']!=t['chrome']['steps'] for t in trials),
                 max_step_diff=max(abs(t['native']['steps']-t['chrome']['steps']) for t in trials),
                 max_height_mm=max(abs(t['native']['mm']-t['chrome']['mm']) for t in trials),
                 max_vertical_force_n=max(abs(t['native']['fz']-t['chrome']['fz']) for t in trials),
                 max_u=max(t['max_u'] for t in trials),max_qpos=max(t['max_qpos'] for t in trials))
    print(json.dumps(summary,indent=2),file=sys.stderr)
    print('{\n  "summary": '+json.dumps(summary)+',\n  "trials": [\n    '+
          ',\n    '.join(json.dumps(t) for t in trials)+'\n  ]\n}')
if __name__=='__main__':main(*sys.argv[1:])
