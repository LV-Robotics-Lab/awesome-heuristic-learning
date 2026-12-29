# Reading the paddle controllers

[Before a wall bounce](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frame=138#breakout) · [At contact](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frame=176#breakout) · [Vary the Pong approach](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pong)

At frame 138 the ball is at x = 19 and still heading left. The controller predicts contact at 73 after the bounce. At frame 176, the measured center is 71. The original paddle sits at 67 and the browser controller's estimate is 72.9. Starting a controller in the middle of a rally loses earlier history, including the paddle setting. Its response can differ from the recorded one.

## What runs

The [4.9-second video](https://trinkle23897.github.io/beating-neural-nets/figures/breakout.mp4) comes from Jiayi Weng’s [essay](https://trinkle23897.github.io/beating-neural-nets/#en). The controller is the discrete raw-screen version of [EnvPool v1.4.0](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py), linked in [the experiment instructions](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/env). The clip does not establish which controller recorded it.

- FFmpeg downsamples the 320 × 420 MP4 to 160 × 210 frames. To remove compression noise, the measurement script thresholds the red channel at 85 for the ball and paddle and 35 at the brick probes. The tracker sees the ball only between rows 96 and 188.
- The [observation table](../../docs/lab/paddle/observations.json) stores each measured ball center, filmed paddle center and width, and an index into the brick masks. Missing ball sightings are explicit. It contains no decisions, contact predictions or model outputs.
- The [browser port](../../docs/lab/paddle/policy.js) fits the incoming trajectory, reflects it at the side walls, evaluates return directions and chooses the next command. It uses the recorded paddle width when called for. The measured paddle center is plotted for comparison only. Replay preserves the filmed trajectory regardless of the newly computed commands.
- Pong uses synthetic ball coordinates to test the same family of rules. The probe does not emulate a game. The source collection also includes the [earlier Pong controller](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/pong/heuristic_pong.py).
- The four scored [Breakout recordings](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-breakout) come from [Learning Beyond Gradients](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/breakout). All scores are reported by the authors.

## Verify

Use Python 3.12 with NumPy 2.2.6, Node 22 or later, FFmpeg, the original clip and an EnvPool checkout at commit `3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74`.

~~~sh
python3.12 tools/paddle/compare.py /path/to/envpool /path/to/breakout.mp4
~~~

This verifies source and clip hashes and measures the input again. Then it runs both controllers and compares all 294 Breakout frames and 7,230 Pong frames across 120 approach paths. It checks the action, dial, target, modeled paddle position and contact time. To regenerate the observation table, add `--write`. A different video decoder may affect individual threshold crossings.

Python policy source and adapted code © 2026 Garena Online Private Limited, [Apache-2.0](../../docs/lab/paddle/LICENSE.txt).
