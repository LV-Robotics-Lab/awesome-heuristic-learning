/*
 * Test only, for Node on the host used for the native comparison.
 * Use the exact electrical/drive.c, its own internal state and the same
 * external loads. The optional build selectively evaluates the elementary
 * functions in the platform math library to isolate rounding differences.
 */
#include <stdint.h>
#include <math.h>
#define API(key) __attribute__((export_name(#key)))
static unsigned enabled;
static uint32_t stats[14];
#ifndef DIRECT
#define DECL(n, key, args, call)                                          \
  __attribute__((import_module("native"), import_name(#key)))             \
  double local_##key args;                                                \
  static double eval_##key args {                                         \
    const double portable = key call;                                     \
    if (!(enabled & (1u << n))) return portable;                          \
    const double host = local_##key call;                                 \
    ++stats[n];                                                           \
    stats[7 + n] += host != portable;                                      \
    return host;                                                          \
  }
DECL(0, sin, (double x), (x))
DECL(1, cos, (double x), (x))
DECL(2, exp, (double x), (x))
DECL(3, log, (double x), (x))
DECL(4, tanh, (double x), (x))
DECL(5, fmod, (double x, double y), (x,y))
DECL(6, hypot, (double x, double y), (x,y))
#define sin eval_sin
#define cos eval_cos
#define exp eval_exp
#define log eval_log
#define tanh eval_tanh
#define fmod eval_fmod
#define hypot eval_hypot
#endif
#include "drive.c"

static HwDriveState drive;
static double spec[2+22+22];
static double input[66];
static double torque[22], current[22], temperature[22], aux[4];
API(spec) double *spec_ptr(void) { return spec; }
API(input) double *input_ptr(void) { return input; }
API(out) double *out_ptr(void) { return torque; }
API(stats) uint32_t *stats_ptr(void) { return stats; }

API(reset) void reset(unsigned mask) {
    enabled = mask;
    memset(stats, 0, sizeof stats);
    float home[22];
    for(int i=0;i<22;i++) home[i]=(float)spec[2+i];
    hw_drive_init(&drive, spec[0], spec[1]);
    hw_drive_home(&drive, home);
    hw_drive_anchor(&drive, input, spec+24);
}

API(tick) void tick(void) {
    hw_drive_anchor(&drive, input, spec+24);
    hw_drive_step(&drive, input+44, input+22, torque, current, temperature, aux);
}
