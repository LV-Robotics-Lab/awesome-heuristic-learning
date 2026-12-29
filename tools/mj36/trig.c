// Small-angle approximations for hinges in these MJCFs, fitted on synthetic
// angles against paired sin/cos on arm64. Preserve the order of rounding.
// Larger inputs fall back to WASI libc. Compile without contraction.
#include <math.h>
extern double __real_sin(double),__real_cos(double);

double __wrap_sin(double x) {
  if (fabs(x) > 0.78) return __real_sin(x);
  double z = x * x;
  double p = 0x1.5d8fd1fd2df7dp-33;
  p = fma(z, p, -0x1.ae5e5a92922b8p-26);
  p = fma(z, p, 0x1.71de3567d48a3p-19);
  p = fma(z, p, -0x1.a01a019bfdf03p-13);
  p = fma(z, p, 0x1.111111110f7d0p-7);
  p = fma(z, p, -0x1.5555555555548p-3);
  return x + (z * p) * x;
}

double __wrap_cos(double x) {
  if (fabs(x) > 0.78) return __real_cos(x);
  double z = x * x;
  double p = -0x1.8fa49a1a40d88p-37;
  p = fma(z, p, 0x1.1ee9d7b4fe5dap-29);
  p = fma(z, p, -0x1.27e4f7eac4d5ep-22);
  p = fma(z, p, 0x1.a01a019c844f6p-16);
  p = fma(z, p, -0x1.6c16c16c14f91p-10);
  p = fma(z, p, 0x1.555555555554bp-5);
  p = fma(z, p, -0x1.0000000000000p-1);
  return fma(z, p, 1.0);
}
