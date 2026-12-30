"""Condense the independent camera and motion check into a per-trial CSV."""
import csv
import json
from pathlib import Path
import sys

def rows(path):
    return [json.loads(line) for line in Path(path).read_text().splitlines() if line]

def main():
    native,web=map(rows,sys.argv[1:3])
    keys=('equalActions','equalShots','equalErrors','equalOutcome','equalGrip','equalSteps')
    rgb=errors=shots=channels=samples=reads=lifted=delta=0
    assert len(web)==len(native)==45
    output=Path(__file__).with_name('browser.csv')
    with output.open('w',newline='') as stream:
        log=csv.writer(stream,lineterminator='\n')
        log.writerow(('task','trial','native_ok','chrome_ok','errors','motor_updates','tool_commands',
                      'max_linear_delta_m','max_angle_delta_rad','top_reads','identical_top','wrist_reads',
                      'identical_wrist','different_wrist_channels','sampled_wrist_pixels','changed_sample_pixels',
                      'rescans','max_pose_error_mm','max_angle_error_deg','lifted','arms'))
        for n,w in zip(native,web,strict=True):
            assert n['seed']==w['seed'] and n['task']==w['task'] and n['index']==w['index']
            assert all(w[key] for key in keys)
            assert n['errors']==w['errors'] and n['ok']==w['ok']
            assert n['n']==w['n'] and n['shots']==w['shots']
            wrist=[f for f in w['pixels'] if f['name'].startswith('wrist')]
            top=[s==f[2] for s,f in zip(w['digests'],n['frames'],strict=True) if f[0]=='top']
            identical=sum(f['different']==0 for f in wrist)
            assert len(top)+len(wrist)==len(w['shots'])
            assert len(wrist)==sum(e[0]=='votes' for e in w['events'])
            assert w['sameRGB']==identical+sum(top)
            assert w['changedSamples']==0 and all(top)
            assert w['maxLinear']<1e-10 and w['maxAngular']<1e-10
            different=sum(f['different'] for f in wrist)
            delta+=different;channels+=sum(f['channels'] for f in wrist)
            samples+=68*len(wrist);reads+=sum(top)
            rgb+=w['sameRGB'];shots+=len(w['shots']);errors+=int(not w['ok'])
            log.writerow([w['task'],w['index'],int(n['ok']),int(w['ok']),' / '.join(w['errors']),
                          w['frames'],w['n'],f"{w['maxLinear']:.6g}",f"{w['maxAngular']:.6g}",
                          len(top),sum(top),len(wrist),identical,different,68*len(wrist),w['changedSamples'],
                          sum(e[0]=='retry' for e in w['events']),f"{w['worst'][0]*1000:.6g}",
                          f"{w['worst'][1]*180/3.141592653589793:.6g}",len(w['lifted']),len(w['arms'])])
    print('Matched',len(web),'outcomes,',errors,'failures')
    print('RGB frames',rgb,shots,'top',reads,'different wrist channels',delta,'of',channels,'sampled',samples)
    print('Tool commands',sum(w['n'] for w in web),'motor updates',sum(w['frames'] for w in web))
    print('Max component deltas',max(w['maxLinear'] for w in web),max(w['maxAngular'] for w in web))

if __name__=='__main__':
    main()
