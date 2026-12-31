# Aria R7.1 · Walking controller

[The controller and clip](https://x.com/superluminary/status/2138234313678176760) · [The platform](https://x.com/superluminary/status/2137987672643625245) · [Probe results](probe.json)

Nicholas Johnson describes iterating on counterexamples in simulation. The controller samples time at 50 Hz, offsets the two legs by half a cycle and corrects the motion using inputs from the current call. Its 18 outputs include two groups of five leg commands, two groups of three other commands and two zeros. Johnson describes the robot as having 20 degrees of freedom. The post does not specify how the 18 outputs map onto the robot.

## Does feedback change the commands?

Each run starts with a fresh controller. The control run uses zeros throughout. Each other run changes one input to 0.05 during steps 100–149, holding all other inputs at zero. The table counts steps where any output differs from the control by more than 10⁻¹². All indices start at zero.

| Input | Output indices affected | During the pulse (50 steps) | After the pulse (150 steps) |
| --- | --- | ---: | ---: |
| `a[0]` | None | 0 | 0 |
| `a[1]` | 3, 8 | 50 | 0 |
| `a[2]` | 1, 2, 3, 6, 7, 8, 10, 13 | 49 | 147 |
| `g[0]` | 4, 9 | 50 | 0 |
| `g[1]` | 3, 8 | 50 | 0 |

Only `a[2]` leaves a persistent effect here. The controller adds one fiftieth of this reading to a bounded running total each step. That total remains 0.05 when the input goes back to zero. The first component of `a` is unpacked and discarded.

## Reproduce

Save the ten lines from `s=sin` through the return statement as UTF-8 in `post.txt`. The tool accepts the surrounding post as well. Run from the repository root with Python 3.10 or later.

```sh
python3 tools/aria7/probe.py post.txt
```

The author gives 658 bytes. The public text available to us has lost the leading spaces. Removing blank lines and outer whitespace on each line gives 629 bytes with LF separators and no trailing newline. The probe verifies that exact normalized text by SHA-256, restores block indentation and supplies six math names. It leaves the expressions as published. The original byte count remains unverified.

These synthetic inputs test the controller in isolation. The [author's robot description](https://x.com/superluminary/status/2137987672643625245) mentions a future release. We lack the matching simulator, actuator mapping and test starts for a walking trial. The [separate JEPA/PPO experiments](https://x.com/superluminary/status/2138408654701257140) on this platform use a different training setup.
