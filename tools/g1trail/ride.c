// G1 on a trail. Independent scalar implementation of the public transfer policy
// in requiemk0612/hlrobot (see README). SI units except angles in radians.
// The trace records actual nested operations inside a 500 Hz control update.
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"
#define EXPORT(id) __attribute__((export_name(#id)))
#define STEP .002
#define PERIOD (2*M_PI)
#define BATCH 256
enum {GET_ON, PEDAL, ONE_LEG, REJOIN, SLOW, GET_OFF};
enum Event {
  PROJECT=1, ENV, STEP1, LOOK, ACT, TRANSFER, SEAT, FIRST_RIDE, DAMP,
  FILTER, INTERCEPT, PREDICT, PLAN, STEER, SPEED, FOOT, STOP_GOAL, BRAKE,
  DRIVE, TARGET, SOLVE, LEG_L, LEG_R, ARM_L, ARM_R, WRENCH, TORQUE, STEP2, JUDGE, CHECK
};
typedef struct {
  float pose[50], controls[29], stage, cadence, speed, bank, across, along, mu, push;
  float target, bend, turn, desired, demand, ankle, seat, off, lap, energy, slow, hold;
  float roll, closing, window, offset, wall, horizon, pad, estimate, fork, blend, kp;
  float soleL, soleR, wheelF, wheelR, shoeL, shoeR, coast, pull, peak, joint;
  float pads[6], load[6];
  // Consecutive pairs are (operation, value). Some operations repeat or are skipped.
  float n, ops[80], next[50];
} Frame;
static Frame batch[BATCH], *logline;
static double witness[2*BATCH][50];
static int pairOnly;
static inline void event(int id,double x) {
  int at=2*(int)logline->n++;
  if(at>=80)__builtin_trap();
  logline->ops[at]=id;
  logline->ops[at+1]=x;
}
// This world only runs single-threaded, using MuJoCo's inlined dispatch.
void mju_threadpool(mjData *d,int count){if(count || d->threadpool)__builtin_trap();}
int mju_numThreadPool(uintptr_t pool){__builtin_trap();}
void mju_dispatchPool(const mjModel *m,mjData *d,mjTaskFunc task,void *args,int n){__builtin_trap();}

