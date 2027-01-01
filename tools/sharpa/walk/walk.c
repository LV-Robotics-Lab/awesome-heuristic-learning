// ABI for a single free Sharpa hand. The integrator is the gallery's MuJoCo 3.6.
// All sensors come from mjData. No trajectory, goal displacement or control table
// is part of this module.
#include "world.c"
#include <math.h>
#include <string.h>

static int ground, palm, shell, stand, tips[5];
static double target[22], point[6], J[3*28];

EXPORT(geom_pos) double *geom_pos(void) { return d->geom_xpos; }
EXPORT(geom_mat) double *geom_mat(void) { return d->geom_xmat; }
EXPORT(verts) float *verts(int i) { return &m->mesh_vert[3*m->mesh_vertadr[i]]; }
EXPORT(faces) int *faces(int i) { return &m->mesh_face[3*m->mesh_faceadr[i]]; }
EXPORT(ngeom) int ngeom(void) { return m->ngeom; }
EXPORT(com) double *com(void) { return d->subtree_com+3*palm; }
EXPORT(command) double *command(void) { return target; }
EXPORT(point) double *point_data(void) { return point; }
EXPORT(ncon) int n_contacts(void) { return d->ncon; }

EXPORT(init_walk) int init_walk(void) {
  if (m->nu!=22 || m->nq!=29 || m->nv!=28 || m->neq!=0 ||
      m->jnt_type[0]!=mjJNT_FREE || m->opt.timestep!=.001 ||
      m->opt.integrator!=mjINT_IMPLICITFAST) return 0;
  const char *names[]={"right_thumb_DP","right_index_DP","right_middle_DP",
                       "right_ring_DP","right_pinky_DP"};
  for (int i=0;i<5;i++) {
    tips[i]=mj_name2id(m,mjOBJ_BODY,names[i]);
    if (tips[i]<1) return 0;
  }
  ground=mj_name2id(m,mjOBJ_GEOM,"ground");
  palm=mj_name2id(m,mjOBJ_BODY,"right_hand_C_MC");
  shell=mj_name2id(m,mjOBJ_GEOM,"right_hand_C_MC");
  stand=mj_name2id(m,mjOBJ_KEY,"stand");
  if (ground<0 || palm<1 || shell<0 || stand<0 || m->geom_dataid[shell]<0) return 0;
  return 1;
}

// Ground() first loads stand at default friction. A new trial subsequently sets
// the plane's sliding coefficient and calls reset() again, with no warm-up.
EXPORT(start_trial) int start_trial(double mu) {
  if (!isfinite(mu) || mu<.8 || mu>1.2) return 0;
  m->geom_friction[3*ground]=1;
  mj_resetDataKeyframe(m,d,stand);
  mj_forward(m,d);
  m->geom_friction[3*ground]=mu;
  mj_resetDataKeyframe(m,d,stand);
  mj_forward(m,d);
  mju_copy(target,d->ctrl,22);
  return 1;
}

EXPORT(apply) int apply(void) {
  for (int i=0;i<22;i++)
    if (!isfinite(target[i]) || target[i]<m->actuator_ctrlrange[i*2] ||
        target[i]>m->actuator_ctrlrange[i*2+1]) return 0;
  mju_copy(d->ctrl,target,22);
  return 1;
}

// Signed minimum z over the collision mesh, evaluated in the world frame.
EXPORT(clearance) double clearance(void) {
  int mesh=m->geom_dataid[shell];
  const mjtNum *row=d->geom_xmat+9*shell+6;
  const float *v=m->mesh_vert+3*m->mesh_vertadr[mesh];
  double low=1e10;
  for (int i=0;i<m->mesh_vertnum[mesh];i++,v+=3) {
    double z=row[0]*v[0]+row[1]*v[1]+row[2]*v[2];
    if (z<low) low=z;
  }
  return low+d->geom_xpos[3*shell+2];
}

EXPORT(fault) int fault(double z,int tick) {
  for (int i=0;i<mjNWARNING;i++) if (d->warning[i].number) return 1;
  for (int i=0;i<29;i++) if (!isfinite(d->qpos[i])) return 2;
  for (int i=0;i<28;i++) if (!isfinite(d->qvel[i]) || !isfinite(d->qacc[i])) return 2;
  for (int i=0;i<3;i++) if (!isfinite(d->subtree_com[3*palm+i])) return 2;
  if (!isfinite(z)) return 2;
  if (!isfinite(d->time) || fabs(d->time-tick*.01)>1e-8) return 3;
  return z<=0 ? 4 : 0;
}

EXPORT(ground_link) int ground_link(int i) {
  const int *pair=d->contact[i].geom;
  if (pair[0]==ground) return m->geom_bodyid[pair[1]];
  if (pair[1]==ground) return m->geom_bodyid[pair[0]];
  return -1;
}

EXPORT(normal) int normal(int i,int link) {
  double wrench[6];
  mj_contactForce(m,d,i,wrench);
  mju_copy3(point,d->contact[i].pos);
  point[3]=wrench[0];
  point[4]=point[5]=0;
  for (int j=0;j<5;j++) if (link==tips[j]) return j;
  return -1;
}

EXPORT(slide) double slide(int i,int link) {
  mj_jac(m,d,J,NULL,d->contact[i].pos,link);
  for (int k=0;k<2;k++)
    for (int j=0;j<28;j++) point[k+4]+=J[k*28+j]*d->qvel[j];
  return hypot(point[4],point[5]);
}
