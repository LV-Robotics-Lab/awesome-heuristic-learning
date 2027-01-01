# Flight simulator source

[Download the corresponding source](source.zip) · [GNU GPL version 3](GPL-3.0.txt) · [Upstream repository](https://github.com/xinjiu612/hl-flying-robotics/tree/778e819caa50bb8fb56bb23ba7173f47ce0d7226/python)

This build of the non-racing HL Flying Robotics simulator is distributed under GPL-3.0, without warranty. Xijie Huang’s original policies and Python simulator wrappers retain their MIT notice. The simulator includes adapted code from EGO-Planner, Eigen headers and the YOPO tree cloud. See the notices in the archive for the individual components, including Emscripten.

The executable uses the original C++ entry points for obstacle avoidance, tracking and exploration. Our 2027-01-01 changes add an I/O bridge and read-only probes for the visualizer. The race factory is omitted from this target. See `tools/flight-nav/bridge.cpp`, `observe.hpp` and `hooks.py` in the archive. Each probe is inserted at build time in a temporary copy. The archive preserves the pinned unmodified files separately under `upstream/`.

## Rebuild

Use Python 3.10+ and Emscripten 4.0.23. After extracting the archive, run this command from its root with the Emscripten SDK environment active.

```sh
python3 -B tools/flight-nav/build.py upstream build --sdk "$EMSDK/upstream/emscripten" --variant trace
```

The files `docs/lab/flight-nav/flight.mjs` and `flight.bin` implement the browser module. Supply `flight.bin` as the factory’s `wasmBinary`. For the optional forest map, write `forest.ply` to `tree.ply` in the module filesystem. Use `--variant both --native` in addition to the SDK option to build the instrumented and control versions on both targets.
