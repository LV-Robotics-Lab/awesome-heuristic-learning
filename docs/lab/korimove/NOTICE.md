# Credits and source files

[Heuristic Learning Experiments](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72) © 2026 Heuristic Learning Experiments contributors, [MIT](LICENSE-Policy.txt). The copies of [policy.py](policy.py.txt), [restart.py](restart.py.txt) and [gait.json](gait.json) preserve the source bytes. The start lists come from the two Swimmer panels and the Quadruped Run seed list. The site bridge adds execution stops in memory and exposes the existing motor override. The Swimmer ablations follow the published coefficient removals.

[Gymnasium 1.4.0](https://github.com/Farama-Foundation/Gymnasium) © 2016 OpenAI and © 2022 Farama Foundation, [MIT](LICENSE-Farama.txt). The Swimmer model and the observation, integration and reward conventions come from Swimmer-v5.

[DeepMind Control Suite 1.0.54](https://github.com/google-deepmind/dm_control) © 2017 and 2019 The dm_control Authors, [Apache 2.0](LICENSE-ControlSuite.txt), [authors](AUTHORS-ControlSuite.txt). The Quadruped Run model, reset height search, split integration, observations and linear reward follow the Control Suite. The browser adaptation of the task loop is in [world.js](world.js).

Both binary models were compiled with MuJoCo 4.2.0. Their visual texture pixels have been zeroed. The renderer reconstructs the source primitives and adds its own colors, sleeve markings, lighting, trail and grid. Model dimensions, physical coefficients, actuators and contacts remain unchanged. The host site provides MuJoCo, NumPy, Pyodide and Three.js. See [the reproduction guide](../../../tools/korimove/README.md) for setup and scope.
