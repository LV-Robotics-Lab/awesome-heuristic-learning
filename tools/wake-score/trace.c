/* Instrumentation layer. The reviewed template replaces INSERT_HERE at build time.
 * All model bytes are populated at runtime. No firmware or training data. */
#include <stdint.h>
#include "ww_esp32c3_xiaozhi.h"

static ww_xiaozhi_state_t state;
static int16_t audio[320], observed[1024];
static uint32_t async_data[8192];
static int32_t calls[64], line, block, total, active, evaluated, hit;
static uint32_t called[64], stamp;

static void enter(int n) {
    calls[n]++;
    called[n] = ++stamp;
}
static uint8_t coefficients[4680];

__attribute__((import_module("env"), import_name("halt"))) void halt(void);

static void inspect(int n, int b, int64_t value, const int16_t *x) {
    if (!active) return;
    line = n;
    block = b;
    total = (int32_t)value;
    if (x) for (int i = 0; i < 1024; ++i) observed[i] = x[i];
    halt();
}
static int finished(int n, int result) {
    line = n;
    return result;
}

/* INSERT_HERE */

#define EXPORT(name) __attribute__((export_name(name)))
EXPORT("context") uint32_t *context(void) {
    async_data[0] = (uint32_t)&async_data[2];
    async_data[1] = (uint32_t)&async_data[8192];
    return async_data;
}
EXPORT("weights") uint8_t *weights(void) {return coefficients;}
EXPORT("pcm") int16_t *pcm(void) {return audio;}
EXPORT("spec") uint8_t *spec(void) {return &state.spec[0][0];}
EXPORT("vector") int16_t *vector(void) {return observed;}
EXPORT("counters") int32_t *counters(void) {return calls;}
EXPORT("order") uint32_t *order(void) {return called;}
EXPORT("init") void init(int trace) {
    active = trace;
    enter(0);
    ww_xiaozhi_init(&state);
    hit = 0;
    evaluated = 0;
    line = 503;
}
EXPORT("push") void push(void) {
    enter(1);
    hit = 0;
    hit = ww_xiaozhi_push_frame(&state, audio, &evaluated);
}
EXPORT("snapshot") int32_t *snapshot(void) {
    static int32_t a[22];
    a[0] = line;
    a[1] = block;
    a[2] = total;
    a[3] = evaluated;
    a[4] = state.last_score;
    a[5] = state.last_smooth_score;
    a[6] = state.cooldown_rem;
    a[7] = hit;
    a[8] = state.head;
    a[9] = state.filled;
    a[10] = state.hop_mod;
    a[11] = state.hist_idx;
    a[12] = state.hist_filled;
    for (int i = 0; i < 5; ++i) a[13+i] = state.hist_scores[i];
    a[18] = state.threshold;
    a[19] = state.smooth_hops;
    a[20] = state.cooldown_hops;
    a[21] = sizeof(state);
    return a;
}
