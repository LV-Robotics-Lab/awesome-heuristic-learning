// Bind only the model fields and operations used by the pinned X2 and T2 packages.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"
#include "trace.h"

#ifndef ROBOT_BODIES
#define ROBOT_BODIES 35
#define ROBOT_GEOMS 34
#endif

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
SHOW(load) mjModel *load_model(int size) {
  mjModel *m = mj_loadModelBuffer(buffer, size);
  if (!m || m->nq != 38 || m->nv != 37 || m->nu != 31 || m->nbody != ROBOT_BODIES ||
      m->ngeom != ROBOT_GEOMS || m->opt.timestep != .005 || mj_isSparse(m)) __builtin_trap();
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
#ifdef VARIABLE_GROUND
  FIELD(m->dof_frictionloss, m->nv);
  FIELD(m->geom_quat, 4*m->ngeom);
  FIELD(m->geom_pos, 3*m->ngeom);
  for (int i=0; i<m->ngeom; ++i) {
    if (to_c) m->geom_sameframe[i] = (mjtByte) *b++;
    else *b++ = m->geom_sameframe[i];
  }
#endif
  return b-buffer;
}

SHOW(dataFields) int data_fields(mjData *d, int to_c) {
  double *b = buffer;
  FIELD(d->qpos, 38);
  FIELD(d->qvel, 37);
  FIELD(d->ctrl, 31);
  FIELD(d->qacc_warmstart, 37);
  if (to_c) return b-buffer;
  FIELD(d->xpos, 3*ROBOT_BODIES);
  FIELD(d->xquat, 4*ROBOT_BODIES);
  FIELD(d->geom_xpos, 3*ROBOT_GEOMS);
  FIELD(d->actuator_force, 31);
  for (int i = 0; i < mjNWARNING; ++i) *b++ = d->warning[i].number;
  *b++ = d->time;
  *b++ = d->ncon;
  return b-buffer;
}

SHOW(bodyVelocity) void body_velocity(mjModel *m, mjData *d) {
  for (int i = 0; i < ROBOT_BODIES; i++)
    mj_objectVelocity(m, d, mjOBJ_XBODY, i, buffer + 6*i, 0);
}
SHOW(quatMatrix) void quat_matrix(void) { mju_quat2Mat(buffer + 4, buffer); }
SHOW(mulQuat) void mul_quat(void) { mju_mulQuat(buffer + 8, buffer, buffer + 4); }
SHOW(differentiate) void differentiate(mjModel *m, double dt) {
  mj_differentiatePos(m, buffer + 76, dt, buffer, buffer + 38);
}
// Reference and robot geometry share a private drawing state, never the solver's warm start.
SHOW(draw) void draw(mjModel *m, mjData *d) {
  mju_copy(d->qpos, buffer, 38);
  mj_kinematics(m, d);
  mju_copy(buffer, d->xpos, 3*ROBOT_BODIES);
  mju_copy(buffer + 3*ROBOT_BODIES, d->xmat, 9*ROBOT_BODIES);
}