typedef struct {
  double segments[4], checkpoints[12], rock[3], door[5][5], gust[2][3], surface[3];
  double visibility, checks[7], spacing, length, pads[3], exposure;
} Track;
typedef struct {
  Track road;
  double q[50], course[19], law[28], start, spare, limits[29];
  double grid[10401][5], end[14], initialTilt[4];
} Setup;
_Static_assert(sizeof(Setup)==52218*sizeof(double),"Input layout");
static Setup input;
static unsigned char scene[150000];
static mjModel *model;
static mjData *world,*solver,*viewer;
static double J[4][6*48], previous[29], desiredTorque[29];
static int tire[2],sole[2],tread[2],palm[2],gustStart[2];
typedef struct {
  int mode;
  double mount, turn, force, lowpass, lastS, tail, lateral, setV, off, solo, stop, still, damping;
} Rider;
static Rider rider;
typedef struct {
  double hip[3], roll,pitch, goal[4][3],force[4][3],tip[2];
} Target;
static inline double clip(double x,double lo,double hi){return x<lo?lo:x>hi?hi:x;}
static inline double sat(double x,double limit){return clip(x,-limit,limit);}
static inline double unit(double x){return clip(x,0,1);}
static inline double ramp(double x){double w=unit(x);return w*w*(3-2*w);}
static inline double angle(int leg){return leg? -1:1;}
static void grip(Target *p,int hand,double yaw,double drop,double force){
  double side=angle(hand)*.156;
  double *xy=p->goal[2+hand];
  xy[0]=.333-side*sin(yaw);
  xy[1]=side*cos(yaw);
  xy[2]=.938-drop;
  p->force[2+hand][2]=force;
}
static void crank(double *to,int side,double theta){
  double sign=angle(side);
  to[0]=.396+sign*.092*cos(theta);
  to[1]=sign*.132;
  to[2]=.245-sign*.092*sin(theta);
}
// Solve each regularized normal equation J'WJ dq = J'W delta with a
// preferred arm posture. The last Jacobians also map forces to torques.
static double updateChain(const Target *p,int chain){
  const int foot=chain<2;
  int width=foot?6:7, rowCount=foot?6:3;
  int dof=foot?6*(chain+1):21+7*(chain-2), body=dof+(foot?1:2);
  const double *m=solver->xmat+9*body;
  double offset[3]={foot?.035:.072,0,foot?-.035:0}, point[3];
  mju_mulMatVec3(point,m,offset);
  mju_addTo3(point,solver->xpos+3*body);
  double *jac=J[chain],*q=solver->qpos+1+dof;
  mj_jac(model,solver,jac,jac+144,point,body);
  double errors[6]={0,0,0,(m[5]-m[7])*.5,(m[6]-m[2])*.5,(m[1]-m[3])*.5};
  mju_sub3(errors,p->goal[chain],point);
  if(foot)errors[4]+=p->tip[chain];
  const double rest[7]={-.7,chain==2?.68:-.68,0,-.22,0,.94,0};
  double A[49]={0},b[7]={0},delta[7];
  const double reg=foot?1.6e-5:4e-5;
  for(int j=0;j<width;j++){
    A[j*width+j]=reg;
    if(!foot)b[j]=reg*(rest[j]-q[j]);
  }
  for(int r=0;r<rowCount;r++){
    double *row=jac+48*r+dof;
    for(int j=0;j<width;j++){
      double factor=row[j]*(r<3?1:.012);
      b[j]+=factor*errors[r];
      for(int k=0;k<=j;k++)A[j*width+k]+=factor*row[k];
    }
  }
  mju_cholFactor(A,width,1e-10);
  mju_cholSolve(delta,A,b,width);
  for(int j=0;j<width;j++){
    double *range=model->jnt_range+2*(dof-5+j);
    q[j]=clip(q[j]+sat(delta[j],.22),range[0]+.025,range[1]-.025);
  }
  return mju_norm3(errors)*1000;
}
static void motors(const Target *p,double damping){
  const double P[]={2600,2600,1250,2350,950,650,1600,1600,1800,600,520,340,510,125,110,100};
  const double D[]={46,46,17,35,9,6,27,35,38,11,10,6,8,1.8,1.7,1.7};
  mju_copy3(solver->qpos,p->hip);
  solver->qpos[19]=0;
  solver->qpos[20]=p->roll;
  solver->qpos[21]=p->pitch;
  for(int it=0;it<2;it++){
    mj_kinematics(model,solver);
    mj_comPos(model,solver);
    event(SOLVE,it+1);
    for(int c=0;c<4;c++)event(LEG_L+c,updateChain(p,c));
  }
  double peak=0;
  for(int i=0;i<29;i++){
    double external=0;
    for(int c=0;c<4;c++)
      for(int r=0;r<3;r++)external+=J[c][48*r+i+6]*p->force[c][r];
    double set=solver->qpos[i+7];
    double speed=sat((set-previous[i])/STEP,12);
    previous[i]=set;
    int k=i<12?i%6:i<15?i-6:9+(i-15)%7;
    desiredTorque[i]=external;
    double pd=P[k]*(set-world->qpos[i+7])+damping*D[k]*(speed-world->qvel[i+6]);
    world->ctrl[i]=sat(pd+world->qfrc_bias[i+6]+external,model->actuator_ctrlrange[2*i+1]);
    logline->controls[i]=world->ctrl[i];
    if(fabs(world->ctrl[i])>peak){peak=fabs(world->ctrl[i]);logline->joint=i;}
  }
  logline->peak=peak;
  logline->kp=damping;
  logline->ankle=desiredTorque[(int)logline->joint];
  event(WRENCH,logline->ankle);
  event(TORQUE,peak);
}

