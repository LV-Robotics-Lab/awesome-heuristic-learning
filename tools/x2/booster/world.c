// T2 and X2 share an engine, with different model sizes and ground randomization.
#define ROBOT_BODIES 33
#define ROBOT_GEOMS 32
#define VARIABLE_GROUND 1
#include "../world.c"

SHOW(matrixQuat) void matrix_quat(void) { mju_mat2Quat(buffer+9,buffer); }
SHOW(fixed) void **fixed(void) {
  static void *args[7];
  return args;
}

static int last_lag, last_plan;
void note_control(int lag, int code) { last_lag = lag; last_plan = code; }
SHOW(lag) int observed_lag(void) { return last_lag; }
SHOW(planStatus) int observed_plan(void) { return last_plan; }
