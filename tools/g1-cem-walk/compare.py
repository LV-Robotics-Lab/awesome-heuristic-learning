"""Compare the independent rollouts, measuring drift instead of assuming identical solver paths."""
import csv
import json
from pathlib import Path
import argparse
import numpy as np
from prepare import PINS, DEMO, digest

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('workspace',type=Path)
root=parser.parse_args().workspace.resolve()
audit=root/'audit'
exam=(root/'src'/DEMO/'artifacts/evaluation.json').read_bytes()
assert digest(exam)==PINS['exam']
source=json.loads(exam)['trials']
native,browser=[json.loads((audit/n).read_text()) for n in ('baseline.json','chrome.json')]
assert browser['sha']==native['sha']==PINS['files']['artifacts/selected.json'][1]
print('Native',native['versions'],'Chrome',browser['version'],browser['versions'])
assert len(source)==len(native['out'])==len(browser['out'])==4
summary=[]
for i,(ref,n,w) in enumerate(zip(source,native['out'],browser['out'])):
    assert n['initial']['name']==w['initial']['name']
    gaps=[float(np.max(np.abs(np.subtract(n['initial'][k],w['initial'][k])))) for k in ('rpy_deg','velocity')]
    assert max(gaps)<1e-14
    for j,key in enumerate(('baseline','learned')):
        original=ref[key]
        native_score=n['result'][j]
        web_score=w['result'][j]
        a,b=native_score['metrics'],web_score['metrics']
        assert a['initial']==n['initial'] and b['initial']==w['initial']
        assert a['initial']['name']==original['initial']['name']
        for field in ('rpy_deg','velocity'):
            np.testing.assert_allclose(a['initial'][field],original['initial'][field],rtol=0.,atol=1e-14)
        assert native_score['published_passed']==native_score['passed']==web_score['passed']
        if j:assert web_score['passed']==ref['meets_goal']
        for k in ('fell','alternating_steps','effective_landings'):
            assert a[k]==b[k]==original[k]
        assert [v['foot'] for v in a['landings']]==[v['foot'] for v in b['landings']]
        raw,trial=[np.fromfile(audit/f'{kind}-{i}-{j}.f64',dtype='<f8').reshape(-1,67) for kind in ('native','wasm')]
        assert raw.shape==trial.shape==(5000,67) and np.isfinite(raw).all() and np.isfinite(trial).all()
        d=np.abs(raw-trial)
        pos=np.linalg.norm(d[:,:3],axis=1)
        mismatch=((raw[:,65:]>=15.)!=(trial[:,65:]>=15.))
        different=np.flatnonzero(np.max(d[:,:36],axis=1)>1e-6)
        timing=[abs(x['time_s']-y['time_s']) for x,y in zip(a['landings'],b['landings'])]
        summary.append(dict(start=w['initial']['name'],policy=key,steps=len(raw),
            passed=web_score['passed'],landings=b['effective_landings'],alternations=b['alternating_steps'],
            native_m=a['forward_m'],browser_m=b['forward_m'],
            max_start_angle_delta_deg=gaps[0],max_start_twist_delta=gaps[1],
            native_vs_published_dx_m=abs(a['forward_m']-original['forward_m']),
            browser_vs_native_dx_m=abs(b['forward_m']-a['forward_m']),
            native_slip_mps=a['slip_speed_mps'],browser_slip_mps=b['slip_speed_mps'],
            browser_max_stance_m=b['max_stance_slip_m'],browser_total_slip_m=b['support_slip_m'],
            max_root_xyz_m=float(np.max(pos)),max_joint_rad=d[:,7:36].max(),
            max_torque_Nm=d[:,36:65].max(),max_load_N=d[:,65:].max(),foot_sample_disagreements=int(mismatch.sum()),
            max_landing_delta_ms=1000*max(timing) if timing else '',
            first_qpos_delta_over_1e_minus_6_at_tick=int(different[0])+1 if len(different) else '',
            python_lines=w['events'][j],python_calls=w['calls'][j]))
with (audit/'results.csv').open('w',newline='') as handle:
    writer=csv.DictWriter(handle,fieldnames=summary[0].keys(),lineterminator='\n')
    writer.writeheader()
    writer.writerows(summary)
for k in list(summary[0])[8:]:
    print(k,max(r[k] for r in summary if r[k]!=''))
