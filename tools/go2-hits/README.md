# Go2 Three Hits

[Chorispora’s C++ policy and simulator](https://github.com/Chorispora/go2-three-hits/tree/d42639ec3598a6a9fe2bf3f7b8f17d4dc64c63f9) ran on macOS arm64 with MuJoCo 4.2.0 and NumPy 2.6.0. The simulator compiles the 4,195-byte source using the host C++17 compiler. It has no access to the reported scores. The comparator reads them after simulation.

Run from this directory with Python 3.12 and the pinned project checkout as `$SRC`.

```sh
python native.py "$SRC" trials.csv
python report.py "$SRC" trials.csv > result.json
```

The 500 seeds are paired across four conditions. [All 2,000 records](native.json) matched the published CSV on every field, including impact times, release times, impulses and the final offsets. The digests cover lists of string-valued records sorted by condition and seed. Floating-point and contact details can vary on different machines.

| Condition | Passes | Decisive failure |
| --- | ---: | --- |
| Course | 500/500 | — |
| Unitree | 500/500 | — |
| Stock | 499/500 | Seed 90031399 reached 55.06° of tilt at 4.084 s. |
| Stress | 499/500 | Seed 90031174 crossed 6.4 m at 8.808 s, 32.90 cm off center. The finish permits 30 cm. |

These tests measure locomotion in MuJoCo. The author has published no hardware test in this release.
