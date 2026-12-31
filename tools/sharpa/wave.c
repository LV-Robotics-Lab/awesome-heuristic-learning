// The gallery's single-instance loader provides m, d and the base engine exports.
#include "world.c"
#include <math.h>
#include <string.h>

// Port of lift.py at 0c7969c. The wrist servo is part of the environment.
// The only command buffer is what Policy.act returned this tick.
static double pose[7], twist[6], u[28], z0, force_z, rows[128][12];
static int cube, table_geom, cube_body, on_table;

EXPORT(geom_pos) double *geom_pos(void) { return d->geom_xpos; }
EXPORT(geom_mat) double *geom_mat(void) { return d->geom_xmat; }
EXPORT(verts) float *verts(int i) { return &m->mesh_vert[3*m->mesh_vertadr[i]]; }
EXPORT(faces) int *faces(int i) { return &m->mesh_face[3*m->mesh_faceadr[i]]; }
EXPORT(ngeom) int ngeom(void) { return m->ngeom; }
EXPORT(applied) double *applied(void) { return d->qfrc_applied; }
EXPORT(ref) double *ref(void) { return pose; }
EXPORT(twist) double *read_twist(void) { return twist; }
EXPORT(command) double *command(void) { return u; }
EXPORT(contacts) double *contacts(void) { return &rows[0][0]; }
EXPORT(height) double height(void) { return d->xipos[3*cube_body+2]-z0; }
EXPORT(table) int table(void) { return on_table; }
EXPORT(fz) double fz(void) { return force_z; }

EXPORT(restart) int restart(void) {
  if (m->nu!=22 || m->nq!=36 || m->nv!=34 || m->opt.timestep!=.001) return 0;
  cube = mj_name2id(m, mjOBJ_GEOM, "cube");
  table_geom = mj_name2id(m, mjOBJ_GEOM, "table");
  cube_body = mj_name2id(m, mjOBJ_BODY, "cube");
  if (cube<0 || table_geom<0 || cube_body<0 || mj_name2id(m,mjOBJ_BODY,"right_hand_C_MC")!=1) return 0;
  mj_resetData(m,d);
  mju_copy(pose,d->qpos,7);
  mju_zero(twist,6);
  mju_zero(u,28);
  mj_forward(m,d);
  z0 = d->xipos[3*cube_body+2];
  return 1;
}

EXPORT(validate) int validate(void) {
  for (int i=0;i<28;i++) if (!isfinite(u[i])) return 0;
  if (mju_norm(u,3)>.5 || mju_norm(u+3,3)>3) return 0;
  for (int i=0;i<22;i++) {
    if (u[i+6]<m->actuator_ctrlrange[2*i] || u[i+6]>m->actuator_ctrlrange[2*i+1]) return 0;
  }
  return 1;
}

static void bound(double *v, double limit) {
  double size=mju_norm(v,3);
  if (size>limit) mju_scl3(v,v,limit/size);
}
EXPORT(wrist) void wrist(void) {
  double delta[6],rot[9],w[3],error[3],local[3];
  const double h=m->opt.timestep;
  mju_sub(delta,u,twist,6);
  bound(delta,4*h);
  bound(delta+3,16*h);
  mju_addTo(twist,delta,6);
  for (int i=0;i<3;i++) pose[i]+=h*twist[i];
  mju_quat2Mat(rot,pose+3);
  mju_mulMatTVec3(w,rot,twist+3);
  mju_quatIntegrate(pose+3,w,h);
  mju_subQuat(error,pose+3,d->qpos+3);
  mju_mulMatTVec3(local,d->xmat+9,twist+3);
  for (int i=0;i<3;i++) {
    d->qfrc_applied[i] = d->qfrc_bias[i] + 2000*(pose[i]-d->qpos[i]) + 100*(twist[i]-d->qvel[i]);
    d->qfrc_applied[i+3] = d->qfrc_bias[i+3] + 12*error[i] + .55*(local[i]-d->qvel[i+3]);
  }
  bound(d->qfrc_applied,60);
  bound(d->qfrc_applied+3,4);
}

EXPORT(measure) int measure(int n) {
  if (!isfinite(d->time) || fabs(d->time-.001*n)>1e-8 || d->ncon>128) return -1;
  for (int i=0;i<mjNWARNING;i++) if (d->warning[i].number) return -1;
  for (int i=0;i<m->nq;i++) if (!isfinite(d->qpos[i])) return -1;
  for (int i=0;i<m->nv;i++) if (!isfinite(d->qvel[i]) || !isfinite(d->qacc[i])) return -1;
  force_z=0;
  on_table=0;
  for (int i=0;i<d->ncon;i++) {
    const mjContact *c=d->contact+i;
    int a=c->geom[0],b=c->geom[1];
    double *r=rows[i], wrench[6];
    r[0]=a;r[1]=b;r[2]=c->dist;
    mju_copy3(r+3,c->pos);
    mj_contactForce(m,d,i,wrench);
    mju_mulMatTVec3(r+6,c->frame,wrench);
    mju_mulMatTVec3(r+9,c->frame,wrench+3);
    for (int k=2;k<12;k++) if (!isfinite(r[k])) return -1;
    if (a!=cube && b!=cube) continue;
    if (a==table_geom || b==table_geom) on_table=1;
    else force_z+=b==cube?r[8]:-r[8];
  }
  return d->ncon;
}
