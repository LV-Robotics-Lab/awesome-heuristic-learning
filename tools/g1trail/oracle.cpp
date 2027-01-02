#include "trail/sim.cpp"
#define OUT(name) __attribute__((export_name(#name)))
static mjModel *m;
static mjData *state;
static Policy *p;
static double setup[52218];
static char scene[150000];
static Row *out;
static double *poses;
extern "C" {
OUT(seed) double* seed(){return setup;}
OUT(scene) void *buf(){return scene;}
OUT(data) double *table(){return (double*)out;}
OUT(poses) double *pose(){return poses;}
OUT(run) int run(int bytes,int ticks){
 m=mj_loadModelBuffer(scene,bytes);
 if(!m||m->nq!=50||sizeof(Params)!=28*8)return -250000;
 state=mj_makeData(m); mj_resetData(m,state);
 p=create(m,(Params*)(setup+136));
 mju_copy(state->qpos,setup+67,50);
 mju_copy(state->qpos+39,setup+52214,4);
 init(p,state,0);
 mju_copy(state->qpos,setup+67,50);
 mj_forward(m,state);
 out=(Row*)calloc(ticks,sizeof(Row));poses=(double*)calloc(ticks,50*sizeof(double));
 return runtrail(p,m,state,ticks,out,poses,setup+166,(Map*)setup,(Knot*)(setup+195),(Gains*)(setup+117),setup[164],1,ticks==60000?nullptr:(Terminal*)(setup+52200));
}
}