// Feet are measured in the bike frame. Only use contacts at this step.
static void transferState(int leaving){
  int contacts=0;
  for(int i=0;i<world->ncon;i++){
    const mjContact *c=world->contact+i;
    if(c->dist>0)continue;
    int l=model->geom_bodyid[c->geom[0]], r=model->geom_bodyid[c->geom[1]];
    int pair=(l<r?l*40+r:r*40+l);
    switch(pair){
      case 7:contacts|=1;break;
      case 13:contacts|=2;break;
      case 71:contacts|=4;break;
      case 317:contacts|=8;break;
      case 558:contacts|=16;break;
    }
  }
  double diff[3],foot[3],t=rider.mount;
  mju_sub3(diff,world->site_xpos+3,world->qpos+36);
  mju_mulMatTVec3(foot,world->xmat+279,diff);
  event(TRANSFER,contacts);
  if(leaving){
    if(t>2.63 && t<=2.65 && !(contacts&1))return;
    if(t>1.38 && t<=1.4 && (foot[1]<.04 || foot[2]>.015))return;
    rider.mount=fmax(0,t-STEP*input.law[26]);
  }else{
    if(t>=1.39 && t<1.41 && (!(contacts&4) || world->qpos[2]>.681))return;
    if(t>=2.55 && t<2.57 && foot[1]>-.09)return;
    if(t<4.54)rider.mount+=STEP;
    else if(contacts==28)rider.mode=PEDAL;
  }
}
static void getOnOff(Target *p,int leaving,int balance){
  double f=rider.mount,t=ramp(f/1.4),cross=ramp((f-1.7)/.80),up=ramp((f-1.4)/.5);
  const double *par=input.law;
  p->hip[0]=.046*(1-ramp((f-.6)/.8));
  p->hip[1]=.143-.139*ramp(f/1.1)-.004*cross;
  p->hip[2]=.765-.095*t;
  p->roll=.04*t+(.025*up-.065*cross);
  p->pitch=.18-.10*t-.06*ramp((f-2.3)/1.7);
  for(int i=0;i<2;i++){
    double *x=p->goal[i],target[3];
    x[0]=.115; x[1]=i?.068:.21; x[2]=-.0001;
    if(i){
      x[0]-=(.005+(leaving?0:par[22]))*up;
      x[1]-=.2*cross;
      x[2]+=.145*up;
    }
    crank(target,i,world->qpos[47]);
    double early=!leaving?par[23]:0;
    double lift=ramp((f-(i?2.26-early:2.65))/.65);
    double forward=ramp((f-(i?2.93:3.32))/.73);
    double release=ramp((f-(i?3.72:4.07))/.48);
    double high=leaving?.325:fmax(.325,target[2]+par[21]);
    x[2]+=lift*(high-x[2]);
    for(int j=0;j<3;j++)x[j]=x[j]*(1-forward)+target[j]*forward;
    x[2]+=(high-target[2])*forward*(1-release);
    p->tip[i]=.36*lift*(1-ramp((f-(i?3.16:3.55))/.42));
    p->force[i][2]=-12*release;
    grip(p,i,0,.0001,-16);
  }
  if(leaving){
    double extent=ramp((1.75-f)/.55)*ramp(f/.88);
    p->hip[1]+=par[19]*extent;
    p->roll-=par[20]*extent;
  }
  logline->seat=f;
  event(SEAT,p->hip[2]);
  if(balance){
    double *m=world->xmat+279;
    double lean=atan2(m[7],m[8])+.26*world->qvel[38];
    double demand=unit((1.7-f)/.55)*sat(input.course[14]*lean,.13);
    rider.damping+=.025*(demand-rider.damping);
    p->roll-=rider.damping;
    event(DAMP,rider.damping);
  }
}

