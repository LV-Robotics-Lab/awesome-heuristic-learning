// Used only when the host supports fused relaxed SIMD operations. On other
// hosts the portable module uses WASI's software fma instead.
#include <wasm_simd128.h>
__attribute__((export_name("probe"))) double __wrap_fma(double x, double y, double z) {
  return wasm_f64x2_extract_lane(wasm_f64x2_relaxed_madd(
      wasm_f64x2_splat(x), wasm_f64x2_splat(y), wasm_f64x2_splat(z)), 0);
}
