# Reproducing the browser examples

Run `node tools/compact/verify.mjs` with Node.js 22.18 or later. It uses the viewer's JavaScript functions and downloads four public files. To work from a local copy, pass a directory containing the following files as the first argument.

- [data.js](https://raw.githubusercontent.com/paperpaper886/mnist-byte-golf-bench/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js)
- [small_ctsubnet.ipynb](https://raw.githubusercontent.com/xchraf/small_ctsubnet/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)
- [t10k-images-idx3-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz)
- [t10k-labels-idx1-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz)

The browser reads the first two files as text when the respective example opens. The **Original** tab shows the selected submission or notebook cell. **Live trace** expands the calculation into individual steps. Each highlighted line corresponds to an operation in a local JavaScript implementation. Neither the notebook nor any third-party program runs as downloaded code.

## MNIST

The full test set contains 10,000 images. The browser gallery lets you draw a new digit or select any of 15 test samples. These include five cases where the NumPy programs disagree, so a score on this selection would be misleading. The chart displays signed class scores. Their scales differ by program.

| Program | Rule | Correct on the full test set |
| --- | --- | ---: |
| [Miles Cranmer, 154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Minimum score | 9,511 |
| [aiusecaneverything, 147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | Minimum score | 9,526 |
| [aiusecaneverything, 130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | Maximum score | 9,666 |

In the [annotated trace](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=7#mnist), `key` is a byte string embedded in the classifier. The only per-example input is the 28 × 28 grayscale image. The 154 and 147 byte programs store 57 and 54 bytes respectively, including spaces. Each byte corresponds to one feature. Raising those bytes to powers 11 through 20 gives a row of weights per class. The smallest dot product wins. The 130 byte program instead uses 64 Jelly bytes and chooses the highest score. Its trace displays the byte string in hexadecimal so it can be copied without changing the encoding.

The [NumPy calculations](../../docs/lab/mnist/engine.js) use first and second finite differences. A separable inverse discrete Fourier transform evaluates only the coordinates needed for the 57 or 54 features. Integer powers wrap to signed 64-bit values before scoring. See the [independent Python check](../MNIST.md).

The [Jelly calculation](../../docs/lab/mnist/sine.js) uses row shifts, products of two-pixel differences and sine projections. Sixty-four code-page values determine the weights. The trace shows Python-style equivalents of those operations. Size here uses Jelly’s single-byte code page. The full-test result is for the JavaScript implementation. It matches the aggregate [reported Jelly score](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json). The [benchmark’s reference implementation](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/engine.js) documents the handling of unequal-length arrays and the projection order.

## Cascaded tanks

The diagram follows the [benchmark apparatus](https://www.nonlinearbenchmark.org/benchmarks/cascaded-tanks). The pump draws water from a reservoir, the upper tank drains into the lower one, and the lower one drains into the reservoir. The animation uses the pump input to vary the impeller speed. The lower tank shows measured sensor voltage in white and the model output in orange. Only the lower tank has a recorded voltage channel. The display gives no estimate of upper tank depth or physical flow rate.

The [model by xchraf](https://github.com/xchraf/small_ctsubnet/blob/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb) uses 40 float16 coefficients, or 80 bytes before base64 encoding. This counts model parameters only. [The viewer](../../docs/lab/tanks/engine.js) initializes its state with input and output samples 34 and 49. It predicts the sensor voltage before each state update. The model combines linear dynamics and three rectified features, then takes a fourth-order Runge–Kutta step per sample. Each step represents four physical seconds. The error over samples 50 through 1,023 is **0.218923 V RMSE**. The measurements after initialization are used only for comparison and scoring. Seeking integrates again from the same initial state.

[Inspect the decoded matrix](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=2#tanks) or [check the predicted voltage](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=9#tanks) at 3,036 s. The two internal state values are about 0.865267 and 1.669491. Multiplying by the two coefficients in `P[5]` and adding `P[6, 0]` gives 9.1797 V. The 3.3380 V pump input drives the next state update. The lower sensor recorded 9.2203 V at this sample.

The [test channels](../../docs/lab/tanks/measurements.js) are from Maarten Schoukens, Per Mattson, Torbjörn Wigren and Jean-Philippe Noël (2020), [Cascaded Tanks Benchmark Combining Soft and Hard Nonlinearities](https://doi.org/10.4121/12960104.v1), 4TU.ResearchData. Both the original data and this conversion are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). To regenerate the JavaScript arrays from the full-precision MATLAB validation channels, run `python3 tools/compact/tanks.py CascadedTanksFiles.zip` with the [original archive](https://data.4tu.nl/file/d4810b78-6cdd-48fe-8950-9bd601e5f47f/3b697e42-01a4-4979-a370-813a456c36f5).

## Deep Symbolic Policy

[Table 1 of Landajuela et al.](https://proceedings.mlr.press/v139/landajuela21a/landajuela21a.pdf#page=6) gives two continuous CartPole controllers. Both use pole angle and angular velocity. DSP uses gains 10 and 1, and DSPo uses 10.03 and 0.45 after constant optimization. [The viewer](../../docs/lab/dsp/index.js) uses the authors’ [continuous environment](https://github.com/dso-org/deep-symbolic-optimization/blob/8348d5b08d1eef6170fdbfd222a492ded990ea12/dso/dso/task/control/envs/continuous_cartpole.py) and [action bounds](https://github.com/dso-org/deep-symbolic-optimization/blob/8348d5b08d1eef6170fdbfd222a492ded990ea12/dso/dso/task/control/control.py) as references. The clipped command applies up to 30 N. Each explicit Euler step spans 20 ms. Crossing ±12° or ±2.4 m ends the episode.

The initial position, velocity, angle and angular velocity are fixed at `[0, 0.018, 0.049, 0.027]` in SI units. With no disturbance, both controllers complete 1,000 steps. Final cart positions are 1.764 m for DSP and 1.224 m for DSPo. The gray reference cart receives no force and freezes at the first failure, step 27. These results cover one initial state. The paper reports averages across episodes. The tilt buttons add ±0.6 rad/s to the controlled pole’s angular velocity to test recovery interactively.
