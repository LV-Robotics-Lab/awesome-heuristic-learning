// Single-world MuJoCo 4.2.0. The viewer has an independent mjData so it
// cannot change the solver's warm start or insert a spurious floor contact.
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include <math.h>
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

static int control_calls, floor_set;
static void contacts(const mjModel *m,mjData *d) {
  if(d != data) return;
  ++control_calls;
  for(int i=0;i<d->ncon;++i) {
    const mjContact *c=d->contact+i;
    // As in the upstream scorer, count contacts even inside the margin.
    if(c->geom[0]==0) floor_set |= 1 << c->geom[1];
    else if(c->geom[1]==0) floor_set |= 1 << c->geom[0];
  }
}
SHOW(begin) void begin(void) {control_calls=floor_set=0;}
SHOW(calls) int calls(void) {return control_calls;}
SHOW(floor_mask) int floor_mask(void) {return floor_set;}
SHOW(buffer) void* buffer(int n) {return malloc(n);}
SHOW(open) int open_scene(void* bytes, int n) {
  model=mj_loadModelBuffer(bytes,n);
  free(bytes);
  if(!model || model->ngeom!=5 || model->nq!=6 || model->nu!=3 ||
     model->opt.integrator!=mjINT_RK4) return -1;
  data=mj_makeData(model);
  display=mj_makeData(model);
  return data && display ? mj_version() : -2;
}
SHOW(close) void close_scene(void) {
  mjcb_control=NULL;
  mj_deleteData(display);
  mj_deleteData(data);
  mj_deleteModel(model);
  model=NULL; data=display=NULL;
}
SHOW(reset) void reset(void) {mjcb_control=NULL; mj_resetData(model,data); begin();}
SHOW(forward) void forward(void) {mj_forward(model,data); mjcb_control=contacts;}
SHOW(step) void step(void) {mj_step(model,data);}
SHOW(post) void post(void) {mj_rnePostConstraint(model,data);}
SHOW(draw) void draw(double time) {display->time=time;mj_fwdPosition(model,display);}
SHOW(time) double sim_time(void) {return data->time;}
SHOW(dt) double timestep(void) {return model->opt.timestep;}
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

SHOW(uniform) double uniform(double x) {return fma(0.01,x,-0.005);}
