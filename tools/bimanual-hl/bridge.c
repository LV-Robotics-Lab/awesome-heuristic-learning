// Apache-2.0. Thin adapter for MuJoCo 3.6.0, double precision and one thread.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <mujoco/mujoco.h>
#include <mujoco/mjxmacro.h>
#include "engine/engine_vis_init.h"

#define EXPORT(name) __attribute__((export_name(#name)))
static mjModel *m;
static mjData *d;
static mjvScene scene;
static mjvOption opt;
static mjvCamera cam;
static char info[65536];
static mjtNum contacts[17*256], metrics[2048+16];
static mjtNum scratch[4096];
static float overlay[128+2048*32];
static void *input;
static int capacity;

EXPORT(reserve) void *reserve(int length) {
  if (m) {
    mjv_freeScene(&scene);
    mj_deleteData(d);
    mj_deleteModel(m);
    d=NULL;
    m=NULL;
  }
  if (length > capacity) {
    if (input) free(input);
    input=malloc(length);
    capacity=length;
  }
  return input;
}
EXPORT(create) int create(int n) {
  if (!input || n>capacity) return -1;
  m=mj_loadModelBuffer(input,n);
  if (!m) return -2;
  d=mj_makeData(m);
  if (!d || m->nv>100) return -3;
  mjv_defaultScene(&scene);
  mjv_makeScene(m,&scene,2048);
  mjv_defaultOption(&opt);
  mjv_defaultCamera(&cam);
  cam.type=mjCAMERA_FIXED;
  return mj_version();
}

// Describe the public arrays without assumptions about the offset of a C pointer.
EXPORT(describe) char* describe(void) {
  int j=0;
  #define ADD(...) j+=snprintf(info+j,sizeof(info)-j,__VA_ARGS__)
  #define REF(key,ptr,n,c,t) ADD("\"" key "\":[%u,%u,%u,\"%s\"],", \
                (unsigned)(uintptr_t)(ptr),(unsigned)(n),(unsigned)(c),t)
  ADD("{\"sizes\":{");
  #define X(name) ADD("\"" #name "\":%d,",(int)m->name);
  MJMODEL_SIZES
  #undef X
  ADD("\"dt\":%.16g},\"m\":{",m->opt.timestep);
  MJMODEL_POINTERS_PREAMBLE(m);
  #define X(type,name,nr,nc) REF(#name,m->name,m->nr,(nc),#type);
  MJMODEL_POINTERS
  #undef X
  REF("ambient",m->vis.headlight.ambient,3,1,"float");
  ADD("\"end\":0},\"d\":{");
  #define D(k,n,c) REF(#k,d->k,n,c,"mjtNum")
  D(qpos,m->nq,1); D(qvel,m->nv,1); D(qacc,m->nv,1); D(qfrc_bias,m->nv,1);
  REF("eq_active",d->eq_active,m->neq,1,"mjtByte");
  D(ctrl,m->nu,1); D(actuator_force,m->nu,1); D(ten_length,m->ntendon,1);
  D(xpos,m->nbody,3); D(xmat,m->nbody,9); D(cvel,m->nbody,6);
  D(xfrc_applied,m->nbody,6); D(geom_xpos,m->ngeom,3);
  D(site_xpos,m->nsite,3); D(site_xmat,m->nsite,9);
  D(cam_xpos,m->ncam,3); D(cam_xmat,m->ncam,9);
  REF("metrics",metrics,2048+16,1,"mjtNum");
  REF("contacts",contacts,256,17,"mjtNum");
  ADD("\"end\":0}}");
  return j>=0 && j<(int)sizeof(info)-1 ? info : NULL;
  #undef D
  #undef REF
  #undef ADD
}

