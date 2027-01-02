# How many characters does a language detector need?

[Read a French message](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?langSample=door#kori-language) · [Try a short Japanese message](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?langSample=station#kori-language) · [Inspect a mistake](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?langSample=bicycle#kori-language)

With the door example, the first 29 characters put English and French level. The detector breaks the tie in favor of English. After 60 characters it recognizes two occurrences of `nt ` and one of `ur`. French leads by two and the reader stops. Select **FR** to see which letters counted, or paste a message with **My text**. The examples are written for this page. The evaluation uses two independent source files.

## What runs

[The reader](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/langid/stop.py) asks for an ordered list of language scores. Every ten characters, it stops if the leading score exceeds the second by at least two, the message ends, or the prefix reaches 80 characters. A score measures pattern hits. Two hits do not guarantee a correct answer. In the bicycle example the detector chooses Swedish even with the entire German sentence.

The reader uses the 20 expressions from [micro-langid](https://github.com/krisgale34/micro-langid/blob/306b9e4463ada92012d0cd8b4dd2c09d96bce7ad/langid_micro.py). The browser verifies the detector file by its SHA-256 digest, extracts the two literal strings with Python's syntax tree and evaluates the patterns locally. [scores.py](../../docs/lab/kori-language/scores.py) exposes the scores inside the original maximum operation. Matching starts at every position, including overlapping hits. [bridge.py](../../docs/lab/kori-language/bridge.py) adds trace stops to the scoring loop and the published decision rule. Every prefix has its own call history. The worker computes the 29-character and full-message controls separately for the final comparison. The text stays on the device.

## Results

[Paired validation](verified.json) compares the original Python classifier and stopping rule to the browser worker. On every message, the predicted language, exact number of characters read and full-text prediction all matched. Of the 9,368 messages, 8,187 stopped before the last character.

| Test panel | Messages | Mean characters read | Correct with early stop | Correct with full text |
| --- | ---: | ---: | ---: | ---: |
| micro-langid held-out data | 2,368 | 27.5752 | 2,116 | 2,212 |
| papluca test, shared languages | 7,000 | 26.0447 | 6,133 | 6,348 |

These totals match the [published aggregates](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/langid/summary.csv). The authors did not publish individual predictions. The 29-character control is one fixed length for interactive inspection. The [study](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/langid/USAGE.md) mixes neighboring lengths to match the average budget. Repeated prefix matching can cost more computation than reading once. The budget measures characters revealed.

## Reproduce

Use Python 3, Node.js, Playwright and Chrome. Serve the gallery in another terminal with `node tools/preview.mjs 4325`. Run from the repository root. Keep the input files and temporary reference outside the website.

```sh
d=$(mktemp -d)
mkdir -p "$d/data"
src=https://raw.githubusercontent.com/krisgale34/micro-langid/306b9e4463ada92012d0cd8b4dd2c09d96bce7ad
curl -fsSL "$src/langid_micro.py" -o "$d/langid_micro.py"
curl -fsSL "$src/data/heldout_2368.json" -o "$d/data/heldout_2368.json"
curl -fsSL https://huggingface.co/datasets/papluca/language-identification/resolve/aa56583bf2bc52b0565770607d6fc3faebecf9e2/test.csv -o "$d/data/test.csv"
python3 tools/kori-language/native.py "$d" "$d/ref.json"
node tools/kori-language/verify.cjs "$d/ref.json"
```

[native.py](native.py) checks the input digests and tests the highest score at each visited prefix against the original detector. [verify.cjs](verify.cjs) sends only the texts to the same worker as the page. Labels and native predictions stay outside the worker.