static double station,cross,heading,headingX,headingY;
static void point(double s,double *out){
  double key=clip(s,-3,input.road.length-.01)/input.road.spacing;
  int j=key>0?(int)key:0;
  double *a=input.grid[j],*b=input.grid[j+1];
  for(int i=0;i<5;i++)out[i]=a[i]+(key-j)*(b[i]-a[i]);
}
static void project(){
  double xy[5],*q=world->qpos+36;
  for(int i=0;i<3;i++){
    point(station,xy);
    double a=q[0]-xy[0],b=q[1]-xy[1];
    headingX=xy[2];headingY=xy[3];
    cross=b*headingX-a*headingY;
    if(i<2)station+=(a*headingX+b*headingY)/fmax(.5,1-xy[4]*cross);
  }
  heading=atan2(headingY,headingX);
}
// Three samples of a raised cosine give a target, tangent and curvature.
static void addBulge(double *samples,double range,double offset){
  for(int i=0;i<3;i++){
    double u=sat((range+(1-i)*2.5)/16,1);
    samples[i]+=offset*.5*(1+cos(M_PI*u));
  }
}
static double sight[5][5],preview,after,ahead;
static int count;
static void look(){
  double xy[5],*b=input.road.segments;
  ahead=station<b[1]?b[0]-station:station<b[3]?b[2]-station:-1;
  after=station<b[1]?-1:station<b[2]?station-b[1]:station-b[3];
  point(station+input.course[5],xy);
  preview=xy[4];count=0;
  for(int j=0;j<5;j++){
    const double *gate=input.road.door[j];
    double range=gate[0]-station;
    if(range<0||range>input.road.visibility)continue;
    double omega=PERIOD*gate[3],arg=gate[4]+world->time*omega;
    double *sample=sight[count++];
    sample[0]=range;
    sample[1]=gate[1]+gate[2]*sin(arg);
    sample[2]=gate[2]*omega*cos(arg);
    sample[3]=omega;
    sample[4]=(j%2==0 && range<=input.road.exposure)?input.road.pads[j/2]:0;
    if(count==1){
      logline->closing=range;
      logline->window=sample[1];
      logline->wall=j+1;
      logline->pad=sample[4];
      logline->horizon=sample[2];
    }
  }
  event(LOOK,count);
}
static void predictLine(double velocity,double roll){
  const double *g=input.course;
  double sample[3]={0};
  rider.lowpass+=.012*(velocity-rider.lowpass);
  event(FILTER,rider.lowpass);
  if(station>rider.lastS)addBulge(sample,rider.lastS-station,rider.tail);
  for(int j=0;j<count;j++){
    const double *door=sight[j];
    double target;
    if(door[3]==0){
      target=door[1]+g[12]*door[4];
      event(INTERCEPT,target);
    }else{
      double angle=door[3]*g[8]*door[0]/fmax(1.5,rider.lowpass);
      target=door[1]*cos(angle)+door[2]/door[3]*sin(angle);
      event(PREDICT,target);
    }
    target*=g[9];
    if(!j)logline->estimate=target;
    addBulge(sample,door[0],target);
    if(door[0]<.025){
      rider.tail=target;
      rider.lastS=station+door[0];
    }
  }
  rider.lateral=sample[1];
  double slope=atan2(sample[2]-sample[0],5);
  double turn=preview+(sample[0]+sample[2]-2*sample[1])/6.25;
  logline->target=sample[1];logline->bend=turn;
  event(PLAN,sample[1]);
  const double *m=world->xmat+279;
  double yaw=remainder(heading-atan2(m[3],m[0]),PERIOD);
  double request=g[6]*(sample[1]-cross)+g[7]*(yaw+slope)+g[3]*turn;
  request-=input.law[5]*(roll+.13*world->qvel[38]);
  logline->offset=request;
  rider.turn+=sat(input.law[2]*sat(request,.28)-rider.turn,.8*STEP);
  event(STEER,rider.turn);
  // Preserve the full precision for trunk control.
  preview=turn;
}

