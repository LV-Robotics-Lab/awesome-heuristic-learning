// Match the ordering of equal-position geometry on libc++ using its public
// median-selection algorithm. Coordinates are gathered by the sensor kernel.
#include <algorithm>
extern "C" void partition_indices(int* first, int length, const float* axes) {
  std::nth_element(first,first+length/2,first+length,
                   [axes](int i,int j){return axes[i]<axes[j];});
}
