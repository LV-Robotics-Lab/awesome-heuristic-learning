# Sensor signals

[Run the pulse detector](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pulse-filter) · [Try the denoiser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?signal=clean#pulse-filter) · [Original experiments](https://github.com/HaotheChosenOne/heuristic-learning/tree/1ef369e8500738d950e950fcf8334e5e3442f512/examples)

The input to each program is a single integer between 0 and 1023. Every stream starts with a fresh Python object. The original generators run locally. The evaluator holds the hidden onset times or the clean signal and never sends either to `step`. The gauge shows the current input on a fixed scale, while the history adjusts its range to the recent values.

## Detector

At 100 Hz, the detector compares the latest six readings with the median of the preceding nine. The current one and at least four of the preceding five need to clear the background by nine units. A second gate compares the rise with typical background noise. After a trigger the detector waits 15 samples before it can fire again. A second program fires on any one-step change of at least +23.

The gold line marks the reference onset. Each alarm can match the earliest unused onset up to eight samples old, inclusive. In the first example, `check-00-1`, the onset is at index 78 and the alarm at 82, a 40 ms delay. **Next alarm** advances to the actual return. The count on the slider refers to executed statements, while the meter counts input readings.

| Original split | Streams | Hits | False alarms | Missed | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unseen devices | 60 | 507 | 8 | 8 | 0.9845 |
| Shift | 60 | 498 | 93 | 18 | 0.8997 |

## Denoising

Each record contains 460 readings. **Next spike** uses the reference for navigation and pauses when the raw reading differs from the clean value by over 35 units. The estimate is due immediately, including on outliers. Only the starting program and candidates X and U enter the 24-record holdout. Their mean absolute errors are 11.0735, 5.9412 and 5.6808. The other candidates remain available on the development and fitting sets.

## Reproduction

Check out the linked commit of [the source repository](https://github.com/HaotheChosenOne/heuristic-learning). From this repository's root, with Python 3.11 or later, Playwright and Chrome available, run a local HTTP server and these checks.

```sh
python3 -m http.server 4322 --directory docs
```

In a second terminal, set `ORIGINAL` to the source checkout and run

```sh
python3 tools/pulse-filter/verify.py "$ORIGINAL" --reference /tmp/sensor-compare.bin
node tools/pulse-filter/browser.cjs /tmp/sensor-compare.bin
node tools/pulse-filter/ui.cjs
```

The [source bundle](../../docs/lab/pulse-filter/source.json) contains unchanged MIT-licensed Python including the generators. [License](../../docs/lab/pulse-filter/LICENSE). [Trace probes](../../docs/lab/pulse-filter/trace.py.txt) observe method entry, assignments, branch decisions, selected loops and returns. A sweep through the candidate bank has a single completion marker. Replay reuses the measured state at each stop.

The [Python reference](verified.json) compares observed and untouched calls on 691,920 readings. The [Chrome check](browser.json) compares the same generated inputs with the reference. All 576,000 detector decisions match exactly across runtimes. The largest discrepancy in the other 115,920 outputs is below 7 × 10⁻¹³. Repeated observations of the same inputs under different programs count separately.
