# Contributing to Awesome Heuristic Learning

Found a program worth reading? [Suggest it here](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml). Suggestions in English or Chinese are welcome. A good submission tells a reader what the program observes, what it chooses or predicts, and where to inspect the result.

## What belongs here

- **Policies** that choose actions or labels through an explicit rule, expression, algorithm or executable program.
- **Dynamics models** that describe how a system changes under a given input.
- **Discovery methods** that search, synthesize or refine programs using feedback.
- **Walkthroughs** with a concrete implementation or a documented experiment.

A compact neural model can be relevant when its structure or discovery process is the subject of the example. File size alone tells readers little about how a decision is made. Include a primary source and describe any neural components, search, training or external runtime that matters to the result.

For the specific experiment, identify the source of feedback and what changed between trials. Use `scope.kind` of `named` when the authors call it heuristic learning, `loop` for a documented comparable process, `related` for a comparison, or `unknown` when the final program is available but its origin is unclear. Give a primary link in `scope.source` and brief English and Chinese reasons in `scope.why`. Distinguish the research process from what the browser runs.

## Add a resource by pull request

1. Check the [gallery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/) for an existing entry. Link a new version to the same task where it makes comparison easier.
2. Edit [data/entries.json](data/entries.json) using a nearby entry as an example. Give the author, year, stable ID, category, English and Chinese titles and a short description in each language. If you only have one language, an issue is fine.
3. Link to the source, code and demonstration where available. For numerical results, name the evaluation setting, sample count and metric. Distinguish author reports from independent tests. For size claims, specify source bytes, parameter bytes, dependencies and encoding where relevant.
4. Run `python3 tools/build.py` from the repository root, then check both generated READMEs and the gallery. Include the generated files in your pull request.

Keep original videos on their authors’ sites. Please do not upload private files, credentials or local review notes. See [Maintaining the collection](MAINTAINING.md) for preview and media details.
