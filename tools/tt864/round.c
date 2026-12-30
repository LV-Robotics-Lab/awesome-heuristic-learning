// Provide a single-rounding multiply and add even on browsers that split
// relaxed SIMD into two operations. The libc fallback is from WASI SDK.
#include <math.h>
__attribute__((export_name("madd")))
double madd(double a, double b, double c) { return fma(a,b,c); }