static int snapshot(void) {
  if (d->ncon>256 || d->nefc>2048 || mjNWARNING>12) return -1;
  metrics[0]=d->time;
  metrics[1]=d->ncon;
  metrics[2]=d->nefc;
  metrics[3]=mjNWARNING;
  for (int i=0;i<mjNWARNING;++i) metrics[4+i]=d->warning[i].number;
  if (d->nefc) memcpy(metrics+16,d->efc_force,d->nefc*sizeof(mjtNum));
  for (int i=0;i<d->ncon;++i) {
    const mjContact *c=d->contact+i;
    mjtNum *p=contacts+17*i;
    p[0]=c->geom[0]; p[1]=c->geom[1]; p[2]=c->dist;
    p[3]=c->exclude; p[4]=c->efc_address;
    mju_copy3(p+5,c->pos);
    mju_copy(p+8,c->frame,9);
  }
  return d->ncon;
}
EXPORT(advance) int advance(int op) {
  switch (op) {
    case 0: mj_forward(m,d); break;
    case 1: mj_fwdPosition(m,d); break;
    case 2: mj_step(m,d); break;
    case 3: mj_resetData(m,d); break;
    default: return -2;
  }
  return snapshot();
}
EXPORT(jacobian) double* jacobian(int body,double x,double y,double z) {
  const mjtNum pos[]={x,y,z};
  mj_jac(m,d,scratch,NULL,pos,body);
  return scratch;
}
EXPORT(wrench) double* wrench(int id) {
  mj_contactForce(m,d,id,scratch);
  return scratch;
}

// The native renderer uses the mean camera and the same mjvScene with mjCAT_ALL.
EXPORT(view) float* view(int camera) {
  if (camera<0 || camera>=m->ncam) return NULL;
  cam.fixedcamid=camera;
  mjv_updateScene(m,d,&opt,NULL,&cam,mjCAT_ALL,&scene);
  mjvGLCamera eye=mjv_averageCamera(&scene.camera[0],&scene.camera[1]);
  if (scene.nlight>4 || eye.orthographic) return NULL;
  float *o=overlay;
  o[0]=scene.ngeom; o[1]=scene.nlight; o[2]=scene.flags[mjRND_SHADOW];
  o[3]=scene.flags[mjRND_FOG]; o[4]=m->stat.extent; o[5]=m->vis.map.shadowclip;
  o[6]=m->vis.map.shadowscale; o[7]=m->vis.quality.shadowsize;
  o[8]=m->vis.quality.offsamples; o[9]=m->vis.quality.numquads;
  o[10]=m->vis.quality.numslices; o[11]=m->vis.quality.numstacks;
  o[12]=m->vis.map.fogstart; o[13]=m->vis.map.fogend;
  o[14]=scene.flags[mjRND_CULL_FACE]; o[15]=scene.flags[mjRND_REFLECTION];
  memcpy(o+16,eye.pos,12); memcpy(o+19,eye.forward,12); memcpy(o+22,eye.up,12);
  o[25]=eye.frustum_center; o[26]=eye.frustum_width; o[27]=eye.frustum_bottom;
  o[28]=eye.frustum_top; o[29]=eye.frustum_near; o[30]=eye.frustum_far;
  for (int i=0;i<scene.nlight;i++) {
    const mjvLight *l=scene.lights+i;
    float* p=o+32+i*24;
    memcpy(p,l->pos,12); memcpy(p+3,l->dir,12); memcpy(p+6,l->ambient,12);
    memcpy(p+9,l->diffuse,12); memcpy(p+12,l->specular,12);
    p[15]=l->headlight; p[16]=l->castshadow; p[17]=l->type;
    memcpy(p+18,l->attenuation,12); p[21]=l->cutoff; p[22]=l->exponent;
  }
  for (int i=0;i<scene.ngeom;i++) {
    const mjvGeom* g=scene.geoms+i;
    float *p=o+128+i*32;
    p[0]=g->type; p[1]=g->dataid; p[2]=g->objid; p[3]=g->matid; p[4]=g->texcoord;
    p[5]=mjv_rbound(g); p[6]=g->objtype==mjOBJ_GEOM?m->geom_bodyid[g->objid]:-1;
    p[7]=g->objtype;
    memcpy(p+8,g->size,12); memcpy(p+11,g->pos,12); memcpy(p+14,g->mat,36);
    memcpy(p+23,g->rgba,16); p[27]=g->emission; p[28]=g->specular;
    p[29]=g->shininess; p[30]=g->reflectance;
  }
  return overlay;
}
