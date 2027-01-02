// Links to the unmodified NativePilot evaluator and policy. For a second
// comparison the policy receives the exact observations produced in Chrome.
#include <cstdio>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include "nativepilot/so101_sim.hpp"
extern "C" So101Act so101_policy(const So101Obs* o);
int main(int argc,char** argv){
  static_assert(sizeof(So101Obs)==256 && sizeof(So101Act)==32);
  if(argc==1){
    for(int seed=1;seed<=50;seed++){
      const auto r=np::run_so101_episode(so101_policy,seed,true);
      std::printf("[%d,%d,%.9g,%.9g,%.9g,%.9g]\n", seed, r.success, r.max_obj_z_mm,
        r.final_xy_err_mm, r.final_obj_speed, r.duration_s);
    }
    auto r=np::run_so101_episode(so101_policy,0,false);
    std::printf("[0,%d,%.9g,%.9g,%.9g,%.9g]\n",r.success,r.max_obj_z_mm,r.final_xy_err_mm,r.final_obj_speed,r.duration_s);
    return 0;
  }
  FILE* file=std::fopen(argv[1],"rb");
  if(!file)return 1;
  int n=0,mismatch=0;
  float error=0.f;
  So101Obs o;
  So101Act command;
  while(std::fread(&o,sizeof(o),1,file)){
    if(!std::fread(&command,sizeof(command),1,file))return 2;
    const auto ref=so101_policy(&o);
    n++;
    if(ref.next_stage!=command.next_stage || ref.next_stage_steps!=command.next_stage_steps)mismatch++;
    for(int j=0;j<6;j++){
      const float diff=std::abs(ref.q_target[j]-command.q_target[j]);
      if(!std::isfinite(diff))return 3;
      error=std::max(diff,error);
    }
  }
  std::printf("{\"decisions\":%d,\"transitionMismatches\":%d,\"maxTargetErrorRad\":%.9g}\n",n,mismatch,error);
}
