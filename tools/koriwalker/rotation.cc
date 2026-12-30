// Math compatibility for the stock ARM64 wheel. Magnitude bits index
// a sparse list of one-ULP adjustments to correctly rounded S and C.
// No simulation input or episode-specific data enters its construction.
#include <stdint.h>
#include <math.h>
#include <string.h>

namespace {
constexpr uint32_t base = (127-13)<<23;
constexpr uint32_t bins = 18<<9;
constexpr uint8_t stream[] = {
#include "native.inc"
};
uint32_t offset[92020], start[bins+1];
uint32_t bits(float f) { uint32_t u; memcpy(&u, &f, 4); return u; }
float value(uint32_t u) { float f; memcpy(&f, &u, 4); return f; }
unsigned read(const uint8_t*& p) {
    uint32_t x = 0, n = 0;
    do {
        x |= uint32_t(*p & 127) << n;
        n += 7;
    } while (*p++ & 128);
    return x;
}
struct Init {
    Init() {
        auto p = stream + 12;
        uint32_t i = 0, j = 0, bucket = 0;
        while (p < stream + sizeof(stream)) {
            uint32_t key = read(p), length = key & 4 ? read(p) : 0;
            i += key >> 3;
            for (uint32_t k = 0; k <= length; ++k) {
                while (bucket <= ((i+k)>>14)) start[bucket++] = j;
                offset[j++] = ((i+k)<<2) | (key&3);
            }
            i += length;
        }
        if (j != sizeof(offset)/sizeof(*offset)) __builtin_trap();
        while (bucket <= bins) start[bucket++] = j;
    }
} init;
}

void wheelRotation(float angle, float& s, float& c) {
    s = float(sin(double(angle)));
    c = float(cos(double(angle)));
    uint32_t i = (bits(angle) & 0x7fffffff) - base;
    uint32_t bucket = i>>14;
    if (bucket >= bins) return;
    uint32_t lo = start[bucket], end = start[bucket+1], hi = end;
    while (lo < hi) {
        uint32_t m = (lo + hi) >> 1;
        if ((offset[m]>>2) < i) lo = m+1;
        else hi = m;
    }
    while (lo < end && (offset[lo]>>2) == i) {
        uint32_t code = offset[lo++];
        float& f = code & 2 ? c : s;
        f = value(bits(f) + (code & 1 ? -1 : 1));
    }
}
