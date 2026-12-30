# Contributing to Awesome Heuristic Learning

Found a program worth reading? [Suggest it here](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml). Suggestions in English or Chinese are welcome. A good submission tells a reader what the program observes, what it chooses or predicts, and where to inspect the result.

## What belongs here

A policy maps an observation, history or clock to a decision on a concrete task. Show the input, the action or label, and how to tell whether it worked. A classifier can count as a one-step decision rule. A short formula, a coding challenge or a general algorithm search alone does not establish heuristic learning.

For evidence of learning, look for an execution, feedback, a change to the software by a coding agent, and a new evaluation. The code may be fixed at deployment. Distinguish corrections made while a controller runs from revisions retained across trials. Describe any neural components and what still depends on them.

Give a primary link in `scope.source` and a specific explanation in each language in `scope.why`. Set `scope.kind` to `named` when the authors use the term themselves or `loop` for a documented equivalent cycle applied to a task policy. The other labels keep the evidence explicit. Use `unknown` for policy examples with an unverified development process, `benchmark` for evaluation settings, and `model` for direct comparisons of prediction and control. The last three labels do not establish a learning process.

Use `wsp` for the overlap with weight-space programming. A model or agent must propose a change to a network, test it and use the outcome to select or revise the next candidate. State what evidence the agent saw and what was ultimately deployed. Ordinary training, a single weight conversion or a benchmark score alone does not meet this criterion.

## Add a resource by pull request

1. Check the [gallery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/) for an existing entry. Link a new version to the same task where it makes comparison easier.
2. Edit [data/entries.json](data/entries.json) using a nearby entry as an example. Give the author, year, stable ID, category, English and Chinese titles and a short description in each language. If you only have one language, an issue is fine.
3. Link to the source, code and demonstration where available. For numerical results, name the evaluation setting, sample count and metric. Distinguish author reports from independent tests. For size claims, specify source bytes, parameter bytes, dependencies and encoding where relevant.
4. Run `python3 tools/build.py` from the repository root, then check both generated READMEs and the gallery. Include the generated files in your pull request.

Keep original videos on their authors’ sites. Please do not upload private files, credentials or local review notes. See [Maintaining the collection](MAINTAINING.md) for preview and media details.
