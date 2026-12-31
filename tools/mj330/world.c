// Single-threaded MuJoCo 3.3.0. The renderer has its own data.
#include <stdlib.h>
#include <mujoco/mujoco.h>

#define SHOW(name) __attribute__((used,export_name(#name)))
static mjModel *model;
static mjData *data, *display;

SHOW(buffer) void *buffer(int size) { return malloc(size); }
static char diagnosis[4096];
SHOW(xml) int read_scene(char *path) {
  if (model) { free(path); return -3; }
  diagnosis[0] = 0;
  model = mj_loadXML(path, NULL, diagnosis, sizeof(diagnosis));
  free(path);
  if (!model) return -1;
  data = mj_makeData(model);
  display = mj_makeData(model);
  return data && display ? mj_version() : -2;
}
SHOW(diagnosis) const char *get_diagnosis(void) { return diagnosis; }
SHOW(close) void close_scene(void) {
  if (!model) return;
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
  mju_copy(display->mocap_pos, data->mocap_pos, 3*model->nmocap);
  mju_copy(display->mocap_quat, data->mocap_quat, 4*model->nmocap);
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


COUNT(njnt) COUNT(nsite) COUNT(nmocap) COUNT(neq) COUNT(na) COUNT(ntendon)
FIELD(model, body_mass) FIELD(model, body_pos) FIELD(model, body_quat)
FIELD(model, site_type) FIELD(model, site_size) FIELD(model, site_rgba)
FIELD(model, jnt_qposadr) FIELD(model, jnt_dofadr)
FIELD(model, actuator_trnid) FIELD(model, dof_damping)
FIELD(model, body_mocapid) FIELD(model, geom_contype) FIELD(model, geom_conaffinity)
FIELD(model, site_pos) FIELD(model, eq_data)
FIELD(model, jnt_range) FIELD(model, actuator_ctrlrange) FIELD(model, qpos0)
FIELD(data, site_xpos) FIELD(data, site_xmat) FIELD(data, xquat)
FIELD(data, mocap_pos) FIELD(data, mocap_quat) FIELD(data, qacc_warmstart)
FIELD(data, qfrc_applied) FIELD(data, qfrc_constraint) FIELD(data, qfrc_bias)
FIELD(data, qM) FIELD(data, act) FIELD(data, actuator_force)
SHOW(draw_site) const double *draw_site(void) { return display->site_xpos; }
SHOW(draw_site_mat) const double *draw_site_mat(void) { return display->site_xmat; }
SHOW(draw_xpos) const double *draw_xpos(void) { return display->xpos; }
SHOW(draw_xmat) const double *draw_xmat(void) { return display->xmat; }
SHOW(sim_geom) const double *sim_geom(void) { return data->geom_xpos; } /* current sim and display use separate transforms */
SHOW(name_site) const char *name_site(int i) { return mj_id2name(model, mjOBJ_SITE, i); }
SHOW(name_joint) const char *name_joint(int i) { return mj_id2name(model, mjOBJ_JOINT, i); }
SHOW(set_time) void set_time(double t) { data->time = t; }
SHOW(jac_site) void jac_site(double *p, double *r, int i) { mj_jacSite(model, data, p, r, i); }
SHOW(full_mass) void full_mass(double *dst) { mj_fullM(model, dst, data->qM); }
SHOW(body_id) int body_id(char *name) { return mj_name2id(model,mjOBJ_BODY,name); }
SHOW(site_id) int site_id(char *name) { return mj_name2id(model,mjOBJ_SITE,name); }
SHOW(joint_id) int joint_id(char *name) { return mj_name2id(model,mjOBJ_JOINT,name); }
SHOW(constant) void constant(void) { mj_setConst(model, data); }
SHOW(release) void release(void *at) { free(at); }

// robosuite's lite_physics path computes torques after the kinematic update.
SHOW(step1) void step1(void) { mj_step1(model, data); }
SHOW(step2) void step2(void) { mj_step2(model, data); }
