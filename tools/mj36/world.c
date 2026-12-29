// One private MuJoCo 3.6 simulation per WASM instance. Only the bundled MJBs
// compiled from the pinned upstream scenes are accepted by the JS loader.
#include <stdlib.h>
#include <mujoco/mujoco.h>

#define EXPORT(name) __attribute__((export_name(#name)))
static mjModel *m;
static mjData *d;

EXPORT(buffer) void *buffer(int bytes) { return malloc(bytes); }
EXPORT(open) int start(void *bytes, int size) {
  m = mj_loadModelBuffer(bytes, size);
  free(bytes);
  if (!m) return -1;
  d = mj_makeData(m);
  if (!d) return -2;
  return mj_version();
}

EXPORT(reset) void reset(void) { mj_resetData(m, d); }
EXPORT(forward) void forward(void) { mj_forward(m, d); }
EXPORT(step) void step(int n) {
  for (int i = 0; i < n; ++i) mj_step(m, d);
}
EXPORT(post) void post(void) { mj_rnePostConstraint(m, d); }
EXPORT(qpos) double *qpos(void) { return d->qpos; }
EXPORT(qvel) double *qvel(void) { return d->qvel; }
EXPORT(ctrl) double *ctrl(void) { return d->ctrl; }
EXPORT(xpos) double *xpos(void) { return d->xpos; }
EXPORT(cfrc_ext) double *forces(void) { return d->cfrc_ext; }
EXPORT(nq) int nq(void) { return m->nq; }
EXPORT(nv) int nv(void) { return m->nv; }
EXPORT(nu) int nu(void) { return m->nu; }
EXPORT(nbody) int nbody(void) { return m->nbody; }
EXPORT(time) double get_time(void) { return d->time; }
