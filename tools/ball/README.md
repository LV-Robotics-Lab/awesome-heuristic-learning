# Revo3 sphere rotation

[Lixin Xu’s controller](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py) uses the simulation clock to coordinate 21 actuators. The browser runs a [JavaScript translation](../../docs/lab/ball/index.js) in MuJoCo WebAssembly. The compact Python view contains 18 bytes for the import, one newline and 84 bytes for the assignment. The expanded view exposes the computation and the simulator step. The scene, loop and runtime are outside the 103 bytes.

Each character in the 21-byte literal supplies one joint’s three coefficients. Raising each byte to powers 15, 16 and 17 overflows signed 64-bit integers in NumPy. The browser reproduces that wraparound with `BigInt.asIntN`, converts the coefficients to double precision and multiplies by the constant, sine and cosine terms. The ball’s motion is measured only for display. It does not influence the commands.

## Measurement

The simulation starts from MuJoCo reset. One decision advances 2 ms. We extend the original script’s 5,000 steps to 10,000 to match the [20-second experiment](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/README.md). To measure signed turns, rotate the sphere’s local angular velocity into the world frame and integrate its vertical component divided by 2π. This counts spin about the world Z axis. A tilted or wobbling sphere can travel a greater total angular distance.

With MuJoCo WASM 3.15.0, the default run produced **5.73563 turns**. The ball center stayed between 44.02 and 61.96 mm above the world origin after stepping. The author reports 5.74 turns. This check covers the default initial condition only.

## Check the result

Run from the repository root with Node.js 22.12 or newer. The second command also requires Python and NumPy.

```sh
node tools/ball/check.mjs
python3 tools/ball/check_numpy.py
```

The first command runs the shipped scene and controller, checks the seven execution steps in order, measures the ball motion and verifies reset. The second runs that check and compares all 210,000 commands against the NumPy expression at exactly the same times. The maximum absolute discrepancy with NumPy 2.5.5 was 4.44 × 10⁻¹⁶.

## Rebuild the scene

```sh
git clone https://github.com/DavidLXu/revo3-heuristic-learning.git
git -C revo3-heuristic-learning checkout 02a6f6889383f280f6ab8ff1b3fbbaef496f2983
python3 tools/ball/pack_scene.py revo3-heuristic-learning
```

The packer checks the source digest and collects the original MJCF, 147 meshes and one texture into a single gzip file. Its first line is a JSON manifest with the compact policy and ordered file sizes. The remaining bytes are the unmodified files read into a temporary MuJoCo virtual filesystem. The [MIT license](../../docs/lab/ball/LICENSE.txt) credits Lixin Xu and BrainCoTech, the source of the Revo3 meshes and identified dynamics.
