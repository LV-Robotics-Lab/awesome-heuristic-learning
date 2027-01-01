/* Isolate Microduck Zero's public interface. All decisions are made in zero.c.
 * Compile with -DDEBUG_STOPS to use the statement-instrumented translation unit.
 * Values in the event tape are observations only, never read back as commands.
 */
#include <stdint.h>
#include <stddef.h>
#include "zero.h"
#define API(x) __attribute__((export_name(#x)))
#define COUNT 512

#ifdef DEBUG_STOPS
typedef struct { double site, value[6]; } detail;
static detail trace[COUNT];
static int used;
static int switches[3];  /* emit, mode (0 continue, 1 each, 2 main, 3 until), line */
static uint32_t continuation[2];
static uint64_t stack[8192];

__attribute__((import_module("env"), import_name("stop"))) extern void stop_here(void);
static void seen(int site, int line, int main, double a, double b, double c,
                 double d, double e, double f) {
    if (!switches[0]) return;
    if (used >= COUNT) __builtin_trap();
    trace[used++] = (detail){site, {a,b,c,d,e,f}};
    if (switches[1] == 1 || (switches[1] == 2 && main)
        || (switches[1] == 3 && switches[2] == line)) stop_here();
}
API(details) detail* details(void) { return trace; }
API(cursor) int* cursor(void) { return &used; }
API(options) int* options(void) { return switches; }
API(resume_area) uint32_t *resume_area(void) {
    continuation[0] = (uint32_t)stack;
    continuation[1] = (uint32_t)(stack + 8192);
    return continuation;
}
#define BEGIN() do { used = 0; } while (0)
#else
#define BEGIN() ((void)0)
#endif

#include "zero.c"

static zero_state state;
static zero_input in;
static zero_output out;
static zero_gait custom;
static double neutral[ZERO_JOINTS];
static double status[6];

API(addr) const void *addr(int key) {
    const void *values[] = {neutral, &in, &out, &custom, &zero_default_gait,
                            &zero_sprint_gait, &turn_gait, trim, status};
    return values[key];
}

API(boot) int boot(int32_t mode) {
    BEGIN();
    int result=zero_reset(&state,mode,neutral);
    if (!result) {
        in=(zero_input){0};
        out=(zero_output){0};
        for(int j=0;j<6;j++) status[j]=0;
    }
    return result;
}

API(step) int step(uint32_t dt, int profile) {
    BEGIN();
    int code = profile ? zero_step_gait(&state, &in, dt, &out, &custom)
                       : zero_step(&state, &in, dt, &out);
    if (!code) {
        status[0]=out.finished;
        status[1]=state.yaw_avg;
        status[2]=state.braking;
        status[3]=(double)state.elapsed_us;
        status[4]=(double)state.brake_us;
        status[5]=state.last_dt_us;
    }
    return code;
}

typedef char packet_ok[(sizeof(zero_input) == 23*sizeof(double) &&
                        offsetof(zero_output, finished) == 14*sizeof(double) &&
                        sizeof(zero_gait) == 38*sizeof(double)) ? 1 : -1];
