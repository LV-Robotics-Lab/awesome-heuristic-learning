/* Optional Node-only arithmetic check on macOS. The upstream arm64 plant
 * computes each sin/cos pair together, with __sincos_stret. Use Apple's
 * inline __sincos declaration so the compiler supplies the matching ABI.
 * These two functions never enter the Wasm or gallery build. */
#include <math.h>
double paired_sin(double x) {
    double s, c;
    __sincos(x, &s, &c);
    return s;
}
double paired_cos(double x) {
    double s, c;
    __sincos(x, &s, &c);
    return c;
}
