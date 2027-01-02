"""Expose equality constraints and full contact positions in our shared MuJoCo build."""
from pathlib import Path
import argparse, importlib.util, tempfile
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/code2control'
spec = importlib.util.spec_from_file_location('mj315', HERE.parent/'mj315/build.py')
mj315 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mj315)

GLUE = """
FIELD(data, eq_active)
SHOW(gravity) double *gravity(void) { return model->opt.gravity; }
FIELD(data, qfrc_applied)
FIELD(data, qacc_warmstart)
SHOW(contact_pos) double contact_pos(int i, int j) {
  if (i < 0 || i >= data->ncon || j < 0 || j >= 3) __builtin_trap();
  return data->contact[i].pos[j];
}
SHOW(distance) double distance(int a, int b, double limit) {
  if (a < 0 || b < 0 || a >= model->ngeom || b >= model->ngeom) __builtin_trap();
  return mj_geomDistance(model, data, a, b, limit, NULL);
}
"""

if __name__ == '__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('sdk',type=Path)
    ap.add_argument('mujoco',type=Path)
    ap.add_argument('ccd',type=Path)
    args=ap.parse_args()
    def save(name, data):
        if name.endswith('.bin'):
            (OUT/name).write_bytes(data)
        if name=='build.js':
            (OUT/name).write_bytes(data.replace(b'tools/mj315/',b'tools/code2control/'))
    with tempfile.TemporaryDirectory() as t:
        root=Path(t)
        mj315.HERE=root/'tools'
        mj315.HERE.mkdir()
        for name in ('friction.c','fused.c'):
            (mj315.HERE/name).symlink_to(HERE.parent/'mj315'/name)
        (root/'mj36').symlink_to(HERE.parent/'mj36',target_is_directory=True)
        (mj315.HERE/'world.c').write_text((HERE.parent/'mj315/world.c').read_text()+GLUE)
        mj315.build(args.sdk.resolve()/'bin/clang',args.mujoco.resolve(),args.ccd.resolve(),root,save)
