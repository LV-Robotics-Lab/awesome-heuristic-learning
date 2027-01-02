// Reference bridge for the single-threaded MuJoCo build.
#include <mujoco/mujoco.h>
#include "engine/engine_thread.h"
void mju_threadpool(mjData *d,int count) {
  if(count || d->threadpool) __builtin_trap();
}
int mju_numThreadPool(uintptr_t p) { __builtin_trap(); }
void mju_dispatchPool(const mjModel *m,mjData *d,mjTaskFunc fn,void *arg,int n) {
  __builtin_trap();
}
