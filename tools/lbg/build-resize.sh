#!/bin/sh
set -eu
# Run in a scratch directory containing the extracted OpenCV sdist.
D="$PWD"
py=$(python3 -c "import sys; print(sys.executable)")
src=opencv-python-headless-4.12.0.88/opencv
inc=$("$py" -c 'import sysconfig as s;print(s.get_path("include"))')
lib=$("$py" -c 'import sysconfig as s;print(s.get_config_var("LIBDIR")+"/"+s.get_config_var("LDLIBRARY"))')
np=$("$py" -c 'import numpy as np;print(np.get_include())')
export OPENCV_DOWNLOAD_PATH="$D/downloads"
cmake -S "$src" -B nofma -G Ninja -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS="-ffp-contract=off" -DCMAKE_C_FLAGS="-ffp-contract=off" \
  -DCMAKE_INSTALL_PREFIX="$D/dist" -DBUILD_LIST=core,imgproc,python3 -DBUILD_SHARED_LIBS=OFF \
  -DOPENCV_PYTHON3_INSTALL_PATH="$D/modules-mac" -DPYTHON3_EXECUTABLE="$py" \
  -DPYTHON3_LIBRARY="$lib" -DPYTHON3_INCLUDE_DIR="$inc" -DPYTHON3_NUMPY_INCLUDE_DIRS="$np" \
  -DBUILD_opencv_python3=ON -DBUILD_opencv_python2=OFF -DBUILD_opencv_apps=OFF \
  -DBUILD_TESTS=OFF -DBUILD_PERF_TESTS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_JAVA=OFF \
  -DWITH_ADE=OFF -DWITH_IPP=OFF -DWITH_OPENCL=OFF -DWITH_OPENGL=OFF -DWITH_AVFOUNDATION=OFF \
  -DWITH_TBB=OFF -DWITH_ITT=OFF -DWITH_LAPACK=OFF -DWITH_EIGEN=OFF -DWITH_PROTOBUF=OFF \
  -DWITH_JPEG=OFF -DWITH_PNG=OFF -DWITH_TIFF=OFF -DWITH_WEBP=OFF -DWITH_OPENEXR=OFF \
  -DWITH_FFMPEG=OFF -DWITH_GSTREAMER=OFF -DWITH_OPENJPEG=OFF -DWITH_JASPER=OFF \
  -DBUILD_DOCS=OFF -DENABLE_FAST_MATH=OFF -DBUILD_opencv_gapi=OFF -DOPENCV_GENERATE_PKGCONFIG=OFF
cmake --build nofma --target opencv_python3 -j 1
