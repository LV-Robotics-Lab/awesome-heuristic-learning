// Actual C call paths, collected inside the WASI reactor, cleared at each public call.
#include <time.h>

int enter_kernel(int);
void leave_kernel(int *);
void controller_clock(struct timespec *);

#define WATCH(ID) int trace_guard __attribute__((cleanup(leave_kernel))) = enter_kernel(ID)
