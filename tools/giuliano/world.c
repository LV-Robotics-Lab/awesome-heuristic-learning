// One simulator and a separate camera-independent drawing state. Inputs are
// precompiled MJBs with checked digests. No filesystem access or plugins.
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include "engine/engine_io.h"

#define EXPORT(key) __attribute__((export_name(#key)))
static mjModel *model;
static mjData *state, *view;

EXPORT(alloc) void *alloc(int size) { return malloc(size); }
EXPORT(start) int start(const void *bytes, int size) {
  model = mj_loadModelBuffer(bytes, size);
  free((void*)bytes);
  if (!model) return -1;
  state = mj_makeData(model);
  view = mj_makeData(model);
  return state && view ? mj_version() : -2;
}
EXPORT(reset) void reset(void) { mj_resetData(model, state); }
EXPORT(step) void step(void) { mj_step(model, state); }
EXPORT(forward) void forward(void) { mj_forward(model, state); }
EXPORT(view) void draw(void) { mj_fwdPosition(model, view); }
EXPORT(qdraw) double *qdraw(void) { return view->qpos; }
EXPORT(pdraw) double *pdraw(void) { return view->geom_xpos; }
EXPORT(rdraw) double *rdraw(void) { return view->geom_xmat; }
EXPORT(dt) double dt(void) { return model->opt.timestep; }
EXPORT(elapsed) double elapsed(void) { return state->time; }
EXPORT(ngeom) int ngeom(void) { return model->ngeom; }
EXPORT(nq) int nq(void) { return model->nq; }
EXPORT(nu) int nu(void) { return model->nu; }
EXPORT(ncon) int ncon(void) { return state->ncon; }
EXPORT(warnings) int warnings(void) {
  int n=0;
  for (int i=0; i<mjNWARNING; ++i) n += state->warning[i].number;
  return n;
}
#define FIELD(name) EXPORT(name) double *name(void){return state->name;}
FIELD(qpos)
FIELD(qvel)
FIELD(ctrl)
FIELD(xpos)
FIELD(xmat)
FIELD(geom_xpos)
FIELD(geom_xmat)

#include <stdint.h>
#include <math.h>
#include <string.h>

// The two kernels below port trial.read_contacts and camera.raster
// (observation path only) from giuliano1101/jepa-4plus1-heuristic-rgb.
// See docs/lab/giuliano/LICENSE.txt for the upstream MIT license.
EXPORT(positions) double *positions(void){return model->body_pos;}
static int32_t *pad, *contacts, *illegal, items, visitor, fixture;
static double *loads, *trace, worst;
EXPORT(contacts) int32_t *get_contacts(void){return contacts;}
EXPORT(illegal) int32_t *get_illegal(void){return illegal;}
EXPORT(trace) double *get_trace(void){return trace;}
EXPORT(loads) double *get_loads(void){return loads;}
EXPORT(worst) double get_worst(void){return worst;}
EXPORT(audit) int audit(int count,int pusher,int holder,int lm,int lp,int rm,int rp){
  items = count; visitor = pusher; fixture = holder;
  if(items < 1 || items > 4) return -1;
  int n = model->ngeom;
  int pads[4]={lm,lp,rm,rp};
  if(!pad) {
    pad = calloc(n, sizeof(*pad));
    contacts = calloc(3800*5*items, sizeof(*contacts));
    illegal = calloc(n*n, sizeof(*illegal));
    loads = calloc(3800*5*items*8, sizeof(*loads));
    trace = calloc(3800*model->nq, sizeof(*trace));
    if(!pad || !contacts || !illegal || !loads || !trace) return -2;
  }
  for(int k=0;k<4;k++) {
    if(pads[k]<0 || pads[k]>=n) return -3;
    pad[pads[k]]=1<<k;
  }
  memset(contacts,0,3800*5*items*sizeof(*contacts));
  memset(illegal,0,n*n*sizeof(*illegal));
  memset(loads,0,3800*5*items*8*sizeof(*loads));
  worst=0;
  return 0;
}

static void read_contacts(int32_t *flags, double *forces) {
  for(int idx=0;idx<state->ncon;idx++){
    const mjContact *c = state->contact+idx;
    int g=c->geom[0], h=c->geom[1];
    int i=model->geom_bodyid[g],j=model->geom_bodyid[h];
    if(i>j){
      int tmp=i;i=j;j=tmp;
      tmp=g;g=h;h=tmp;
    }
    if(c->dist<worst)worst=c->dist;
    if(i==0 && j>=17 && j<17+items){
      flags[j-17]|=16;
    }else if((i>=1 && i<=16) || (j>=1 && j<=16)){
      if(i>=1 && i<=16 && j>=17 && j<17+items && pad[g]>0){
        int j0=c->efc_address;
        if(j0>=0)forces[8*(j-17)+pad[g]-1]+=fmax(0.,state->efc_force[j0]);
        flags[j-17]|=pad[g];
      }else{
        illegal[g*model->ngeom+h]++;
      }
    }else if(i>=17 && i<17+items){
      if(j==visitor)flags[i-17]|=32;
      if(j==fixture)flags[i-17]|=64;
    }
  }
}

// Five physics substeps per reference. Each substep has its own flags and loads.
EXPORT(record) int record(int tick) {
  if(!pad || tick<0 || tick>=3800)return -1;
  for(int n=0;n<5;n++){
    mj_step(model,state);
    int k=(tick*5+n)*items;
    read_contacts(contacts+k,loads+8*k);
  }
  memcpy(trace+tick*model->nq,state->qpos,model->nq*sizeof(*trace));
  return 0;
}

#define W 1320
#define H 960
static uint8_t image[W*H*3];
static float depth[W*H];
EXPORT(raster) uint8_t *raster(const double *xyz,int vertices,const int32_t *tri,
                                int faces,const uint8_t *colors) {
  memset(image,28,sizeof(image));
  for(int i=0;i<W*H;i++)depth[i]=-100.f;
  for(int i=0;i<faces;i++){
    int a=tri[3*i],b=tri[3*i+1],c=tri[3*i+2];
    if(a<0 || b<0 || c<0 || a>=vertices || b>=vertices || c>=vertices)return NULL;
    double x=xyz[3*a],y=xyz[3*a+1],z=xyz[3*a+2];
    double u=xyz[3*b],v=xyz[3*b+1],w=xyz[3*b+2];
    double l=xyz[3*c],m=xyz[3*c+1],n=xyz[3*c+2];
    int i0=fmax(0,ceil(fmin(x,fmin(u,l))));
    int i1=fmin(W-1,floor(fmax(x,fmax(u,l))));
    int j0=fmax(0,ceil(fmin(y,fmin(v,m))));
    int j1=fmin(H-1,floor(fmax(y,fmax(v,m))));
    if(i0>i1 || j0>j1)continue;
    u-=x;v-=y;w-=z;l-=x;m-=y;n-=z;
    double t=u*m-v*l;
    if(fabs(t)<1e-9)continue;
    double s=1./t;
    for(int py=j0;py<=j1;py++){
      double k=py-y;
      for(int px=i0;px<=i1;px++){
        double h=px-x;
        double af=(h*m-k*l)*s;
        if(af< -1e-8 || af>1.00000001)continue;
        double f=(u*k-v*h)*s;
        if(f< -1e-8 || af+f>1.00000001)continue;
        double p=z+af*w+f*n;
        int offset=py*W+px;
        if(p>depth[offset]){
          depth[offset]=(float)p;
          memcpy(image+offset*3,colors+3*i,3);
        }
      }
    }
  }
  return image;
}
