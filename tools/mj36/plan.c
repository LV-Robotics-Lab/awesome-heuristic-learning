#include "world.c"
#include <math.h>

// The reference architecture contracts each update of a target angle.
EXPORT(dot_update) double dot_update(double x, double y, double z) {
  return fma(x, y, z);
}

// One row of mujoco.rollout: use mjSTATE_FULLPHYSICS and start with zero
// solver warm-start acceleration for every batch of five physics steps.
EXPORT(imagine) void imagine(double t) {
  d->time = t;
  mju_zero(d->qacc_warmstart, m->nv);
  step(5);
}
