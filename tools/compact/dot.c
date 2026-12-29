// A portable multiply-add for the row-vector products in the tank notebook.
// Compile with WASI SDK, without relaxed SIMD.
#include <math.h>
__attribute__((export_name("madd"))) double madd(double x, double y, double z) {
  return fma(x, y, z);
}
