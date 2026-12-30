"""Prepare the MIT source snapshot and unmodified benchmark textures for the web build."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
from mj_demo.env_color_jepa import ensure_color_textures
from native import ROOT, BY_SEED, LOG, scenario
from mj_demo.eval_color_3kb import build_scenarios

DIST=Path(__file__).resolve().parents[2]/'docs/lab/jepa3d'
SHA='853ad169aab6ade81a75749ee9ff09e9aecff7a8'
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def package():
    DIST.mkdir(exist_ok=True,parents=True)
    assert LOG['meta']['mujoco_version']=='4.2.0'
    assert all(sc==scenario(sc.seed) for sc in build_scenarios())
    assert len(BY_SEED)==200 and all(sc['max_steps']==750 and sc['word']=='JEPA' and
        sc['perturb']==(k>=70100) and sc['perturb_count']==(1+k%2 if k>=70100 else 0)
        for k,sc in BY_SEED.items())
    assert [k for k,r in BY_SEED.items() if not r['success']]==[70094]
    shutil.copyfile(ROOT/'LICENSE',DIST/'LICENSE-DrErwin.txt')
    for f in ('policy_color_3kb','mjcf_builder','env_mujoco','env_color_jepa','textures'):
        shutil.copyfile(ROOT/'mj_demo'/f'{f}.py',DIST/f'{f}.py')
    for img in ensure_color_textures().values():
        shutil.copyfile(img,DIST/img.name)
    # Preserve author measurements as a separate display-only control. They never reach the program.
    steps=[int(r['steps']) * (1 if r['success'] else -1) for _,r in sorted(BY_SEED.items())]
    assert all(0<abs(k)<=750 for k in steps)
    (DIST/'reported.js').write_text('// DrErwin, results/mj_color_3kb_results.json at '+SHA+'\n'
        '// Index = seed - 70000. A negative sign denotes a failed author trial.\n'
        'export const steps='+json.dumps(steps,separators=(',',':'))+';\n')
    manifest={p.name:digest(p) for p in sorted(DIST.iterdir()) if p.suffix in ('.py','.png','.bin')}
    assert manifest['policy_color_3kb.py']==LOG['policy_sha256']
    (DIST/'digests.js').write_text("export const revision='"+SHA+"';\nexport const files="+json.dumps(manifest,indent=2)+";\n")
if __name__=='__main__':package()
