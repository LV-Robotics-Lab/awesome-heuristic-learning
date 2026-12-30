// Match the scalar trigonometry and rounding used by the arm64 NumPy run.
#define MJ_WIDE_HINGES
#include "../mj36/trig.c"

#define EXPORT(name) __attribute__((export_name(#name)))
EXPORT(phase_sin) double phase_sin(double x) { return oscillator(x, 0); }
EXPORT(phase_cos) double phase_cos(double x) { return oscillator(x, 1); }
EXPORT(mul_add) double mul_add(double a, double b, double c) {
  return fma(a, b, c);
}