static void pedaling(Target *p,double speed,double delta,int launching,double *damping){
  const double *par=input.law,*g=input.course;
  double a=world->qpos[47],w=world->qvel[45];
  if(!launching){
    if(station>72)rider.setV=g[0];
    if(after>=0 && ahead>12)rider.setV=g[1];
    double rock=input.road.rock[0]-station;
    if(rock<10 && rock> -7)rider.setV=g[2];
    if(delta>=2)rider.setV=par[18];
    if(rider.mode==PEDAL && delta>=22 && delta<35 && speed>3.65 && fmod(a+PERIOD-g[10],PERIOD)<.04)
      rider.mode=ONE_LEG;
    if(rider.mode==ONE_LEG){
      rider.off=fmin(1,rider.off+STEP*2);
      if(rider.off>=1 && speed>3.55)rider.solo+=STEP;
      if(rider.solo>g[16])rider.mode=REJOIN;
    }else if(rider.mode==REJOIN)rider.off=fmax(0,rider.off-STEP*1.9);
    if(delta>=g[13] && rider.mode<SLOW){
      rider.mode=SLOW;
      rider.stop=PERIOD*round((a+(80-delta)/.564)/PERIOD);
      event(STOP_GOAL,rider.stop);
    }
    if(rider.mode==REJOIN)rider.setV=par[24];
  }
  double remain=(rider.stop-a)*.564;
  if(rider.mode==SLOW)rider.setV=sqrt(fmax(0,.88*remain));
  event(SPEED,rider.setV);
  double err=rider.setV-speed;
  rider.force=par[1]*par[3]*sat(260*err,205);
  double advance=par[9]*unit(1-speed);
  if(rider.mode==SLOW){
    rider.force=sat(remain<1?280*remain-300*speed:320*err-125,235);
    advance=sat(.3*(rider.stop-a)-.14*speed,.11)*unit(1-remain);
    logline->coast=remain;
    event(BRAKE,remain);
  }
  if(rider.mode==ONE_LEG)rider.force=par[16];
  event(DRIVE,rider.force);
  double lifted=ramp(rider.off);
  if(rider.mode==REJOIN || rider.mode==ONE_LEG)event(FOOT,lifted);
  p->hip[2]=.67;
  p->pitch=.02;
  p->roll=launching?0:sat(-g[4]*preview,.28);
  double press=delta>17?par[17]:unit(speed-4);
  if(rider.mode==REJOIN){
    press+=(par[25]-press)*(1-lifted);
    *damping+=(g[17]-par[6])*(1-lifted);
  }
  for(int i=0;i<2;i++){
    double sign=angle(i);
    double theta=a+w*.001+advance;
    double *toe=p->goal[i],*load=p->force[i];
    crank(toe,i,theta);
    toe[2]-=par[10]*.001*press;
    if(rider.mode==REJOIN)toe[2]-=.001*g[18]*sign*(1-lifted);
    grip(p,i,rider.turn,par[13]*.001*press,-13);
    double f=fmax(0,sign*rider.force*(cos(a)-.95*sin(a)));
    double boost=rider.mode==SLOW?0:unit(1-speed);
    load[0]=.96*f+par[7]-sign*sin(a)*par[8]*boost;
    load[2]=-11-par[7]-f;
    if(i && lifted>0){
      const double bent[3]={.305,-.12,.437};
      for(int j=0;j<3;j++){
        toe[j]=toe[j]*(1-lifted)+bent[j]*lifted;
        load[j]*=1-lifted;
      }
      p->tip[i]=.24*lifted;
    }
  }
}
static void act(){
  Target p={0};
  double *mat=world->xmat+279,*vel=world->qvel;
  double yaw=atan2(mat[3],mat[0]),roll=atan2(mat[7],mat[8]);
  double forward=cos(yaw)*vel[35]+sin(yaw)*vel[36],damping=input.law[6];
  logline->roll=roll;logline->speed=forward;
  event(ACT,rider.mode);
  int balancing=rider.mode==GET_OFF;
  if(rider.mode==SLOW){
    int steady=fabs(forward)<.03 && fabs(rider.stop-world->qpos[47])<.32;
    rider.still=steady?rider.still+STEP:0;
    if(rider.still>.45){rider.mode=GET_OFF;rider.mount=4.55;}
  }
  if(rider.mode==GET_ON||rider.mode==GET_OFF){
    int exiting=rider.mode==GET_OFF;
    transferState(exiting);
    if(rider.mode==PEDAL){
      // At the handoff the launch law takes one update in the global frame.
      double target=-.075*world->qpos[37]+.56*(0-yaw)-input.law[5]*(roll+.13*vel[38]);
      rider.turn+=sat(sat(target,.19)-rider.turn,.8*STEP);
      event(FIRST_RIDE,rider.turn);
      pedaling(&p,vel[35],-1000,1,&damping);
    }else getOnOff(&p,exiting,balancing);
  }else{
    predictLine(forward,roll);
    pedaling(&p,forward,ahead>0?-1000:after,0,&damping);
  }
  logline->bank=p.roll;logline->desired=rider.setV;logline->turn=rider.turn;
  logline->stage=rider.mode;logline->off=rider.off;logline->lap=rider.solo;
  logline->demand=rider.force;logline->cadence=world->qvel[45];
  logline->fork=world->qpos[44];
  event(TARGET,p.goal[1][2]);
  motors(&p,damping);
}


