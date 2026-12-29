// Small-angle approximations for hinges in these MJCFs, fitted on synthetic
// angles against paired sin/cos on arm64. Preserve the order of rounding.
// Larger inputs fall back to WASI libc. Compile without contraction.
#include <math.h>
extern double __real_sin(double),__real_cos(double);

static double sin_series(double z) {
  double p = 0x1.5d8fd1fd2df7dp-33;
  p = fma(z, p, -0x1.ae5e5a92922b8p-26);
  p = fma(z, p, 0x1.71de3567d48a3p-19);
  p = fma(z, p, -0x1.a01a019bfdf03p-13);
  p = fma(z, p, 0x1.111111110f7d0p-7);
  p = fma(z, p, -0x1.5555555555548p-3);
  return p;
}

static double cos_series(double z) {
  double p = -0x1.8fa49a1a40d88p-37;
  p = fma(z, p, 0x1.1ee9d7b4fe5dap-29);
  p = fma(z, p, -0x1.27e4f7eac4d5ep-22);
  p = fma(z, p, 0x1.a01a019c844f6p-16);
  p = fma(z, p, -0x1.6c16c16c14f91p-10);
  p = fma(z, p, 0x1.555555555554bp-5);
  p = fma(z, p, -0x1.0000000000000p-1);
  return p;
}

static double oscillator(double x, int cosine);

double __wrap_sin(double x) {
#ifdef MJ_WIDE_HINGES
  if (fabs(x) > 0.7853981633974483) return oscillator(x, 0);
#else
  if (fabs(x) > 0.78) return __real_sin(x);
#endif
  double z = x * x;
  return x + (z * sin_series(z)) * x;
}

double __wrap_cos(double x) {
#ifdef MJ_WIDE_HINGES
  if (fabs(x) > 0.7853981633974483) return oscillator(x, 1);
#else
  if (fabs(x) > 0.78) return __real_cos(x);
#endif
  double z = x * x;
  return fma(z, cos_series(z), 1.0);
}

// A scalar sine used to drive the Ant oscillator rounds differently from
// the paired rotation functions in the physics loop. Reduce the angle into
// one quadrant, preserving the low part of the argument for the last sum.
static double oscillator(double x, int cosine) {
  if (fabs(x) > 2048) return cosine ? __real_cos(x) : __real_sin(x);
  const double half_pi = 0x1.921fb54442d18p+0;
  const double half_pi_lo = 0x1.1a62633145c07p-54;
  int n = (int)round(x / half_pi);
  double r = fma(-n, half_pi, x), tail = -n * half_pi_lo;
  double h = r + tail, l = (r - h) + tail;
  int quadrant = (n + cosine) & 3;
  double v;
  if (quadrant & 1) {
    double z = fma(h, h, 2 * h * l);
    v = fma(z, cos_series(z), 1);
  } else {
    double z = h * h, p = z * sin_series(z);
    v = n ? h + fma(h, p, l) : fma(h, p, h);
  }
  return quadrant & 2 ? -v : v;
}

#ifndef MJ_WIDE_HINGES
#define EXPORT(name) __attribute__((export_name(#name)))
EXPORT(phase_sin) double phase_sin(double x) { return oscillator(x, 0); }
EXPORT(phase_cos) double phase_cos(double x) { return oscillator(x, 1); }

EXPORT(pitch_angle) double pitch_angle(double x) {
  if (fabs(x) > 0.225) return asin(x);
  double z = x * x;
  double p = -0.02078995660762451;
  p = fma(z, p, 0.021897463203348285);
  p = fma(z, p, 0.0062662034999628495);
  p = fma(z, p, 0.012172674726872624);
  p = fma(z, p, 0.013887524933842455);
  p = fma(z, p, 0.017359378505277162);
  p = fma(z, p, 0.022371782620725787);
  p = fma(z, p, 0.030381958012684968);
  p = fma(z, p, 0.044642856858256974);
  p = fma(z, p, 0.07500000000296966);
  p = fma(z, p, 0.1666666666666559);
  return fma(z * p, x, x);
}

// Retain the low word through successive arctangent reductions.
// Both the angle and the division residual can affect a joint command.
typedef struct { double hi, lo; } pair;

static pair renorm(double a, double b) {
  double sum = a+b;
  return (pair){sum, b-(sum-a)};
}

static pair add(pair a, pair b) {
  double s = a.hi+b.hi, v = s-a.hi;
  return renorm(s, ((a.hi-(s-v))+(b.hi-v))+(a.lo+b.lo));
}

static pair mul(pair a, pair b) {
  double p = a.hi*b.hi;
  return renorm(p, fma(a.hi,b.hi,-p)+(a.hi*b.lo+a.lo*b.hi));
}

static pair div_scalar(pair a, double b) {
  double p = a.hi/b;
  return renorm(p, (fma(-p,b,a.hi)+a.lo)/b);
}

EXPORT(tilt_angle) double tilt_angle(double y, double x) {
  if (!(x > 0) || !isfinite(x) || !isfinite(y)) return atan2(y,x);
  // atan2(y,x) = atan(c) + atan2(y-c*x, x+c*y). Select dyadic c so
  // the products are exact. Carry the low word of the denominator.
  const int inverse = fabs(y) > x;
  double u = inverse ? x : fabs(y);
  pair d = {inverse ? fabs(y) : x, 0}, offset = {0,0};
  static const pair angles[] = {
    {0x1.fd5ba9aac2f6ep-4, -0x1.cd37686760c17p-59},
    {0x1.f5b75f92c80ddp-3,  0x1.8ab6e3cf7afbdp-57},
    {0x1.dac670561bb4fp-2,  0x1.a2b7f222f65e2p-56}
  };
  for (int i=2; i>=0; --i) {
    const double c = (1 << i) * 0.125;
    if (u/d.hi >= c) {
      double next = u - c*d.hi;
      d = add(d, (pair){c*u,0});
      u = next;
      offset = add(offset, angles[i]);
    }
  }
  double q = u/d.hi;
  pair rem = add((pair){u,0},mul(d,(pair){-q,0}));
  pair r = add((pair){q,0},div_scalar(rem,d.hi));
  // A degree-six minimax approximation of atan(sqrt(z))/sqrt(z) - 1
  // over [0, 1/64]. Generate coefficients with angle-fit.py. Keep the
  // low word in Horner evaluation. atan'(q) = 1/(1+q*q) converts the
  // residual of the division to an angular correction.
  const pair z = {r.hi*r.hi,0};
  static const double coeff[] = {
    -1.7516722679922977e-18, -0.3333333333333223, 0.19999999998870424,
    -0.14285713850874396, 0.11111031328927991, -0.09083380671338483,
    0.07338328868674018
  };
  pair p = {coeff[6],0};
  for (int j=5; j>=0; --j) p = add(mul(z,p),(pair){coeff[j],0});
  pair tail = mul(p,(pair){r.hi,0});
  pair a = add(offset,add(tail,(pair){r.hi,r.lo/(1+z.hi)}));
  if (inverse) {
    const pair half_pi = {0x1.921fb54442d18p+0,0x1.1a62633145c07p-54};
    a = add(half_pi,(pair){-a.hi,-a.lo});
  }
  return copysign(a.hi,y);
}
#endif
