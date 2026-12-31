// Only the hash-pinned, in-memory model from demo.model() can be loaded.
// Rendering reuses a scratch mjData object independent of the simulation.
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>

#define EXPORT(fn) __attribute__((export_name(#fn)))
static mjModel* m;
static mjData* d;
static mjData* draw;
static double poses[2][31][7];
static double rotation[9];

EXPORT(allocate) void *allocate(int n) {return malloc(n);}
EXPORT(open) int start(void* buf, int n) {
  m=mj_loadModelBuffer(buf,n);
  free(buf);
  if(!m||m->nbody!=31||m->nq!=36||m->nv!=35||m->nu!=29||m->opt.timestep!=.005) return -1;
  d=mj_makeData(m);
  draw=mj_makeData(m);
  return (d&&draw) ? mj_version() : -2;
}
EXPORT(state) double *state(void) {return d->qpos;}
EXPORT(velocity) double *velocity(void) {return d->qvel;}
EXPORT(limits) double *limits(void) {return m->jnt_range+2;}
EXPORT(goal) double *goal(void) {return d->ctrl;}
EXPORT(time) double time_s(void) {return d->time;}
EXPORT(reset) void reset(void) {mj_resetData(m,d);}
EXPORT(forward) void forward(void) {mj_forward(m,d);}
EXPORT(step) int step(void) {
  mj_step(m,d);
  for (int i=0; i<mjNWARNING; ++i) if(d->warning[i].number) return 1+i;
  return 0;
}
EXPORT(rot) double *rot(const double *q) {mju_quat2Mat(rotation,q);return rotation;}
EXPORT(diff) void diff(const double *q1, const double *q0) {
  mju_subQuat(d->qvel+3,q1,q0);
}
EXPORT(display) double *display(const double *q, int slot) {
  if(slot<0 || slot>1) return NULL;
  memcpy(draw->qpos,q,36*sizeof(double));
  mj_kinematics(m,draw);
  for(int i=0; i<31; i++){
    memcpy(poses[slot][i],draw->xpos+3*i,3*sizeof(double));
    memcpy(poses[slot][i]+3,draw->xquat+4*i,4*sizeof(double));
  }
  return &poses[slot][0][0];
}
