// C adaptation of examples/minimal_loop.py and controller/controller.py.
// The shipped plan.c and estimator.c run on their own models and data.
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"
#include "robot.h"

#define SHOW(name) __attribute__((export_name(#name)))
int mju_numThread(const mjData *d){return 1;}
void mju_threadpool(mjData *d,int n){if(n||d->threadpool)__builtin_trap();}
void mju_dispatch(const mjModel*m,mjData*d,mjTaskFunc task,void*arg,int count){
    for(int i=0;i<count;i++)task(m,d,arg,0,i);
}
extern size_t work_size(void),filter_size(void);
extern int f(mjModel*,mjData*,Body,void*,void*,double (*)[29],int,int,int,const double*);
extern int run(mjModel*,mjData*,mjData*,Body,void*,double*,double*,const double*,const double*,
               const double*,const double*,const double*,int,int,int,int,double);

static mjModel *m,*est,*plan;
static mjData *d,*state,*pd,*scratch,*target;
static Robot *robot;
static double *q,*v,*pos,*rot,*lin;
static double sent[500][29],out[29],rows[4][68],prev[3],metrics[3],info[160];
static double actual[217],goal[217];
static int count,idx;
static void *work,*filter;
static int calls[16][16],stack[24],depth;
enum { OUTER, EST, PLAN, TICK, ADVANCE, FOOT, LIN, SOLVE, STEP, READ };
static const char *functions[]={ "outer","f","run","tick","advance","footsteps","linearize","solve","mj_step","read" };
int record(const char *name){
    int key=0;
    while (strcmp(name,functions[key])) key++;
    calls[stack[depth]][key]++;
    stack[++depth]=key;
    return key;
}
void unrecord(int*id){if(stack[depth]!=*id)__builtin_trap();depth--;}
extern void __real_mj_step(const mjModel*,mjData*);
void __wrap_mj_step(const mjModel*a,mjData*b){
    calls[stack[depth]][STEP]++;
    __real_mj_step(a,b);
}
static void sample(void){
    calls[OUTER][READ]++;
    double R[9],delta[3],a[3],speed[3],*u=rows[count++];
    mju_quat2Mat(R,d->qpos+3);
    mju_cross(delta,d->qvel+3,m->site_pos);
    mju_mulMatVec3(speed,R,delta);mju_addTo3(speed,d->qvel);
    for(int i=0;i<3;i++){
        a[i]=(speed[i]-prev[i])/.005+(i==2?9.81:0);
        prev[i]=speed[i];
    }
    mju_copy3(u,d->qvel+3);mju_mulMatTVec3(u+3,R,a);
    mju_copy4(u+6,d->qpos+3);
    mju_copy(u+10,d->qpos+7,29);mju_copy(u+39,d->qvel+6,29);
}
// The observer reads only the current anchor's delta and rotation columns.
static double heading(const double*x){
    return atan2(2*(x[0]*x[3]+x[1]*x[2]),1-2*(x[2]*x[2]+x[3]*x[3]));
}
static void odometry(double*base,const double*r){
    double *p=d->qpos,a=heading(p+3),s=sin(a),c=cos(a),dx=r[0]-p[0],dy=r[1]-p[1];
    double u=c*dx+s*dy,v0=-s*dx+c*dy,turn=heading(r+3)-a;
    double psi=heading(r+3)-atan2(sin(turn),cos(turn)),h=cos(psi),g=sin(psi);
    base[0]=r[0]-h*u+g*v0;base[1]=r[1]-g*u-h*v0;base[2]=r[2]-(r[2]-p[2]);
    double neg[4],b[4],rel[9],R[9],rows[9],out[9];
    mju_negQuat(neg,p+3);mju_mulQuat(b,neg,r+3);mju_quat2Mat(rel,b);
    for(int k=0;k<3;k++){rows[k]=rel[3*k];rows[k+3]=rel[3*k+1];}
    mju_cross(rows+6,rows,rows+3);
    mju_quat2Mat(R,r+3);mju_mulMatMat(out,R,rows,3,3,3);
    mju_mat2Quat(base+3,out);
}
static void positions(int k){
    mju_copy(target->qpos,q+k*36,36);
    mj_kinematics(m,target);
    for(int i=0;i<31;i++){
        mju_copy3(actual+7*i,d->xpos+3*i);mju_copy4(actual+7*i+3,d->xquat+4*i);
        mju_copy3(goal+7*i,target->xpos+3*i);mju_copy4(goal+7*i+3,target->xquat+4*i);
    }
}
static double hand(const double*pose,const double*quat,int side,double*pt){
    double arm[3]={.0415,side?-.003:.003,0};
    mju_rotVecQuat(pt,arm,quat);mju_addTo3(pt,pose);
    return 0;
}
static void score(int k){
    double *r=q+k*36;
    info[0]=hypot(d->qpos[0]-r[0],d->qpos[1]-r[1]);
    info[1]=fabs(d->qpos[2]-r[2]);info[2]=0;
    for(int j=0;j<2;j++){
        int slot=10+3*j,id=23+7*j;
        double a[3],b[3];
        hand(d->xpos+id*3,d->xquat+id*4,j,a);
        hand(pos+42*k+3*slot,rot+56*k+4*slot,j,b);
        info[2]+=.5*mju_dist3(a,b);
    }
    for(int i=0;i<3;i++)info[3+i]=(metrics[i]+=info[i])/k;
}
static int warned(mjData*x){
    for(int k=0;k<mjNWARNING;k++)if(x->warning[k].number)return 1;
    return 0;
}
static void copy_state(void){
    mju_copy(pd->qpos,state->qpos,36);mju_copy(pd->qvel,state->qvel,35);mju_copy(pd->ctrl,state->ctrl,29);
    mju_zero(pd->qacc_warmstart,35);
}
static void update_plant(void){
    copy_state();
    mju_copy(plan->body_ipos,est->body_ipos,93);
    mju_copy(plan->body_mass,est->body_mass,31);
    mju_copy(plan->body_inertia,est->body_inertia,93);
    mju_copy(plan->body_subtreemass,est->body_subtreemass,31);
    mju_copy(plan->geom_friction,est->geom_friction,3*est->ngeom);
    mju_copy(plan->dof_frictionloss,est->dof_frictionloss,35);
    double reserve=plan->actuator_forcerange[1]/robot->effort[0];
    for(int i=0;i<29;i++){
        int j=i*mjNGAIN,b=i*mjNBIAS;
        plan->actuator_gainprm[j]=est->actuator_gainprm[j]*reserve;
        plan->actuator_biasprm[b+1]=est->actuator_biasprm[b+1]*reserve;
        plan->actuator_biasprm[b+2]=est->actuator_biasprm[b+2]*reserve;
    }
}
static uintptr_t refs[4];
SHOW(alloc) void*alloc(int n){return malloc(n);}
SHOW(init) uintptr_t*init(unsigned char*data,int bytes){
    uint32_t *n=(uint32_t*)data;unsigned char *buf=data+8;
    m=mj_loadModelBuffer(buf,n[0]);est=mj_loadModelBuffer(buf,n[0]);buf+=(n[0]+7)&~7;
    plan=mj_loadModelBuffer(buf,n[1]);buf+=(n[1]+7)&~7;
    robot=(Robot*)buf;
    if(!m||!est||!plan||m->nbody!=31||m->nu!=29||m->nv!=35||sizeof(Robot)!=1504)return NULL;
    q=(double*)(buf+sizeof(Robot));v=q+36*501;pos=v+35*501;rot=pos+42*501;lin=rot+56*501;
    if((unsigned char*)(lin+42*501)!=data+bytes)return NULL;
    d=mj_makeData(m);state=mj_makeData(est);pd=mj_makeData(plan);scratch=mj_makeData(plan);target=mj_makeData(m);
    work=aligned_alloc(32,(work_size()+31)&~(size_t)31);filter=calloc(1,filter_size()+8);
    if(!work||!filter||!d||!state||!pd||!scratch||!target)return NULL;
    memset(work,0,work_size());
    mju_copy(d->qpos,q,36);mju_copy(d->qvel,v,35);
    mju_copy(state->qpos,q,36);mju_copy(state->qvel,v,35);mju_copy(state->ctrl,q+7,29);
    sample();mju_zero(rows[0]+3,3);
    mj_kinematics(m,d);positions(0);
    mju_copy(info+48,q+7,29);mju_copy(info+77,q+7,29);
    refs[0]=(uintptr_t)actual;refs[1]=(uintptr_t)goal;refs[2]=(uintptr_t)info;refs[3]=(uintptr_t)calls;
    return refs;
}
SHOW(next) int next(double push){
    int k=idx;if(k>=500)return -1;
    memset(calls,0,sizeof calls);
    double base[7];
    odometry(base,q+k*36);
    int len=501-k;if(len>51)len=51;
    info[6]=count;info[7]=rows[count-1][2];info[8]=base[2];info[9]=len;
    int lag=f(est,state,robot,filter,rows,sent,k*4,count,k,base);
    if(lag<0||lag>122||lag%16>10||warned(state))return -2;
    info[10]=lag;info[11]=state->qpos[2];
    update_plant();
    int phase=0;
    for(int i=0;i<2;i++){
        phase=run(plan,pd,scratch,robot,work,out,*sent,q+k*36,v+k*35,pos+k*42,rot+k*56,lin+k*42,lag,k,len,51,0.);
        if(phase!=-89||warned(pd))break;
        copy_state();
    }
    if(phase==-90&&!warned(pd)){
        if(!k)mju_copy(out,state->qpos+7,29);
        phase=-1;
    }
    if(phase< -88||warned(pd)||depth)return -3;
    for(int i=0;i<29;i++)if(!(fabs(out[i])<=100))return -4;
    info[12]=phase;info[13]=d->time;info[14]=state->qpos[0];
    mju_copy(sent[k],out,29);mju_copy(d->ctrl,out,29);mju_copy(info+19,out,29);
    d->xfrc_applied[6*16+1]=info[15]=(k>=150&&k<155)?push:0;
    count=0;
    for(int i=0;i<4;i++){mj_step(m,d);sample();}
    if(warned(d))return -5;
    mj_forward(m,d);positions(k+1);score(k+1);
    mju_copy(info+48,d->qpos+7,29);mju_copy(info+77,q+(k+1)*36+7,29);
    info[16]=d->qpos[2];info[17]=d->ncon;info[18]=d->time;
    return ++idx;
}
