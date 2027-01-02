// Bind only the fields read or changed by experiment01/engine.c.
// No mjModel or mjData addresses are shared across distinct Wasm memories.
#include <stdint.h>
#include <string.h>
#define HOOK(name) __attribute__((import_module("env"),import_name(#name)))
extern void HOOK(advance) advance(void);
extern void HOOK(touch) touch(int,double*);
extern void HOOK(normal) normal(int,double*);
extern void HOOK(enter) enter(int);
extern void HOOK(pop) pop(void);
extern void HOOK(region) region(int,int,int);
static void leave(int* unused){pop();}
#define TRACE(line) int __attribute__((cleanup(leave))) trace_scope=0;enter(line)
#include "control.inc"
#include "walk.inc"

static mjModel m;
static mjData d;
static Config cfg;
static double constants[3837565], state[4096], input[6150][44], rows[6150][96];
static mjContact contact[256];
#define ARRAY(obj,name,n) static double buf_##name[n];obj.name=buf_##name
static double temp[16];
static int types[4096],ids[4096];
static uintptr_t addr[32];
#define PTR(x) (uintptr_t)(x)

__attribute__((export_name("base")))
uintptr_t* base(void){
  ARRAY(m,geom_friction,1536);ARRAY(m,geom_solref,1024);ARRAY(m,dof_frictionloss,34);
  ARRAY(d,qpos,35);ARRAY(d,qvel,34);ARRAY(d,xmat,144);ARRAY(d,ctrl,14);ARRAY(d,xfrc_applied,96);
  ARRAY(d,qfrc_constraint,34);ARRAY(d,qfrc_actuator,34);ARRAY(d,qfrc_bias,34);
  ARRAY(d,geom_xpos,1536);ARRAY(d,geom_xmat,4608);ARRAY(d,efc_force,4096);
  d.efc_type=types;d.efc_id=ids;d.contact=contact;
  uintptr_t a[]={PTR(constants),PTR(&cfg),PTR(input),PTR(rows),PTR(temp),
    PTR(m.geom_friction),PTR(m.geom_solref),PTR(m.dof_frictionloss),
    PTR(d.qpos),PTR(d.qvel),PTR(d.xmat),PTR(d.ctrl),PTR(d.xfrc_applied),
    PTR(d.qfrc_constraint),PTR(d.qfrc_actuator),PTR(d.qfrc_bias),
    PTR(d.geom_xpos),PTR(d.geom_xmat),PTR(d.efc_force),PTR(types),PTR(ids)};
  memcpy(addr,a,sizeof a);
  return addr;
}
__attribute__((export_name("check")))
int check(void){return duck_check(constants,3837565)?sizeof(Config)/8:0;}
static void sync(void){
    d.nefc=(int)temp[0];d.ncon=(int)temp[1];
    for(int i=0;i<mjNWARNING;i++)d.warning[i].number=(int)temp[2+i];
}
static void one(mjModel *a,mjData *b){
    advance();sync();
    if((count_step%4)==3)for(int i=0;i<d.ncon;i++){
       mjContact *c=d.contact+i;
       touch(i,temp);
       c->geom[0]=(int)temp[0];c->geom[1]=(int)temp[1];c->efc_address=(int)temp[2];
       c->friction[0]=temp[3];
       memcpy(c->pos,temp+4,3*sizeof(double));
    }
    count_step++;
}
static void forcecb(const mjModel*a,const mjData*b,int i,double* f){normal(i,f);}
__attribute__((export_name("reset")))
void reset(void){
    m.opt.timestep=.005; frame=0;count_step=0;
    memset(state,0,sizeof state);memset(rows,0,sizeof rows);
    sync();
}
__attribute__((export_name("next")))
int next(int n){
    return rollout(&m,&d,one,forcecb,control,&cfg,constants,state,*input,*rows,n,0);
}
