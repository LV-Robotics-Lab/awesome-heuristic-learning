// MuJoCo 3.3.4. Only the kinematic and collision routines run in this scene.
#include <stdlib.h>
#include <math.h>
#include <mujoco/mujoco.h>
#include "engine/engine_io.h"
#define EX(name) __attribute__((export_name(#name)))
static mjModel *m;
static mjData *d;
EX(buffer) void* buffer(int len) { return malloc(len); }
EX(start) int start(void *bytes,int len) {
  m=mj_loadModelBuffer(bytes,len);
  free(bytes);
  if (!m||m->nq!=m->nv||m->nq!=m->njnt||(m->nq!=56&&m->nq!=28)) return -1;
  for(int j=0;j<m->nq;j++)
    if(m->jnt_qposadr[j]!=j||m->jnt_dofadr[j]!=j||m->jnt_type[j]!=mjJNT_HINGE)return -3;
  d=mj_makeData(m);
  if (!d) return -2;
  return mj_version();
}
EX(q) double *q(void) {return d->qpos;}
EX(pos) double *pos(void) {return d->mocap_pos;}
EX(quat) double *quat(void) {return d->mocap_quat;}
EX(x) double *x(void) {return d->xpos;}
EX(rot) double *rot(void) {return d->xmat;}
EX(site) double *site(void) {return d->site_xpos;}
EX(basis) double *basis(void) {return d->site_xmat;}
EX(anchors) double *anchors(void) {return d->xanchor;}
EX(kin) void kin(void) {mj_kinematics(m,d);}
EX(contact) int contact(void) {mj_collision(m,d);return d->ncon;}
EX(depth) double depth(void) {
  double dist=1;
  for (int i=0;i<d->ncon;i++) dist=fmin(dist,d->contact[i].dist);
  return dist;
}
EX(finish) void finish(void) {mj_deleteData(d);mj_deleteModel(m);}


// Previous q, next q, then one hold test per arm, each [site, position, 3×3 orientation].
static double scratch[256];
EX(scratch) double *memory(void) {return scratch;}
// Return a bitset of broken holds, followed by the minimum contact distance.
// Includes the terminal sample for holds. Coarse endpoints have a separate collision test.
EX(sweep) int sweep(int held,int settle,double pos,double angle) {
  int failed=0,n=m->nq,stationary=1;
  double cosine=cos(angle+1e-5),bound=(pos+1e-6)*(pos+1e-6),dist=1;
  for(int j=0;j<n;j++) if(fabs(scratch[n+j]-scratch[j])>=1e-7)stationary=0;
  for(int k=1;k<=100;k++) {
    if(stationary&&!held)break;
    for(int j=0;j<n;j++)d->qpos[j]=scratch[j]+(scratch[n+j]-scratch[j])*k/100;
    mj_kinematics(m,d);
    if(!stationary&&(k<100||settle)) {contact();dist=fmin(dist,depth());}
    for(int j=0;j<held;j++){
      double *p=scratch+2*n+13*j;
      int siteid=(int)p[0];
      double r=0,z=0;
      for(int i=0;i<3;i++){double u=d->site_xpos[3*siteid+i]-p[i+1];r+=u*u;}
      for(int i=0;i<9;i++)z+=d->site_xmat[9*siteid+i]*p[i+4];
      if(r>bound||(z-1)*.5<cosine)failed|=1<<j;
    }
  }
  scratch[239]=dist;scratch[240]=stationary?0:settle?100:99;
  return failed;
}
EX(geoms) int geoms(void){return m->ngeom;}
EX(mesh) int mesh(int i){
  int id=m->geom_dataid[i];
  if(m->geom_type[i]!=mjGEOM_MESH||id<0)return -1;
  int32_t *a=(int32_t*)scratch;
  a[0]=(int32_t)(m->mesh_vert+3*m->mesh_vertadr[id]);a[1]=m->mesh_vertnum[id]*3;
  a[2]=(int32_t)(m->mesh_face+3*m->mesh_faceadr[id]);a[3]=m->mesh_facenum[id]*3;
  mju_copy3(scratch+2,m->geom_pos+3*i);mju_copy4(scratch+5,m->geom_quat+4*i);
  return m->geom_bodyid[i];
}


// Local, single-arm proposal from the short planner. For these all-hinge cells,
// jnt_qposadr[j] == jnt_dofadr[j] == j, grouped in contiguous sets of seven.
EX(margin) double margin(double value){
  double mx=0;
  for(int i=0;i<m->ngeom;i++) {
    for(int j=0;j<m->njnt;j++){
      if(j%7 && m->body_weldid[m->geom_bodyid[i]]==m->jnt_bodyid[j]){
        m->geom_margin[i]=value;
        break;
      }
    }
    mx=fmax(mx,m->geom_margin[i]);
  }
  return mx;
}
EX(jacobian) void jacobian(int col,int site){
  double jac[6*56];
  mj_comPos(m,d);
  mj_jacSite(m,d,jac,jac+3*m->nv,site);
  for(int row=0;row<6;row++)mju_copy(scratch+row*7,jac+row*m->nv+col,7);
}
EX(normal) double normal(int col,int contactid){
  double jac[6*56];
  mjContact *c=d->contact+contactid;
  for(int b=0;b<2;b++)mj_jac(m,d,jac+3*b*m->nv,NULL,c->pos,m->geom_bodyid[c->geom[b]]);
  for(int i=0;i<7;i++){
    double y=0;
    for(int r=0;r<3;r++){
      int j=r*m->nv+col+i;
      y+=c->frame[r]*(jac[3*m->nv+j]-jac[j]);
    }
    scratch[i]=y;
  }
  return c->dist;
}
EX(box) int box(void){
  // inputs H 7x7, g, qmin-q and qmax-q. Start from a zero step.
  double temp[98];
  mju_zero(scratch+70,7);
  return mju_boxQP(scratch+70,temp,NULL,scratch,scratch+49,7,scratch+56,scratch+63);
}

// The most penetrating contact at the current millisecond, for the marker in the viewer.
EX(impact) double impact(void){
  double worst=1;
  for(int i=0;i<d->ncon;i++) {
    const mjContact *c=d->contact+i;
    if(c->dist>=worst)continue;
    worst=c->dist;
    for(int j=0;j<2;j++)scratch[j]=m->geom_bodyid[c->geom[j]];
    mju_copy3(scratch+2,c->pos);
    mju_copy3(scratch+5,c->frame);
  }
  return worst;
}