// Independent instrumentation. Forces are read after mj_step2. The contact
// frame, geometry and generalized coordinates below refer to mj_step1.
static int ticks,stopped,slow,hold;
static double brakeFrom,absorbed,errors[6],weights[6];
static int scoreWheel(int i,double load){
  double *pos=world->geom_xpos+3*tire[i],path[5];
  point(station,path);
  double u=pos[0]-path[0],v=pos[1]-path[1];
  double along=station+u*headingX+v*headingY;
  for(int k=0;k<3;k++){
    int j=2*k+i;
    const double *gap=input.road.door[2*k];
    if(weights[j]>=0 || along<gap[0])continue;
    errors[j]=v*headingX-u*headingY-gap[1]-input.road.pads[k];
    weights[j]=load;
    return j+1;
  }
  return 0;
}
static int terminal(double phase,double rate,double speed){
  double wheel[2]={0},foot[2]={0},handle=0,seat=0,illegal=0,work[2]={0};
  const double *rot=world->xmat+279;
  for(int j=0;j<world->ncon;j++){
    const mjContact *c=world->contact+j;
    if(c->efc_address<0||c->dist>0)continue;
    double load=world->efc_force[c->efc_address];
    if(load<=0)continue;
    int a=c->geom[0],b=c->geom[1];
    int ba=model->geom_bodyid[a],bb=model->geom_bodyid[b];
    if(!ba||!bb){
      int moving=bb?b:a;
      if(moving==tire[0])wheel[0]+=load;
      else if(moving==tire[1])wheel[1]+=load;
      else if(moving==sole[0])foot[0]+=load;
      else if(moving==sole[1])foot[1]+=load;
      else illegal+=load;
      continue;
    }
    if((ba==1&&bb==31)||(ba==31&&bb==1))seat+=load;
    for(int i=0;i<2;i++){
      if((a==palm[i]&&bb==35)||(b==palm[i]&&ba==35))handle+=load;
      if(!((a==sole[i]&&b==tread[i])||(b==sole[i]&&a==tread[i])))continue;
      double contact[6],force[3],local[3];
      mj_contactForce(model,world,j,contact);
      mju_mulMatTVec3(force,c->frame,contact);
      mju_mulMatTVec3(local,rot,force);
      double sign=angle(i)*(b==tread[i]?1:-1);
      work[i]-=sign*.092*(sin(phase)*local[0]+cos(phase)*local[2])*rate*.001;
    }
  }
  logline->wheelF=wheel[0];logline->wheelR=wheel[1];
  logline->shoeL=foot[0];logline->shoeR=foot[1];
  logline->pull=seat;logline->blend=handle;
  scoreWheel(0,wheel[0]);
  scoreWheel(1,wheel[1]);
  double tilt=atan2(rot[7],rot[8]),height=world->xpos[3+2]-world->xpos[31*3+2];
  if(illegal>0||fabs(tilt)>.55||height<.43)return -1;
  const double *limit=input.end;
  if(!brakeFrom && station<limit[0])return 0;
  if(!brakeFrom)brakeFrom=station;
  else absorbed-=work[0]+work[1];
  int inzone=station>=limit[1]&&station<=limit[2];
  if(slow<limit[6]){
    if(inzone && speed<=limit[5] && station-brakeFrom>=limit[4] && absorbed>=limit[3])slow++;
    else slow=0;
    return 0;
  }
  double v[3],local[3],xy[3];
  for(int i=0;i<3;i++){
    mju_sub3(v,i==2?world->xpos+3:world->site_xpos+3*i,world->xpos+31*3);
    mju_mulMatTVec3(local,rot,v);
    xy[i]=local[1];
  }
  double torso=acos(sat(world->xmat[16*9+8],1));
  double hip=(xy[2]-height*sin(tilt))/cos(tilt);
  int clear=hip>=limit[8] && height>=limit[9] && xy[0]>=limit[7] && xy[1]>=limit[7];
  int stable=foot[0]>0 && foot[1]>0 && handle>0 && !seat && wheel[0]>0 && wheel[1]>0;
  logline->soleL=xy[0];logline->soleR=xy[1];
  if(inzone && clear && stable && speed<=limit[10] && torso<=limit[11] && fabs(tilt)<=limit[12])hold++;
  else hold=0;
  return hold>=limit[13];
}

