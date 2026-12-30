/* On macOS ARM64 sample the public single-precision sin/cos API on
 * an entire float interval, independently of Box2D or any control task.
 * Emit only one-ULP differences from the double-precision evaluation.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>

typedef union { float f; uint32_t bits; } Single;
int main(void) {
    /* |x| < 2^-13 rounds to (x,1). The interval extends to 32 radians. */
    for (uint32_t i = (127-13)<<23; i < (127+5)<<23; ++i) {
        Single x = {.bits = i}, s, c, ref_s, ref_c;
        __sincosf(x.f, &s.f, &c.f);
        ref_s.f = (float)sin((double)x.f);
        ref_c.f = (float)cos((double)x.f);
        if (s.bits == ref_s.bits && c.bits == ref_c.bits) continue;
        int ds = (int64_t)s.bits - ref_s.bits;
        int dc = (int64_t)c.bits - ref_c.bits;
        if (ds < -1 || ds > 1 || dc < -1 || dc > 1) return 1;
        printf("%u %d %d\n", i, ds, dc);
    }
}
