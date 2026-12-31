# Attribution and scope

ArtificialZeng releases the original software and accompanying documentation in this repository under the [MIT license](LICENSE). AI tools assisted with programming and evaluation. The project is an independent follow-up to a public challenge. No endorsement by the benchmark authors, Unitree or MuJoCo is implied.

## Challenge and simulation

- Jiayi Weng, [Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/#en-appendix-unitree), [one-look pen-spinning challenge](https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree). The pose loop, observation specification, drop protocol, supplied physics model and evaluator come from that work. PenRehearsal adds a planner around the existing pose loop.
- [Unitree Dex5-S pen spinning](https://github.com/unitreerobotics/unitree_dex5s_pen_spin/tree/c94e1e8496f743f469d14475475166b14923747c). The simulation images and video were rendered locally from recorded states with this hand model as packaged by the challenge. The upstream notices are reproduced in [pen-spin.txt](notices/pen-spin.txt) and [robot.txt](notices/robot.txt).
- [MuJoCo](https://github.com/google-deepmind/mujoco) supplies the physics engine. Dependencies retain their respective licenses.

The MIT grant covers our original contributions only. Upstream programs, models and any third-party rights in the visualizations remain subject to the corresponding terms. The three upstream files are downloaded separately by `fetch.py`. The alternative encoding produced by `compact.py` is generated locally. Neither the downloaded files nor the re-encoded upstream controller is distributed here.
