# Two walnuts in one Wuji hand

[Experiment](https://x.com/meowsu24/status/2138305959101604222) · [Source image](https://x.com/meowsu24/status/2138307682180399190/photo/1) · [Numerical check](check.json)

The author reports ten exchanges in 14.58 seconds with a fixed wrist in MuJoCo. A single vector of 20 initial joint angles enters the program. It produces a sequence of joint targets without observing the walnuts or reading subsequent joint states.

The controller decodes 162 bytes as 81 little-endian unsigned 16-bit integers. Each integer chooses 15 angles through sine functions. Each finger gets three of those angles plus a fourth linked to its third. Two smoothing stages update all 20 commands nine times per code. That gives 729 control steps, or 14.58 seconds at 50 Hz.

## Check the commands

Transcribe the nine numbered lines of the [source image](https://x.com/meowsu24/status/2138307682180399190/photo/1) to a local file. Join soft line breaks inside the byte string, whose three visible portions have lengths 51, 73 and 38. Use ASCII, one space per indentation level, LF line endings and a final LF. The script rejects files that differ from the reviewed transcription before running them.

```sh
python3 -I tools/walnuts/check.py /path/to/transcribed.py
```

The script constructs a second implementation with scalar trigonometry and tests two mathematical probes. For control step $k$ starting at one, the contribution of the initial angle vector is $(3 · 0.6^k - 2 · 0.5^k) q_0$. Including this term lets us check all 14,580 components per probe without guessing the author's starting pose.

The digests identify our transcription. The author supplies the program as an image, so matching the stated size alone cannot establish byte identity. The checks cover the commands only. A physical reproduction also needs the hand configuration, walnut geometry, contact settings, starting state and exchange criterion.
