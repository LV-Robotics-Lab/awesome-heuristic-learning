// Adapter for the pinned NativePilot episode. Only the arrays read by the
// original evaluator cross the bridge. MuJoCo owns the full state.
#include <algorithm>
#include <coroutine>
#include <vector>
#include "nativepilot/autonomy_core.hpp"
#include "nativepilot/so101_sim.hpp"
#define HOST(name) __attribute__((import_module("env"),import_name(name)))
#define EXPORT(name) __attribute__((export_name(name)))
extern "C" {
 HOST("event") void event(int,double=0,double=0,double=0,double=0);
 HOST("init") void reset(double*);
 HOST("forward") void forward(double*,double*,double,double,double*);
 HOST("step") void step(double*,double*);
 HOST("jac") void jac(double*,double*);
}
using mjtNum=double;
struct mjModel {
 int nv=12;
 double body_mass[1],geom_friction[3],actuator_ctrlrange[12];
};
struct mjData {
 double state[13+12+3+9+3],ctrl[6];
 double *qpos=state,*qvel=state+13,*site_xpos=state+25,*site_xmat=state+28,*xpos=state+37;
};
struct Api {
 void resetData(mjModel*m,mjData*){ reset(m->actuator_ctrlrange); }
 void forward(mjModel*m,mjData*d){::forward(d->qpos,d->ctrl,m->body_mass[0],m->geom_friction[0],d->state);}
 void jacSite(mjModel*,mjData*,double*p,double*r,int){jac(p,r);}
 void step(mjModel*,mjData*d){::step(d->ctrl,d->state);}
};
struct Model{
 Api api;
 mjModel model;
 mjData data;
 mjModel *m=&model;
 mjData *d=&data;
 int bid_cube=0,gid_cube=0,sid_ee=0;
} cache;
Model& get_mj(){return cache;}

struct Episode{
 struct promise_type{
   Episode get_return_object(){return {std::coroutine_handle<promise_type>::from_promise(*this)};}
   std::suspend_always initial_suspend() noexcept {return {};}
   std::suspend_always final_suspend() noexcept {return {};}
   void unhandled_exception(){__builtin_trap();}
   void return_value(const np::So101EpisodeReport& r) {
     event(r.success?24:25,r.max_obj_z_mm,r.final_xy_err_mm,r.final_obj_speed,r.duration_s);
   }
 };
 std::coroutine_handle<promise_type> handle;
} current;
struct Packet{So101Obs obs;So101Act act;} last;
static_assert(sizeof(Packet)==288);
extern "C" EXPORT("packet") const Packet* packet(){return &last;}
#include "policy.inc"
namespace np { namespace {
#include "episode.inc"
extern "C" EXPORT("begin") void begin(int seed,int randomize){
 if(current.handle)current.handle.destroy();
 current=np::run_episode(&so101_policy,seed,randomize);
}
extern "C" EXPORT("tick") int tick(){
 current.handle.resume();
 return current.handle.done();
}