// The upstream runner stops a trial immediately on geometry or actuator
// violations. Remaining criteria (recovery, speed windows, single-leg
// duration, contact, etc.) belong to the separate Python judge.
static inline double extent(const double *basis,const double *size,double x,double y){
  double reach=0;
  for(int j=0;j<3;j++)reach+=fabs(basis[j]*x+basis[3+j]*y)*size[j];
  return reach;
}
static int clearance(){
  for(int j=0;j<29;j++){
    double q=world->qpos[7+j],*limits=model->jnt_range+2*j+2;
    if(q-limits[0]<-1e-5||limits[1]-q<-1e-5||fabs(world->qvel[6+j])/input.limits[j]>1.00001)
      return -4;
  }
  double c[5],post[5],door=1e6,opening=0;
  point(station,c);
  int near=0;
  const Track *r=&input.road;
  for(int j=0;j<12;j++)
    if(fabs(station-r->checkpoints[j])<3){
      point(r->checkpoints[j],post);
      near=1;
    }
  for(int j=0;j<5;j++){
    const double *b=r->door[j];
    if(fabs(station-b[0])<3){
      door=b[0]-station;
      opening=b[1]+b[2]*sin(b[4]+world->time*(PERIOD*b[3]));
    }
  }
  const double *limits=r->checks;
  for(int j=0;j<model->ngeom;j++){
    if(!model->geom_contype[j]||!model->geom_bodyid[j])continue;
    const double *box=model->geom_aabb+6*j,*axes=world->geom_xmat+9*j;
    double x=world->geom_xpos[3*j],y=world->geom_xpos[3*j+1];
    for(int i=0;i<3;i++){
      x+=axes[i]*box[i];
      y+=axes[3+i]*box[i];
    }
    double ds=(x-c[0])*c[2]+(y-c[1])*c[3];
    double dy=(y-c[1])*c[2]-(x-c[0])*c[3];
    double length=extent(axes,box+3,c[2],c[3]),width=extent(axes,box+3,-c[3],c[2]);
    double end=fabs(ds)+length;
    if(fabs(dy)+width+.067*end*end+.002>2.4)return -5;
    if(fabs(ds-door)<=length+limits[5]+limits[6]&&limits[4]-fabs(dy-opening)-width-limits[6]<=0)return -6;
    if(near&&fabs((x-post[0])*post[2]+(y-post[1])*post[3])<=extent(axes,box+3,post[2],post[3])+limits[6]){
      double offset=(y-post[1])*post[2]-(x-post[0])*post[3];
      if(limits[3]-fabs(offset)-extent(axes,box+3,-post[3],post[2])-limits[6]<0)return -7;
    }
  }
  return 0;
}


