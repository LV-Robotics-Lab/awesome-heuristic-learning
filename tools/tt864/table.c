// Interface to MuJoCo 3.3.7. One isolated world per WebAssembly instance.
// A rigid impact needs the 3 × 8 point Jacobian and the joint-space mass
// matrix at a *fractional* tick. Contacts need the unrounded arm and ball
// positions at *integer* ticks, including the braking segment.
#include <math.h>
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include <engine/engine_io.h>

#define API(x) __attribute__((export_name(#x)))
static mjModel *model;
static mjData *state;
static int racket, ball, bat, board, barrier, ground;
static double arg[11], result[88];

API(alloc) void *alloc_bytes(int n) { return malloc(n); }
API(input) double *input(void) { return arg; }
API(open) int setup(void *bytes, int n) {
  model=mj_loadModelBuffer(bytes,n);
  free(bytes);
  if (!model || model->nq!=8 || model->nv!=8 || model->nmocap!=1) return -2;
  state=mj_makeData(model);
  if (!state) return -3;
  racket=mj_name2id(model,mjOBJ_BODY,"racket");
  ball=mj_name2id(model,mjOBJ_GEOM,"ball");
  bat=mj_name2id(model,mjOBJ_GEOM,"bat");
  board=mj_name2id(model,mjOBJ_GEOM,"table");
  barrier=mj_name2id(model,mjOBJ_GEOM,"net");
  ground=mj_name2id(model,mjOBJ_GEOM,"floor");
  if(racket<0 || ball<0 || bat<0 || board<0 || barrier<0 || ground<0) return -4;
  return mj_version();
}
API(tensors) double *tensors(void) {
  mju_copy(state->qpos,arg,8);
  mju_zero3(state->mocap_pos);
  state->mocap_pos[2]=2;
  mj_forward(model,state);
  mj_jac(model,state,result,NULL,arg+8,racket);
  mj_fullM(model,result+24,state->qM);
  return result;
}
API(contact) int check(int since_impact) {
  mju_copy(state->qpos,arg,8);
  mju_copy3(state->mocap_pos,arg+8);
  mj_fwdPosition(model,state);
  for(int i=0;i<state->ncon;i++) {
    const mjContact *c=state->contact+i;
    if(c->dist>=-1e-6) continue;
    int a=c->geom[0], b=c->geom[1];
    if(a!=ball && b!=ball) return 4;
    int geom=a==ball?b:a;
    if(geom==board || geom==barrier || geom==ground) continue;
    if(geom!=bat) return 3;
    if(since_impact < -2) return 1;
    if(since_impact >  2) return 2;
  }
  return 0;
}
