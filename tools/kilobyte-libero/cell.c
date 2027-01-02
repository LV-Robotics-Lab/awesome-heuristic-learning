// Single-threaded simulation of a compiled LIBERO 10 study scene.
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>

#define API(name) __attribute__((used, export_name(#name)))
static mjModel *m;
static mjData *d;

API(buffer) void *buffer(int size) { return malloc(size); }
API(open) int open_scene(void *bytes,int n) {
  mjVFS fs;
  mj_defaultVFS(&fs);
  if (mj_makeEmptyFileVFS(&fs,"scene.mjb",n)) return -1;
  memcpy(fs.filedata[0],bytes,n);
  free(bytes);
  m=mj_loadModel("scene.mjb",&fs);
  mj_deleteVFS(&fs);
  if(!m || m->nv!=21 || m->nq!=23 || m->nu!=9 || m->nbody!=26 || m->nsite!=17)return -2;
  d=mj_makeData(m);
  return d ? mj_version() : -3;
}
API(reset) void reset(const double *state,int body,double x,double y) {
  m->body_pos[3*body]=x;
  m->body_pos[3*body+1]=y;
  mj_resetData(m,d);
  mju_copy(d->qpos,state,m->nq);
  mju_copy(d->qvel,state+m->nq,m->nv);
}
API(step) double step(const double *ctrl) {
  mju_copy(d->ctrl,ctrl,m->nu);
  mj_step(m,d);
  return d->time;
}
API(forward) void forward(void){mj_forward(m,d);}
API(read) void read_state(double *out){
#define WRITE(k,n) mju_copy(out,d->k,n); out+=n;
  WRITE(qpos,m->nq) WRITE(qvel,m->nv) WRITE(qfrc_bias,m->nv)
  WRITE(xpos,3*m->nbody) WRITE(xquat,4*m->nbody) WRITE(xmat,9*m->nbody)
  WRITE(site_xpos,3*m->nsite) WRITE(site_xmat,9*m->nsite)
#undef WRITE
}
API(jac) void jac(double *out, int site) {
  mj_jacSite(m,d,out,out+3*m->nv,site);
  mj_fullM(m,out+6*m->nv,d->qM);
}
API(contact) int contact(int book,int caddy,int floor) {
  int flags=0;
  for(int i=0;i<d->ncon;i++) {
    if(d->contact[i].efc_address<0)continue;
    int a=d->contact[i].geom1,b=d->contact[i].geom2;
    if(m->geom_bodyid[b]==book){int swap=a;a=b;b=swap;}
    if(m->geom_bodyid[a]!=book)continue;
    flags |= b==floor ? 1 : m->geom_bodyid[b]==caddy ? 2 : 4;
  }
  return flags;
}
