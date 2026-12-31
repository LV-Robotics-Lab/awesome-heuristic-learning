# Four offline browser tasks

[Run the interactive version](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#offline-browser) · [Browser checks and differences](BROWSER.md)

[Heuristic Computer Use](https://github.com/sunheyi6/heuristic-computer-use/tree/f51784d879813d2e33755322537330d651271a16/records/browser) publishes a local HTML workbench, its test generator, three policies and the grade function. Each policy sees the same 96 held-out tasks, including 48 requests with no matching target. There are 24 each for canvas taps, order lookup, file export and tickets. The workbench uses synthetic records.

We ran the original trials on Playwright 1.57.0, Chromium 143.0.7499.4, Pillow 11.3.0 and Python 3.12. Use the pinned checkout in `SRC` and run

```sh
python native.py "$SRC/records/browser" runs
python report.py "$SRC/records/browser" runs > comparison.json
```

[Independent results](report.json) agree on the answer, error, side effects and download content for all 288 trials. The action sequence changed on 4, 4 and 3 cases respectively. Total actions were 653, 802 and 811 compared with 649, 794 and 805 in the release. Round 2 passed 84 cases. Round 3 and its 6,905-byte compact version each passed all 96. No live account was used.
