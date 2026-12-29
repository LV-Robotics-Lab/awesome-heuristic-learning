// exp(x) in the range needed for velocity-dependent friction. The small
// relative variation between browser Math.exp implementations can otherwise
// change a contact after thousands of steps. No measurement data is used.
#include <math.h>
#include <stdint.h>
typedef struct { double high, low; } Pair;
#include "powers.h"

__attribute__((export_name("decay"))) double decay(double x) {
  if (!(x <= 0)) return NAN;
  if (x <= -44) return 0;  // changes every coefficient by less than half an ulp
  if (x == 0) return 1;

  // k = nearest integer to 128 x / ln(2). Separate the remainder into
  // h + l, using the three parts of ln(2)/128 computed at build time.
  int k = (int)round(x * 0x1.71547652b82fep7);
  double a = fma(-k, ln_high, x);
  double v = -k * ln_mid;
  double h = a + v;
  double l = (a - h) + v + fma(-k, ln_mid, -v) - k * ln_low;
  Pair e = powers[k & 127];

  // Taylor terms from degree 9 through degree 3 on |h| < 0.00271.
  double p = 1.0 / 362880;
  p = fma(p, h, 1.0 / 40320);
  p = fma(p, h, 1.0 / 5040);
  p = fma(p, h, 1.0 / 720);
  p = fma(p, h, 1.0 / 120);
  p = fma(p, h, 1.0 / 24);
  p = fma(p, h, 1.0 / 6);

  // Preserve the rounded-off part of the first two terms until the end.
  double m = h * e.high, rm = fma(h, e.high, -m);
  double r = h * h, rp = fma(h, h, -r);
  double t = 0.5 * r;
  double rt = fma(r * h, p, rp * 0.5) + l * (1 + h);
  double j = fma(t, e.high, e.low * (1 + h + t) + fma(rt, e.high, rm));
  double z = e.high + m;
  return ldexp(z + (((e.high - z) + m) + j), k >> 7);
}
