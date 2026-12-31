The unmodified model/go2.xml, model/assets, model/README.md and model/LICENSE
come from https://github.com/google-deepmind/mujoco_menagerie/tree/75baad4273c9baa79bbafd158a96098831a96b3a/unitree_go2
(Unitree Robotics, BSD-3-Clause). Collision shells and mass properties are those
of this model. The simulator generates terrain, sensors and pendulums on load.
Challenge https://x.com/Trinkle23897/status/2138391328027443515

The unmodified unitree/go2.xml and unitree/LICENSE are from
https://github.com/unitreerobotics/unitree_mujoco/tree/1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d/unitree_robots/go2
(Unitree Robotics, BSD-3-Clause). For the "unitree" group the loader normalizes
base name, sensor channels and actuator order and uses the same visual assets.
It retains the Unitree low damping and foot contact model. "unitree" uses the
same randomized friction distribution as "course" for paired comparison.
