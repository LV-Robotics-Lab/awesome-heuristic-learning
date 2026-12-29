// Match the scalar sin and cos and the order of the two contractions in
// the three-term NumPy dot product on the reference arm64 machine.
#define MJ_WIDE_HINGES
#include "../mj36/trig.c"

__attribute__((export_name("sine"))) double sine(double t) { return oscillator(t, 0); }
__attribute__((export_name("cosine"))) double cosine(double t) { return oscillator(t, 1); }
__attribute__((export_name("dot"))) double dot(double a, double b, double c,
                                              double s, double k) {
  return fma(c, k, fma(b, s, 3*a));
}
