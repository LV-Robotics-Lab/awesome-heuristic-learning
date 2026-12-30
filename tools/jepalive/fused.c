// Only enable on hosts whose SIMD instructions actually fuse this operation.
#include <wasm_simd128.h>
__attribute__((export_name("probe")))
double __wrap_fma(double a, double b, double c) {
  v128_t sum = wasm_f64x2_relaxed_madd(wasm_f64x2_splat(a), wasm_f64x2_splat(b),
                                      wasm_f64x2_splat(c));
  return wasm_f64x2_extract_lane(sum, 0);
}
