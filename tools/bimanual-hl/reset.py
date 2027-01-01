"""Compare the full 20-tick reset, before either controller acts on camera data.

Each runtime creates its own initial state. The files supplied by Chrome
are measurements for this checker, never inputs to the showcase.
"""
import argparse
import json
from pathlib import Path
import sys
import numpy as np

from settings import HERE, episodes, prepare
from pixels import load, compare


def sample(arena, mode, spec):
    env=arena.ThreeStageArena(spec,mode=mode)
    original=env._physics_step
    rows=[]
    def check(phase):
        assert phase=='init_settle'
        result=original(phase)
        d=env._d
        row={k:getattr(d,k).reshape(-1).copy() for k in ('qpos','qvel','ctrl','xpos','site_xpos')}
        rows.append({**row,'ncon':d.ncon,'time':d.time})
        return result
    env._physics_step=check
    try:
        obs=env.reset()
        assert obs.privileged_geometry is None
    finally:
        env.close()
    assert len(rows)==20
    return rows


def main(src, native_dir, web_dir, folder, out):
    prepare(src)
    from hl import arena
    from hl.contract import ObservationMode
    read=lambda f:{v['index']:v for x in (folder/f).read_text().splitlines() if (v:=json.loads(x))['version']=='r13'}
    native,chrome=read('native.jsonl'),read('chrome.jsonl')
    cases=[]
    for index,(name,spec) in enumerate(episodes()):
        a=sample(arena,ObservationMode.FULL_CV,spec)
        b=json.loads((web_dir/f'{index}-reset.json').read_text())
        assert len(b)==20
        peaks={k:float(max(np.abs(u[k]-np.asarray(v[k])).max() for u,v in zip(a,b))) for k in a[0]}
        assert all(np.isfinite(v) for v in peaks.values())
        filename=f'{index}-r13.png'
        pix=compare(load(native_dir/filename),load(web_dir/filename))
        assert native[index]['label']==chrome[index]['label']==name
        assert native[index]['first']==pix['native_rgb']
        # The diagnostic runs use Python tracing. Compare the bytes read with
        # the independent untraced browser runs too.
        pix['same_browser_input']=chrome[index]['first']==pix['browser_rgb']
        cases.append(dict(index=index,label=name,peak_abs=peaks,pixels=pix))
        print(index,pix['same_browser_input'],round(pix['mean_abs'],6),peaks,flush=True)
    summary=dict(cases=len(cases),substeps=20*len(cases),peak_abs={
        k:max(x['peak_abs'][k] for x in cases) for k in cases[0]['peak_abs']},
        same_browser_input=sum(x['pixels']['same_browser_input'] for x in cases),
        same_native_rgb=sum(x['pixels']['native_rgb']==x['pixels']['browser_rgb'] for x in cases),
        camera_mae=float(np.mean([x['pixels']['mean_abs'] for x in cases])),
        peak_mae=max(x['pixels']['mean_abs'] for x in cases),
        within_2=float(np.mean([x['pixels']['within2'] for x in cases])))
    out.write_text(json.dumps({'summary':summary,'cases':cases},indent=2,allow_nan=False)+'\n')
    print(summary)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('upstream',type=Path)
    parser.add_argument('native_images',type=Path)
    parser.add_argument('browser_reset',type=Path)
    parser.add_argument('--folder',type=Path,default=HERE)
    parser.add_argument('--out',type=Path,default=HERE/'reset.json')
    args=parser.parse_args()
    main(args.upstream,args.native_images,args.browser_reset,args.folder,args.out)
