#include "code_as_wbc/controller.hpp"
#include <algorithm>
#include <array>
#include <cmath>

using namespace code_as_wbc;
static float input[128], output[160];
extern "C" {
float* wbc_input(){return input;}
float* wbc_output(){return output;}
int wbc_run(int initial){
  static Controller controller; Input s;
  auto *ptr=input;
  auto read=[&](auto& f){std::copy_n(ptr,f.size(),f.begin());ptr+=f.size();};
  read(s.q);read(s.dq);read(s.angular);read(s.gravity);
  s.imu_yaw=*ptr++;
  read(s.command);read(s.pose);
  std::copy_n(ptr,14,s.upper.begin()+1);
  if(initial&&!controller.reset(s.q))return -1;
  Output y{};
  if(!controller.step(s,y))return -2;
  ptr=output;
  auto write=[&](const auto& f){ptr=std::copy(f.begin(),f.end(),ptr);};
  write(y.target);write(y.raw_action);write(y.action);write(y.effective_command);
  write(y.pose_reference);write(y.measured_torso_rpy);
  *ptr++=y.measured_height;*ptr++=y.geometry_valid;
  *ptr++=controller.in_rescue();*ptr++=controller.support().weight_fraction;
  *ptr++=controller.support().grounded;*ptr++=controller.support().probing;
  *ptr++=controller.support().inhibited;*ptr++=y.velocity_receipt;
  *ptr++=y.height_receipt;*ptr++=y.stand_intent;
  *ptr++=controller.gyro_bias();*ptr++=controller.model_mass();
  return int(ptr-output);
}
}
