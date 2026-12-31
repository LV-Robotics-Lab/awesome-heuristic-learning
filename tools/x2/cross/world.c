// Bind only the model fields and operations used by the pinned cross-robot tracker.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"
#include "trace.h"

#define SHOW(symbol) __attribute__((export_name(#symbol)))

// Same ordering as the upstream no-pool path.
int mju_numThread(const mjData *d) { return 1; }
void mju_threadpool(mjData *d, int count) {
  if (count || d->threadpool) __builtin_trap();
}
void mju_dispatch(const mjModel *m, mjData *d, mjTaskFunc fn, void *arg, int count) {
  for (int i = 0; i < count; ++i) fn(m, d, arg, 0, i);
}

extern double controller_now(void);
void controller_clock(struct timespec *t) {
  const double sec = controller_now();
  t->tv_sec = (time_t) sec;
  t->tv_nsec = (long) ((sec - t->tv_sec) * 1e9);
}

// An ordered table of distinct (caller, callee) edges. Each parent is itself
// a complete path, so repeated calls from two contexts remain distinguishable.
typedef struct { int parent, func, count; } Path;
static Path table[192];
static int paths, parent;
int enter_kernel(int id) {
  int i;
  for (i = 1; i <= paths; ++i)
    if (table[i].parent == parent && table[i].func == id) break;
  if (i == sizeof(table)/sizeof(table[0])) __builtin_trap();
  if (i > paths) table[++paths] = (Path){parent, id, 0};
  ++table[i].count;
  return parent = i;
}
void leave_kernel(int *i) {
  if (*i != parent) __builtin_trap();
  parent = table[*i].parent;
}
SHOW(clearTrace) void clear_trace(void) {
  if (parent) __builtin_trap();
  paths = 0;
}
SHOW(trace) Path *trace(void) {
  table[0].count = paths;
  return table;
}

// All ndarray transfers are synchronous. Nothing escapes as an aliased view
// into the other WebAssembly instance.
static _Alignas(64) double buffer[512 * 1024];
SHOW(scratch) double *scratch(void) { return buffer; }
SHOW(capacity) int capacity(void) { return sizeof(buffer); }
SHOW(version) int version(void) { return mj_version(); }
static int nq, nv, nu, nb, ng, nj;
SHOW(load) mjModel *load_model(int size) {
  mjModel *m = mj_loadModelBuffer(buffer, size);
  if (!m || m->nq != KERNEL_V + 1 || m->nv != KERNEL_V || m->nu != KERNEL_V - 6 ||
      m->opt.timestep != .005 || mj_isSparse(m)) __builtin_trap();
  nq = m->nq; nv = m->nv; nu = m->nu; nb = m->nbody; ng = m->ngeom; nj = m->njnt;
  return m;
}
SHOW(copyModel) mjModel *clone_model(mjModel *m) { return mj_copyModel(NULL, m); }
SHOW(deleteModel) void delete_model(mjModel *m) { mj_deleteModel(m); }
SHOW(newData) mjData *make_data(mjModel *m) { return mj_makeData(m); }
SHOW(deleteData) void delete_data(mjData *d) { mj_deleteData(d); }
SHOW(execute) void execute(int op, mjModel *m, mjData *d) {
  switch (op) {
    case 0: mj_resetData(m, d); break;
    case 1: mj_setConst(m, d); break;
    case 2: mj_kinematics(m, d); break;
    case 3: mj_forward(m, d); break;
    case 4: mj_step(m, d); break;
    case 5: mj_comPos(m, d); break;
    default: __builtin_trap();
  }
}
#define FIELD(ptr, count) do { \
  if (to_c) memcpy(ptr, b, (count) * sizeof(double)); \
  else memcpy(b, ptr, (count) * sizeof(double)); \
  b += count; \
} while (0)

SHOW(modelFields) int model_fields(mjModel *m, int to_c) {
  double *b = buffer;
  FIELD(m->body_mass, m->nbody);
  FIELD(m->body_inertia, 3*m->nbody);
  FIELD(m->body_ipos, 3*m->nbody);
  FIELD(m->geom_friction, 3*m->ngeom);
  FIELD(m->actuator_gainprm, mjNGAIN*m->nu);
  FIELD(m->actuator_biasprm, mjNBIAS*m->nu);
  FIELD(m->actuator_forcerange, 2*m->nu);
  FIELD(m->geom_quat, 4*ng);
  FIELD(m->geom_pos, 3*ng);
  FIELD(m->geom_solimp, mjNIMP*ng);
  FIELD(m->dof_frictionloss, nv);
  FIELD(m->body_subtreemass, nb);
  // Keep flags as integer arrays on the Python side.
  for (int i=0; i<ng; ++i, ++b) {
    if (to_c) m->geom_contype[i] = (int)*b;
    else *b = m->geom_contype[i];
  }
  for (int i=0; i<ng; ++i, ++b) {
    if (to_c) m->geom_conaffinity[i] = (int)*b;
    else *b = m->geom_conaffinity[i];
  }
  for (int i=0; i<ng; ++i, ++b) {
    if (to_c) m->geom_sameframe[i] = (int)*b;
    else *b = m->geom_sameframe[i];
  }
  return b-buffer;
}

SHOW(dataFields) int data_fields(mjData *d, int to_c) {
  double *b = buffer;
  FIELD(d->qpos, nq);
  FIELD(d->qvel, nv);
  FIELD(d->ctrl, nu);
  FIELD(d->qacc_warmstart, nv);
  if (to_c) return b-buffer;
  FIELD(d->xpos, 3*nb);
  FIELD(d->xquat, 4*nb);
  FIELD(d->geom_xpos, 3*ng);
  FIELD(d->actuator_force, nu);
  FIELD(d->xaxis, 3*nj);
  FIELD(d->xanchor, 3*nj);
  FIELD(d->subtree_com, 3*nb);
  for (int i = 0; i < mjNWARNING; ++i) *b++ = d->warning[i].number;
  *b++ = d->time;
  *b++ = d->ncon;
  return b-buffer;
}

SHOW(bodyVelocity) void body_velocity(mjModel *m, mjData *d) {
  for (int i = 0; i < nb; i++)
    mj_objectVelocity(m, d, mjOBJ_XBODY, i, buffer + 6*i, 0);
}
SHOW(quatMatrix) void quat_matrix(void) { mju_quat2Mat(buffer + 4, buffer); }
SHOW(matQuat) void mat_quat(void) { mju_mat2Quat(buffer + 9, buffer); }
SHOW(mulQuat) void mul_quat(void) { mju_mulQuat(buffer + 8, buffer, buffer + 4); }
SHOW(differentiate) void differentiate(mjModel *m, double dt) {
  mj_differentiatePos(m, buffer + 2*nq, dt, buffer, buffer + nq);
}
// Reference and robot geometry share a private drawing state, never the solver's warm start.
SHOW(draw) void draw(mjModel *m, mjData *d) {
  mju_copy(d->qpos, buffer, nq);
  mj_kinematics(m, d);
  mju_copy(buffer, d->xpos, 3*nb);
  mju_copy(buffer + 3*nb, d->xmat, 9*nb);
}
