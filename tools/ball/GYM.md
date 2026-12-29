# MuJoCo Ant and EnvPool double pendulum

Both demos load the original MJCF scene and step MuJoCo 3.15.0 WebAssembly locally. Each decision drives five 10 ms integration steps. Each 15-second rollout begins from a fixed state. The reported measurements describe these individual runs. Published benchmark scores aggregate different episodes and initial conditions.

## Ant walking

[Jiayi Weng’s Python controller](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant.py#L180-L271) uses an oscillator to set hip and ankle targets, then steers using torso yaw and yaw rate. The [browser implementation](../../docs/lab/ant/index.js) runs the rhythmic gait with the 17 parameters in [trial ant_h3_428_v1](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant_trials.jsonl#L10). This trial uses equal stance and swing durations, unit scales and a constant phase increment. We disable later adaptations and omit residual MPC. The browser starts from the [model’s reset pose](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/ant_envpool.xml) with phase zero and stops early if the torso leaves the height range 0.2–1.0 m.

The test run reached x = 28.50 m. The torso stayed at least 0.377 m above the plane to three decimal places. Contact dynamics can make trajectories sensitive to floating-point differences.

## Double pendulum balance

The [EnvPool v1.4.0 feedback law](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L143-L155) reconstructs both angles, combines six state components and clamps the cart motor command to [−1, 1]. The [browser implementation](../../docs/lab/envpool/index.js) uses the [original model](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/third_party/mujoco_gym_xml_patches/inverted_double_pendulum_envpool.xml). It follows the [EnvPool environment](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/inverted_double_pendulum.h) for observation clipping, five physics steps per action and termination when tip height drops to 1 m or below.

The chosen starting position is [0.08 m, 0.095 rad, 0.085 rad]. The initial velocities are [0.06 m/s, 0.05 rad/s, −0.08 rad/s]. The Push control applies an external cart force for one 50 ms interval, alternating between +300 N and −300 N on successive pushes. During the unperturbed run the lowest tip height was 1.173 m. A second run with pushes at 5 and 10 seconds also stayed upright and finished with the cart 6 mm from the origin.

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

Across 2,400 Ant actuator values and 600 cart motor values, the largest absolute error against Python with NumPy 2.5.5 was 1.11 × 10⁻¹⁶. This tests controller agreement on matching inputs. Different builds of the physics engine may still produce different state histories.

Both source programs and scenes carry Apache 2.0 headers. The [Ant license](../../docs/lab/ant/LICENSE.txt) and [EnvPool license](../../docs/lab/envpool/LICENSE.txt) accompany the browser files.
