#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"

#define SHOW(symbol) __attribute__((export_name(#symbol)))

// Same ordering as the upstream no-pool path.
int mju_numThread(const mjData *d) { return 1; }
void mju_threadpool(mjData *d, int count) {
  if (count || d->threadpool) __builtin_trap();
}
void mju_dispatch(const mjModel *m, mjData *d, mjTaskFunc fn, void *arg, int count) {
  for (int i = 0; i < count; ++i) fn(m, d, arg, 0, i);
}

// The program calls the engine serially. Each Python model supplies its
// mutable collision fields on entry. The 36 high-resolution meshes and the
// rest of the static model are shared. mjData and its solver state never are.
static mjModel *world;
static _Alignas(64) double box[1024 * 1024];
SHOW(scratch) double *scratch(void) { return box; }
SHOW(capacity) int capacity(void) { return sizeof(box); }
SHOW(version) int version(void) { return mj_version(); }
SHOW(allocate) void *alloc_bytes(int n) { return malloc(n); }
SHOW(load) void load_model(void *file, int n, int ng, int nw) {
  if (world) mj_deleteModel(world);
  world = mj_loadModelBuffer(file, n);
  free(file);
  if (!world || world->nq != 36 || world->nv != 35 || world->nu != 29 ||
      world->nbody != 31 || world->ngeom != ng || world->body_bvhnum[0] != nw ||
      world->body_bvhadr[0] || world->opt.timestep != .005) __builtin_trap();
}
SHOW(model) mjModel *model_address(void) { return world; }
SHOW(newData) mjData *make_data(void) { return mj_makeData(world); }
SHOW(deleteData) void delete_data(mjData *d) { mj_deleteData(d); }

#define FIELD(X,N) do { \
  if (write) mju_copy((X), p, (N)); \
  else mju_copy(p, (X), (N)); \
  p += (N); \
} while(0)
SHOW(modelFields) int model_fields(int write) {
  mjModel *m = world;
  const int n = m->ngeom;
  double *p = box;
  FIELD(m->geom_pos, n*3);
  FIELD(m->geom_size, n*3);
  FIELD(m->geom_aabb, n*6);
  FIELD(m->geom_rbound, n);
  FIELD(m->bvh_aabb, m->body_bvhnum[0]*6);
  int *fields[] = {m->geom_contype, m->geom_conaffinity};
  for (int j = 0; j < 2; j++) for (int i = 0; i < n; i++) {
    if (write) fields[j][i] = (int)*p;
    else *p = fields[j][i];
    p++;
  }
  return (int)(p-box);
}
SHOW(dataFields) int data_fields(mjData *d, int write) {
  double *p=box;
  FIELD(d->qpos, 36);
  FIELD(d->qvel, 35);
  FIELD(d->ctrl, 29);
  if (!write) {
    FIELD(d->qfrc_bias, 35);
    FIELD(d->xpos, 31*3);
    FIELD(d->xmat, 31*9);
    FIELD(d->geom_xpos, world->ngeom*3);
    FIELD(d->subtree_com, 31*3);
    FIELD(d->subtree_linvel, 31*3);
    FIELD(d->subtree_angmom, 31*3);
    for (int i = 3; i <= 5; ++i) *p++ = d->warning[i].number;
    *p++ = d->ncon;
    if (d->ncon > 4096) __builtin_trap();
    for (int i=0; i<d->ncon; i++) {
      const mjContact *c=d->contact+i;
      *p++=c->geom[0]; *p++=c->geom[1];
      mju_copy3(p,c->pos); p+=3;
      mju_copy(p,c->frame,9); p+=9;
    }
  }
  return (int)(p-box);
}
#undef FIELD

SHOW(execute) void execute(int op, mjData *d) {
  switch(op) {
    case 0: mj_resetData(world,d); break;
    case 1: mj_kinematics(world,d); break;
    case 2: mj_forward(world,d); break;
    case 3: mj_step(world,d); break;
    case 4: mj_fwdPosition(world,d); break;
    case 5: mj_fwdVelocity(world,d); break;
    case 6: mj_subtreeVel(world,d); break;
    case 7: mj_fullM(world,d,box); break;
    default: __builtin_trap();
  }
}

SHOW(contacts) void contact_force(mjData *d,int i) {
  if (i<0 || i>=d->ncon) __builtin_trap();
  mj_contactForce(world,d,i,box);
}
SHOW(jac) void jac(mjData *d, int body, int dot) {
  if (body<0 || body>=31) __builtin_trap();
  if (dot) mj_jacDot(world,d,box+3,box+108,box,body);
  else mj_jac(world,d,box+3,box+108,box,body);
}
SHOW(ray) void ray(mjData *d,int n,int body,int fixed,double cutoff) {
  if (n<=0 || n>65536 || body < -1 || body>=31) __builtin_trap();
  mjtByte *group=(mjtByte*)(box+3+3*n);
  mj_multiRay(world,d,box,box+3,group,fixed,body,(int*)(box+4+4*n),box+4+3*n,NULL,n,cutoff);
}
SHOW(quat) void quat(int op,double scale) {
  if (op==0) mju_quat2Mat(box+8,box);
  else if (op==1) mju_mulQuat(box+8,box,box+4);
  else if (op==2) mju_quatIntegrate(box,box+4,scale);
  else __builtin_trap();
}
SHOW(draw) void draw(mjData *d) {
  mju_copy(d->qpos,box,36);
  mj_kinematics(world,d);
  mju_copy(box,d->xpos,3*31);
  mju_copy(box+3*31,d->xmat,9*31);
}
