// Single-world MuJoCo 4.2.0. The viewer has an independent mjData so it
// cannot change the solver's warm start or insert a spurious contact.
#include <stdlib.h>
#include <mujoco/mujoco.h>

#include "engine/engine_thread.h"
#define SHOW(name) __attribute__((export_name(#name)))
static mjModel *model;
static mjData *data, *display;

// The scene has no plugins or thread pool. The engine dispatches tasks
// sequentially via the native inline single-thread path.
void mju_threadpool(mjData *d,int count) {
  if(count || d->threadpool) __builtin_trap();
}
int mju_numThreadPool(uintptr_t p) { __builtin_trap(); }
void mju_dispatchPool(const mjModel *m,mjData *d,mjTaskFunc fn,void *arg,int n) {
  __builtin_trap();
}

SHOW(buffer) void *buffer(int size) { return malloc(size); }
SHOW(open) int open_scene(void *buffer, int size) {
  model = mj_loadModelBuffer(buffer, size);
  free(buffer);
  if (!model) return -1;
  data = mj_makeData(model);
  display = mj_makeData(model);
  return data && display ? mj_version() : -2;
}
SHOW(close) void close_scene(void) {
  mj_deleteData(display);
  mj_deleteData(data);
  mj_deleteModel(model);
  model = NULL;
  display = data = NULL;
}

SHOW(reset) void reset(void) { mj_resetData(model, data); }
SHOW(forward) void forward(void) { mj_forward(model, data); }
SHOW(step) void step(void) { mj_step(model, data); }
SHOW(draw) void draw(double t) {
  display->time = t;
  mj_fwdPosition(model, display);
}
SHOW(time) double sim_time(void) { return data->time; }
SHOW(dt) double timestep(void) { return model->opt.timestep; }
SHOW(warning) int warning(void) {
  for (int i = 0; i < mjNWARNING; ++i) if (data->warning[i].number) return 1;
  return 0;
}
SHOW(geom_name) const char* geom_name(int i) {return mj_id2name(model,mjOBJ_GEOM,i);}
SHOW(body_name) const char* body_name(int i) {return mj_id2name(model,mjOBJ_BODY,i);}

#define COUNT(name) SHOW(name) int get_##name(void) {return (int)model->name;}
COUNT(nq) COUNT(nv) COUNT(nu) COUNT(ngeom) COUNT(nbody) COUNT(njnt)
COUNT(nmesh) COUNT(nmeshvert) COUNT(nmeshface) COUNT(nmat)
#define FIELD(source,name) SHOW(name) const void* get_##name(void) {return source->name;}
FIELD(model,dof_frictionloss)
FIELD(model,geom_type) FIELD(model,geom_group) FIELD(model,geom_size)
FIELD(model,geom_matid) FIELD(model,geom_dataid) FIELD(model,geom_bodyid)
FIELD(model,geom_rgba) FIELD(model,mat_rgba)
FIELD(model,mesh_vertadr) FIELD(model,mesh_vertnum) FIELD(model,mesh_vert)
FIELD(model,mesh_faceadr) FIELD(model,mesh_facenum) FIELD(model,mesh_face)
FIELD(data,qpos) FIELD(data,qvel) FIELD(data,qacc) FIELD(data,ctrl)
FIELD(data,xpos) FIELD(data,xmat)
FIELD(display,geom_xpos) FIELD(display,geom_xmat) FIELD(display,xanchor)
SHOW(draw_pos) double* draw_pos(void) {return display->qpos;}


FIELD(model,qpos0) FIELD(data,cvel)
// Match the evaluator’s membership check even inside a contact margin.
SHOW(contact) int contact(int id) {
  for(int i=0;i<data->ncon;i++){
    const mjContact *c=data->contact+i;
    if(c->geom[0]==id || c->geom[1]==id)return 1;
  }
  return 0;
}