EXPORT(proof) double *evidence(){return witness[0];}
EXPORT(pairTrial) void limitRun(int flag){pairOnly=flag;}
EXPORT(seed) Setup *seedBuffer(){return &input;}
EXPORT(scene) void *mjb(){return scene;}
EXPORT(records) void *stream(){return batch;}
EXPORT(stride) int stride(){return sizeof(Frame)/sizeof(float);}
EXPORT(coordinates) double *coordinates(){return world->qpos;}
EXPORT(count) int clockTicks(){return ticks;}
EXPORT(state) int status(){return stopped;}
EXPORT(positions) double *positions(){return viewer->xpos;}
EXPORT(rotations) double *rotations(){return viewer->xquat;}
EXPORT(rig) int rig(int size){
  model=mj_loadModelBuffer(scene,size);
  if(!model||model->nv!=48||model->nq!=50||model->nu!=29||model->nbody!=39)return 0;
  viewer=mj_makeData(model);
  return !!viewer;
}
EXPORT(pose) double *viewerPose(){return viewer->qpos;}
EXPORT(render) void render(){
  mj_kinematics(model,viewer);
}
EXPORT(begin) int start(int size){
  if(!rig(size))return 0;
  world=mj_makeData(model);
  solver=mj_makeData(model);
  if(!world||!solver)return 0;
  mju_copy(world->qpos,input.q,50);
  mju_copy(solver->qpos+7,input.q+7,29);
  mju_copy(previous,input.q+7,29);
  mj_forward(model,world);
  rider=(Rider){.setV=6.95,.lastS=-1000};
  station=input.start;
  tire[0]=mj_name2id(model,mjOBJ_GEOM,"front_tire");
  tire[1]=mj_name2id(model,mjOBJ_GEOM,"rear_tire");
  for(int i=0;i<2;i++){
    sole[i]=mj_name2id(model,mjOBJ_GEOM,i?"right_shoe":"left_shoe");
    palm[i]=mj_name2id(model,mjOBJ_GEOM,i?"right_palm":"left_palm");
    tread[i]=mj_name2id(model,mjOBJ_GEOM,i?"right_tread":"left_tread");
    gustStart[i]=-1;
  }
  for(int i=0;i<6;i++){weights[i]=-1; errors[i]=0;}
  ticks=stopped=slow=hold=0;
  brakeFrom=absorbed=0;
  return 1;
}
static void step(){
  project();
  event(PROJECT,station);
  const double *zone=input.road.surface;
  double mu=(station>=zone[0]&&station<=zone[1])?zone[2]:1.05;
  double push=0;
  for(int i=0;i<2;i++){
    model->geom_friction[3*tire[i]]=mu;
    double *gust=input.road.gust[i];
    if(gustStart[i]<0&&station>=gust[0])gustStart[i]=ticks;
    if(gustStart[i]>=0&&ticks-gustStart[i]<gust[2])push=gust[1];
  }
  world->xfrc_applied[96]=-headingY*push;
  world->xfrc_applied[97]=headingX*push;
  event(ENV,push);
  mj_step1(model,world);
  event(STEP1,world->ncon);
  if(!(ticks&1)){
    logline->along=station;logline->across=cross;logline->mu=mu;logline->push=push;
    look();
    act();
  }
  int failed=clearance();
  event(CHECK,failed);
  double phase=world->qpos[47],rate=world->qvel[45];
  double speed=hypot(world->qvel[35],world->qvel[36]);
  mj_step2(model,world);
  event(STEP2,ticks+1);
  stopped=terminal(phase,rate,speed);
  if(!stopped)stopped=failed;
  ticks++;
  for(int j=0;j<mjNWARNING;j++)if(world->warning[j].number)stopped=-2;
  if(ticks>=225000 && !stopped)stopped=-3;
  if(pairOnly&&ticks==60000 && !stopped)stopped=2;
  event(JUDGE,stopped);
}
#ifdef COMPARE
EXPORT(half) void single(){
  logline=batch;
  if(!(ticks&1))memset(logline,0,sizeof(*logline));
  step();
}
#endif
EXPORT(advance) int advance(int requested){
  int rows=0;
  while(rows<BATCH && rows<requested && !stopped){
    logline=batch+rows++;
    memset(logline,0,sizeof(*logline));
    for(int half=0;half<2 && !stopped;half++){
      double *record=witness[2*(rows-1)+half];
      mju_copy(record,world->qpos,50);
      float *q=half?logline->next:logline->pose;
      for(int i=0;i<50;i++)q[i]=record[i];
      step();
    }
    logline->energy=absorbed;logline->slow=slow;logline->hold=hold;
    for(int i=0;i<6;i++){logline->pads[i]=errors[i];logline->load[i]=weights[i];}
  }
  return rows;
}
