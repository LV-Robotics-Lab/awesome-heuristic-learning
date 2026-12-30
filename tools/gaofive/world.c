// One simulator and a separate camera-independent drawing state. Inputs are
// precompiled MJBs with checked digests. No filesystem access or plugins.
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include "engine/engine_io.h"

#define EXPORT(key) __attribute__((export_name(#key)))
static mjModel *model;
static mjData *state, *view;

EXPORT(alloc) void *alloc(int size) { return malloc(size); }
EXPORT(start) int start(const void *bytes, int size) {
  model = mj_loadModelBuffer(bytes, size);
  free((void*)bytes);
  if (!model) return -1;
  state = mj_makeData(model);
  view = mj_makeData(model);
  return state && view ? mj_version() : -2;
}
EXPORT(reset) void reset(void) { mj_resetData(model, state); }
EXPORT(step) void step(void) { mj_step(model, state); }
EXPORT(forward) void forward(void) { mj_forward(model, state); }
EXPORT(view) void draw(void) { mj_fwdPosition(model, view); }
EXPORT(qdraw) double *qdraw(void) { return view->qpos; }
EXPORT(pdraw) double *pdraw(void) { return view->geom_xpos; }
EXPORT(rdraw) double *rdraw(void) { return view->geom_xmat; }
EXPORT(dt) double dt(void) { return model->opt.timestep; }
EXPORT(elapsed) double elapsed(void) { return state->time; }
EXPORT(ngeom) int ngeom(void) { return model->ngeom; }
EXPORT(nq) int nq(void) { return model->nq; }
EXPORT(nu) int nu(void) { return model->nu; }
EXPORT(ncon) int ncon(void) { return state->ncon; }
EXPORT(contact) int contact(int i, int second) {
  if (i<0 || i>=state->ncon) return -1;
  int geom = state->contact[i].geom[!!second];
  return geom<0 ? -1 : model->geom_bodyid[geom];
}
EXPORT(warnings) int warnings(void) {
  int n=0;
  for (int i=0; i<mjNWARNING; ++i) n += state->warning[i].number;
  return n;
}
#define FIELD(name) EXPORT(name) double *name(void){return state->name;}
FIELD(qpos)
FIELD(qvel)
FIELD(ctrl)
FIELD(xpos)
FIELD(xmat)
FIELD(xfrc_applied)
FIELD(geom_xpos)
FIELD(geom_xmat)
EXPORT(sizes) double *sizes(void){return model->geom_size;}
EXPORT(colors) float *colors(void){return model->geom_rgba;}
EXPORT(batch) void batch(void){mj_step(model,state);mj_step(model,state);}
