# Code as WBC · Unitree G1

The browser port uses the [Code as WBC controller and numerical hardware recording](https://github.com/mornight-lab/code-as-wbc/tree/42b3141eac8be0b60760e02482e30dc8bb58161f) by Mornight Lab and the Code as WBC contributors. The authors distribute these under the [MIT license](licenses/Code-as-WBC.txt). Their [source notes](https://github.com/mornight-lab/code-as-wbc/blob/42b3141eac8be0b60760e02482e30dc8bb58161f/NOTICE.md) document the model, hardware data and dependencies.

The browser build generates the fixed reduced G1 model from the original URDF with Pinocchio. It replaces runtime URDF loading with the generated C++ initialization. The port adds trace instrumentation and a WebAssembly interface to the control code. The resulting module processes recorded observations and requests. The original recording describes a physical run. Recomputing commands does not establish whether a robot would follow them on a new trial.

## Third-party components

- [Unitree Robotics G1 description](https://github.com/unitreerobotics/unitree_ros/tree/d6f13aad60320ce1d60a07b82a76b5a553f2a0a9/robots/g1_description) and model derivatives. [BSD license](licenses/Unitree.txt).
- The original phase math uses a polynomial adapted from [NumPy 1.26.4](https://github.com/numpy/numpy/blob/v1.26.4/numpy/core/src/umath/loops_trigonometric.dispatch.c.src). [BSD notice](licenses/NumPy.txt).
- [Pinocchio 2.7.0](https://github.com/stack-of-tasks/pinocchio/tree/v2.7.0) and [Boost 1.83.0](https://github.com/boostorg/boost/tree/boost-1.83.0). [Pinocchio license](licenses/Pinocchio.txt) and [Boost license](licenses/Boost.txt).
- Unmodified [Eigen 3.4.1 headers](https://gitlab.com/libeigen/eigen/-/tree/3.4.1) from [cmeel-eigen 3.4.1](https://pypi.org/project/cmeel-eigen/3.4.1/). Source is available at those links. [MPL 2.0](licenses/Eigen-MPL-2.0.txt) and [BSD notice](licenses/Eigen-BSD.txt).
- [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) with [wasi-libc and compiler runtime notices](licenses/WASI-SDK.txt). LLVM 23.1.6 runtime notices cover [libc++](licenses/libcxx.txt), [libc++abi](licenses/libcxxabi.txt) and [libunwind](licenses/libunwind.txt).
- The native reference environment also uses [hpp-fcl](licenses/hpp-fcl-BSD.txt) and [pybind11](licenses/pybind11.txt). These are installed separately.

## Rebuild the controller

Start in the gallery repository root. The reference toolchain runs on Apple Silicon with Python 3.10, uv, Node.js 26 and the arm64 macOS release of WASI SDK 35.0. Set `WASI_SDK_PATH` to the extracted directory containing `bin/clang++` and `VERSION`. The build uses a fresh destination and prints the module hash after checking its exports.

```bash
work=$(mktemp -d)
git clone https://github.com/mornight-lab/code-as-wbc.git "$work/source"
git -C "$work/source" checkout --detach 42b3141eac8be0b60760e02482e30dc8bb58161f
uv venv --python 3.10 "$work/env"
export PYTHON="$work/env/bin/python"
grep -E '^(cmeel([-_][[:alnum:]_-]+)?|eigenpy|hpp-fcl|numpy|pin|pybind11|scipy|tomli|zipp)==' \
  "$work/source/requirements.txt" > "$work/geometry.txt"
uv pip install --python "$PYTHON" -r "$work/geometry.txt"
export WASI_SDK_PATH=/path/to/wasi-sdk-35.0-arm64-macos
bash tools/g1-wbc/build.sh "$work/source" "$work/build"
```

The output is `$work/build/wasm/wbc.wasm`. Keep it outside the source checkout. The build checks source fingerprints and the model generator verifies the URDF digest and reduced dimensions. The compiler emits standard WebAssembly exceptions, with floating-point contraction disabled.
