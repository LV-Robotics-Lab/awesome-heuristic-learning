// One private 3.15.0 MuJoCo world per instance. The viewer gets a second
// mjData, so drawing a frame cannot disturb the solver's warm start.
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"

#define SHOW(name) __attribute__((export_name(#name)))
static mjModel *model;
static mjData *data, *display;

// These scenes are single-threaded and have no plugins. Dispatch tasks in
// the same order as the no-pool branch of engine_thread.cc.
int mju_numThread(const mjData *d) { return 1; }
void mju_threadpool(mjData *d, int count) {
  if (count || d->threadpool) __builtin_trap();
}
void mju_dispatch(const mjModel *m, mjData *d, mjTaskFunc task, void *arg, int count) {
  for (int i = 0; i < count; ++i) task(m, d, arg, 0, i);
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
SHOW(contact) int contact(int geom) {
  for (int i = 0; i < data->ncon; ++i) {
    const mjContact *c = data->contact + i;
    if (c->dist <= 0 && (c->geom[0] == geom || c->geom[1] == geom)
        && model->geom_bodyid[c->geom[0]] && model->geom_bodyid[c->geom[1]]) return 1;
  }
  return 0;
}
SHOW(geom_name) const char *geom_name(int i) { return mj_id2name(model, mjOBJ_GEOM, i); }
SHOW(body_name) const char *body_name(int i) { return mj_id2name(model, mjOBJ_BODY, i); }

#define COUNT(name) SHOW(name) int get_##name(void) { return (int)model->name; }
COUNT(nq) COUNT(nv) COUNT(nu) COUNT(ngeom) COUNT(nbody)
COUNT(nmesh) COUNT(nmeshvert) COUNT(nmeshface) COUNT(nmat)
#define FIELD(source, name) SHOW(name) const void *get_##name(void) { return source->name; }
FIELD(model, dof_frictionloss)
FIELD(model, geom_friction) FIELD(model, geom_priority)
FIELD(data, xfrc_applied) FIELD(data, sensordata) COUNT(nsensordata)
FIELD(model, geom_type) FIELD(model, geom_group) FIELD(model, geom_size)
FIELD(model, geom_matid) FIELD(model, geom_dataid) FIELD(model, geom_bodyid)
FIELD(model, geom_rgba) FIELD(model, mat_rgba)
FIELD(model, mesh_vertadr) FIELD(model, mesh_vertnum) FIELD(model, mesh_vert)
FIELD(model, mesh_faceadr) FIELD(model, mesh_facenum) FIELD(model, mesh_face)
FIELD(data, qpos) FIELD(data, qvel) FIELD(data, qacc) FIELD(data, ctrl)
FIELD(data, xpos) FIELD(data, xmat)
FIELD(display, geom_xpos) FIELD(display, geom_xmat)
SHOW(draw_pos) double *draw_pos(void) { return display->qpos; }

// Read the current contact manifold without advancing data. Separate hand vs
// object contacts from object vs object contacts, including depth in metres.
SHOW(ncon) int contact_count(void) { return data->ncon; }
SHOW(contact_geom) int contact_geom(int i, int side) {
  if ((unsigned)i >= data->ncon || (unsigned)side > 1) return -1;
  return data->contact[i].geom[side];
}
SHOW(contact_dist) double contact_dist(int i) {
  if ((unsigned)i >= data->ncon) return 1e10;
  return data->contact[i].dist;
}

// A fresh WASM instance defaults to the historical solver's contractions.
// Opt in before loading a model whose native reference uses arm64 dot blocks.
int arm64_dot_blocks = 0;
SHOW(arm64_dot) void arm64_dot(void) { arm64_dot_blocks = 1; }
