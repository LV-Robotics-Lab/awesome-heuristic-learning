// Portability shims for finite, normal inputs in the eleven tasks.
// Built separately from the app. See glibc-2.39-math.zip and COPYING.LIB.
// The inputs do not require underflow signalling, errno, symbol aliases,
// or reduction of angles beyond the ordinary finite range.
#include <float.h>
#include <math.h>
#include <stdint.h>
#include <errno.h>
#define HIGH_HALF 1
#define LOW_HALF 0
#define LITTLE_ENDI 1
#define attribute_hidden
#define libm_alias_finite(a,b)
#define strong_alias(a,b)
#define libm_alias_double(a,b)
#define __set_errno(e) ((void)0)
#define SET_RESTORE_ROUND_53BIT(a)
#define SET_RESTORE_ROUND(a)
#define math_check_force_underflow(x) ((void)0)
#define math_check_force_underflow_nonneg(x) ((void)0)
#define math_force_eval(x) ((void)0)
#define math_narrow_eval(x) (x)
#define __glibc_unlikely(x) (x)
#define issignaling_inline(x) (0)
#define USE_FMAX_BUILTIN (1)
#define USE_FMIN_BUILTIN (1)
#ifndef __always_inline
#define __always_inline inline __attribute__((always_inline))
#endif
#define __sin gsin
#define __cos gcos
#define __ieee754_atan2 gatan2
#define __ieee754_asin gasin
#define __ieee754_acos gacos
#define __hypot ghypot
static int __branred(double x,double *a,double *aa){__builtin_trap();}


#define WANT_ROUNDING 1
#define __log glog
#define __math_divzero(i) (-INFINITY)
#define __math_invalid(x) NAN
static inline uint64_t asuint64(double x){union {double f;uint64_t u;} p={x};return p.u;}
static inline double asdouble(uint64_t x){union {uint64_t u;double f;} p={x};return p.f;}
