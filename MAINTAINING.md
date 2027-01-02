# Maintaining the collection

[Live site](https://lv-robotics-lab.github.io/awesome-heuristic-learning/) · [中文网页](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh) · [Submission guide](CONTRIBUTING.md)

## Preview and publish

Run `node tools/preview.mjs` in the repository root and open [the preview](http://127.0.0.1:4176/). Use HTTP for the [live experiments](REPRODUCTIONS.md). Opening `docs/index.html` directly shows the reference gallery only. Without the optional local source archive in `docs/media/sources/`, MNIST and the tank model need network access to pinned files on `raw.githubusercontent.com`. Some other demos use that host for optional original source text. The page defaults to English. Use `?lang=zh` to open the Chinese version and add a fragment such as `#mnist` for a specific example.

Run `python3 tools/build.py` after changing the inputs. It uses the Python standard library to generate both Markdown files, the browser catalog and the font stylesheet.

GitHub Pages publishes the tracked files in `docs/` from the `main` branch of [LV-Robotics-Lab/awesome-heuristic-learning](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning). Include the generated files with each update. Keep local media out of the public repository.

## Check the interactive demos

With Playwright and Chrome installed, run the preview server and use a fresh report path for each build.

```sh
node tools/showcase-smoke.cjs /tmp/lab-desktop.jsonl
SMOKE_WIDTH=375 node tools/showcase-smoke.cjs /tmp/lab-phone.jsonl
```

The check opens every registered demo and preset, operates a control, inspects the call trace or board response and catches page errors, unexpected dialogs and horizontal overflow. It does not test every setting or replace the [per-project numerical checks](REPRODUCTIONS.md). Inspect `fail` in the report for network failures, including those handled by a fallback.

Append IDs to run a subset, for example `node tools/showcase-smoke.cjs /tmp/hand.jsonl ball code2control`. Set `BASE` to a deployed URL, `HP_BROWSER` to a Playwright Chromium channel or `MIRRORS=off` to test without a source archive. Use `RESUME=1` with the same report after an interruption. Start a fresh report whenever demo code, assets or the deployment change.

## Data and media

- [entries.json](data/entries.json) defines the list. [media.json](data/media.json) maps demo IDs to original pages, file URLs, checksums and duration. For a new video, include the author’s original page so there is a fallback if the video host is unavailable.
- The public gallery uses author-hosted media. Where available, it reads an original output image from a pinned notebook without running notebook code. Its schematic covers are separate from the demonstrations.
- Local previews can also use an optional `docs/media/` directory. With a complete local collection, `python3 tools/build.py --verify-media` checks the original files and posters. Local third-party media are excluded from Git.
- [MNIST verification](tools/MNIST.md) explains how the example predictions were obtained. [Geist](docs/assets/Geist-OFL.txt) is distributed under the SIL Open Font License.
