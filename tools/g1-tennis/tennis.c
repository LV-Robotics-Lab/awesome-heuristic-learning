/* Bridge for the unmodified MuJoCo 3.6.0 dynamics kernel.
 * Views are double precision. The Python referee reads contacts after
 * each 0.5 ms step, including very short approaches to the strings. */
#include <stdlib.h>
#include <mujoco/mujoco.h>
#define API(name) __attribute__((export_name(#name)))
#define NC 128
static mjModel *m;
static mjData *d;
static unsigned char input[512*1024];
static double snap[2+mjNWARNING+3*NC];

API(buffer) void* buffer(void) {return input;}

API(start) int start(int n) {
  if (n<1 || n>(int)sizeof(input)) return -1;
  if (d) mj_deleteData(d);
  if (m) mj_deleteModel(m);
  d=NULL;
  m=mj_loadModelBuffer(input,n);
  if (!m || m->opt.timestep!=0.0005) return -2;
  d=mj_makeData(m);
  return d ? mj_version() : -3;
}

API(view) double *view(int field) {
  switch(field) {
    case 0: return m->body_mass;
    case 1: return m->body_ipos;
    case 2: return m->dof_armature;
    case 3: return m->dof_frictionloss;
    case 4: return m->pair_friction;
    case 5: return m->pair_solref;
    case 6: return d->qpos;
    case 7: return d->qvel;
    case 8: return d->ctrl;
    case 9: return d->xfrc_applied;
    case 10: return d->mocap_pos;
    case 11: return d->xpos;
    case 12: return d->xquat;
    case 13: return d->xmat;
    case 14: return snap;
  }
  return NULL;
}
API(integrate) int integrate(int op) {
  switch (op) {
    case 0: mj_step(m,d); break;
    case 1: mj_forward(m,d); break;
    case 2: mj_resetData(m,d); break;
    case 3: mj_setConst(m,d); break;
    default: return -1;
  }
  if (d->ncon>NC || mjNWARNING!=8) return -2;
  snap[0]=d->time; snap[1]=d->ncon;
  for (int i=0;i<mjNWARNING;++i) snap[2+i]=d->warning[i].number;
  for (int i=0;i<d->ncon;++i) {
    snap[10+i]=d->contact[i].geom[0];
    snap[10+NC+i]=d->contact[i].geom[1];
    snap[10+2*NC+i]=d->contact[i].dist;
  }
  return d->ncon;
}
