# MuJoCo Ant and EnvPool double pendulum

The early Ant gait runs MuJoCo 3.6.0. The double pendulum uses MuJoCo 3.11.0. Both use the original scenes in WebAssembly. Each decision drives five 10 ms integration steps. The Ant check runs a full 1,000-step episode. This short double-pendulum check covers 300 actions. The reported measurements describe these individual runs. Published benchmark scores aggregate different episodes and initial conditions.

## Ant walking

[Jiayi Weng’s Python controller](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant.py#L180-L271) uses an oscillator to set hip and ankle targets, then steers using torso yaw and yaw rate. The [early gait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait#ant) runs the rhythmic gait with the 17 parameters in [trial ant_h3_428_v1](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant_trials.jsonl#L10). This trial uses equal stance and swing durations, unit scales and a constant phase increment. The early controller disables later adaptations. The default [MPC controller](../lbg/README.md#ant-planning) includes planning. Both start from the same [five EnvPool resets](../../docs/lab/ant/starts.js) with phase zero and stop early if the torso leaves the height range 0.2–1.0 m.

At the first reset the gait reached a maximum x of 112.35 m in 50 s. The minimum torso height was 0.381 m to three decimal places. Contact dynamics can make trajectories sensitive to floating-point differences.

## Double pendulum balance

The [EnvPool v1.4.0 feedback law](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L143-L155) reconstructs both angles, combines six state components and clamps the cart motor command to [−1, 1]. The [browser implementation](../../docs/lab/envpool/index.js) uses the [original model](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/third_party/mujoco_gym_xml_patches/inverted_double_pendulum_envpool.xml). It follows the [EnvPool environment](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/inverted_double_pendulum.h) for observation clipping, five physics steps per action and termination when tip height drops to 1 m or below.

The default start now uses seed 60040000. The [full check](../envpool/README.md) covers all 256 starts and 1,000 actions per episode. This shorter check looks at the first 15 seconds, first with no intervention and then with pushes at 5 and 10 seconds. Each push applies a force for one 50 ms interval, alternating between +300 N and −300 N. The minimum tip heights were 1.198 m and 1.193 m respectively.

## Reproduce the checks

Use Node.js 22.12 or newer from the repository root.

```sh
node tools/ball/check_gym.mjs
```

To compare the commands on every observed state against the original Python implementations, use Python 3.10+ and NumPy. The checker verifies source digests and exact MJCF contents, then loads the upstream Ant agent and the double pendulum policy class. No EnvPool installation is required.

```sh
git clone https://github.com/Trinkle23897/learning-beyond-gradients.git
git -C learning-beyond-gradients checkout 7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15
git clone --depth 1 --branch v1.4.0 https://github.com/sail-sg/envpool.git
python3 tools/ball/check_gym_numpy.py learning-beyond-gradients envpool
```

Across 8,000 Ant actuator values and 600 cart motor values, the largest absolute error against Python with NumPy 1.26.4 was 1.13 × 10⁻¹⁴. This tests controller agreement on matching inputs. Different builds of the physics engine may still produce different state histories.

Both source programs and scenes carry Apache 2.0 headers. The [Ant license](../../docs/lab/ant/LICENSE.txt) and [EnvPool license](../../docs/lab/envpool/LICENSE.txt) accompany the browser files.
