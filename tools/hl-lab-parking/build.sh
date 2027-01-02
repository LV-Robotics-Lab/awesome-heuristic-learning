#!/usr/bin/env bash
# Usage: EIG=/path/to/eigen-3.4.0 bash /path/to/hl-lab-parking/build.sh
# Use a fresh empty temporary directory for the checkout and build products.
set -euo pipefail
T=$(cd "$(dirname "$0")" && pwd)
: "${EIG:?set EIG to Eigen 3.4.0 include root}"
test -f "$EIG/Eigen/Core"
export CMAKE_BUILD_PARALLEL_LEVEL=1 EMCC_CORES=1 BINARYEN_CORES=1
git clone --depth 1 --branch 10.0.0 --filter=blob:none --sparse https://github.com/projectchrono/chrono.git source
test "$(git -C source rev-parse HEAD)" = 9faf13dd8f1128dd75ed233a9627027b0422c3f7
git -C source sparse-checkout set --no-cone --stdin <<'LIST'
/CMakeLists.txt
/cmake/
/src/
!/src/tests/
!/src/demos/
!/src/chrono_models/
/src/chrono_models/CMakeLists.txt
/src/chrono_models/vehicle/
/data/vehicle/sedan/
/data/vehicle/driver/
/README.md
/LICENSE
LIST
git -C source apply "$T/lock.patch"
python3 - <<'PY'
from pathlib import Path
path=Path('source/src/chrono_models/CMakeLists.txt')
path.write_text(path.read_text().replace('add_subdirectory(robot)', '# skip'))
PY
cat >>source/src/CMakeLists.txt <<'CMAKE'
set_target_properties(Chrono_core Chrono_vehicle ChronoModels_vehicle PROPERTIES POSITION_INDEPENDENT_CODE OFF)
foreach(mod IN ITEMS Chrono_core Chrono_vehicle ChronoModels_vehicle)
 target_precompile_headers(${mod} PRIVATE "$<$<COMPILE_LANGUAGE:CXX>:<chrono/physics/ChBody.h$<ANGLE-R>>")
endforeach()
CMAKE
echo '
set_source_files_properties(collision/gimpact/ConvexDecomposition/bestfit.cpp PROPERTIES SKIP_PRECOMPILE_HEADERS ON)' >>source/src/chrono/CMakeLists.txt
nice -n12 emcmake cmake -S source -B out -G Ninja -DCMAKE_BUILD_TYPE=Release -DEIGEN3_INCLUDE_DIR="$EIG" -DCH_ENABLE_MODULE_VEHICLE=ON -DCH_ENABLE_OPENMP=OFF -DCH_USE_SIMD=OFF -DBUILD_SHARED_LIBS=OFF -DBUILD_DEMOS=OFF -DBUILD_TESTING=OFF -DCH_BUILD_DEMOS=OFF -DCH_BUILD_TESTS=OFF -DCH_ENABLE_MODULE_IRRLICHT=OFF -DCMAKE_CXX_FLAGS_RELEASE="-O1 -ffp-contract=off -DNDEBUG -fwasm-exceptions -Wno-unknown-warning-option" -DCMAKE_C_FLAGS_RELEASE="-O1 -DNDEBUG" -DCMAKE_EXPORT_COMPILE_COMMANDS=ON
nice -n12 ninja -j1 -C out Chrono_vehicle $(ninja -C out -t targets all |grep 'sedan/.*cpp.o:' | grep -v AIDriver|cut -d: -f1)
S="$PWD/source"
nice -n12 em++ -std=gnu++17 -O1 -fwasm-exceptions -ffp-contract=off -DNDEBUG -DEIGEN_DONT_PARALLELIZE -DCH_STATIC -I"$S/src" -I"$S/src/chrono/collision/bullet" -DBT_THREADSAFE -DBP_USE_FIXEDPOINT_INT_32 -Iout -isystem "$EIG" -c "$T/vehicle.cpp" -o vehicle.o
nice -n12 em++ -O1 -fwasm-exceptions --no-entry -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker,node -sEXPORT_NAME=Chrono -sEXPORTED_RUNTIME_METHODS=HEAPF64 -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=2097152 -sINITIAL_MEMORY=67108864 -sFILESYSTEM=1 --embed-file "$S/data/vehicle/sedan/sedan_chassis_col.obj@/sedan/sedan_chassis_col.obj" vehicle.o out/src/chrono_models/vehicle/CMakeFiles/ChronoModels_vehicle.dir/sedan/*.cpp.o out/lib/libChrono_vehicle.a out/lib/libChrono_core.a -o chrono.mjs
nice -n12 python3 -B "$T/pack.py" source
