// Compile the pinned sensor and arena loop against the MuJoCo WASM host.
// The host synchronizes qpos, qvel, sensor data and collision flags on each tick.
#include <random>
#include <cstddef>
#include <algorithm>
#include <cmath>
using namespace std;

extern "C" {
__attribute__((import_module("sim"),import_name("ray")))
double ray(const double*,const double*,int*);
__attribute__((import_module("sim"),import_name("event")))
void event(int,double,double,double);
__attribute__((import_module("sim"),import_name("points")))
void points(const void*,int,double);
}
static bool trace;
static void hit(int pos,double a=0,double b=0,double c=0){
  if(trace)event(pos,a,b,c);
}
#include "real/avoid_long.hpp"
using mjtByte = unsigned char;
struct mjModel {double actuator_ctrlrange[24];};
struct mjData {double qpos[19],qvel[18],sensordata[7],ctrl[12];};
static double mj_ray(mjModel*,mjData*,const double*o,const double*v,const mjtByte*,int,int,int*id,void*){
  return ray(o,v,id);
}
#include "sensor.inc"

static mjModel model;
static mjData data_;
static AvoidLong nav;
static Policy gait;
static Params& p=gait.p;
static mt19937 rng;
static Command history[16];
static double loss,stopAt,blindAt;
static constexpr int iq=0,ig=4,steering=1;
static int delay;
static double values[32];

extern "C" {
double *io(){return values;}
double *physics(){return data_.qpos;}
double *limits(){return model.actuator_ctrlrange;}

void reset(){
  nav=AvoidLong{};
  gait=Policy{};
  static_assert(sizeof(Params)==15*sizeof(double));
  __builtin_memcpy(&p,values,sizeof(Params));
  rng.seed((unsigned)values[15]);
  delay=(int)values[16];
  loss=values[17];
  stopAt=values[18];
  blindAt=values[19];
  nav.max_t=values[20];
}

void act(int i,int record){
  trace=record;
  auto m=&model;
  auto d=&data_;
  #include "loop.inc"
  values[0]=yaw;
  values[1]=int(nav.state);
  values[2]=nav.chosen_delta;
  values[3]=nav.desired_heading;
  values[4]=nav.heading;
  values[5]=nav.drive;
  values[6]=nav.nearest_front;
  values[7]=nav.latched;
  values[8]=nav.last_scan;
  values[9]=acos(clamp(1-2*(q[1]*q[1]+q[2]*q[2]),-1.,1.))*180/M_PI;
  values[10]=gait.alert;
  __builtin_memcpy(values+11,history[i%16].q,sizeof(Command));
}
}
