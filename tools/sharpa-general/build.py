"""Reuse the Sharpa 3.6 WebAssembly build with multi-piece contact support."""
from pathlib import Path
import argparse
import importlib.util
import tempfile
import hashlib
import json

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1]/'docs/lab/sharpa-general'
spec = importlib.util.spec_from_file_location('wave', HERE.parent/'sharpa/build.py')
wave = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wave)

def adapt():
    code = (HERE.parent/'sharpa/wave.c').read_text()
    def change(old, new):
        nonlocal code
        assert code.count(old)==1, old
        code=code.replace(old,new)
    change('mjOBJ_GEOM, "cube"', 'mjOBJ_GEOM, "part0"')
    change('mjOBJ_BODY, "cube"', 'mjOBJ_BODY, "object"')
    change('EXPORT(restart) int restart(void)', '''
static double initial[7];
EXPORT(release) double *release(void) { return initial; }
EXPORT(object_pos) double *object_pos(void) { return d->xpos + cube_body*3; }
EXPORT(object_rot) double *object_rot(void) { return d->xquat + cube_body*4; }
EXPORT(object_com) double *object_com(void) { return d->xipos + cube_body*3; }
EXPORT(restart) int restart(void)''')
    change('mj_resetData(m,d);', 'mj_resetData(m,d);\n  mju_copy(d->qpos+29,initial,7);')
    change('if (a!=cube && b!=cube) continue;', '''
    int A=m->geom_bodyid[a]==cube_body && m->geom_contype[a]!=0;
    int B=m->geom_bodyid[b]==cube_body && m->geom_contype[b]!=0;
    if (A==B) continue;''')
    change('force_z+=b==cube?', 'force_z+=B?')
    return code

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cc', default='clang')
    ap.add_argument('--mujoco',type=Path, required=True)
    ap.add_argument('--ccd',type=Path, required=True)
    args=ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        (root/'mj315').symlink_to(HERE.parent/'mj315', target_is_directory=True)
        wave.HERE=root/'general'
        wave.HERE.mkdir()
        (wave.HERE/'wave.c').write_text(adapt())
        wave.OUT=OUT
        wave.build(args.cc,args.mujoco,args.ccd,root)
