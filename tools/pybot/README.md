# PyBot in the browser

[Chat with PyBot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pybot) · [Source](https://github.com/huggingface/pybot/tree/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e) · [Candidate selection](https://github.com/huggingface/pybot/blob/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e/bot/modules/arbiter.py)

Try `hi, i'm Sam`, ask a different question, then ask `what's my name?`. Select **Candidates** to see the replies that competed. `PRIORITY` sets the order in which modules get a chance to answer. The final choice belongs to the arbiter.

## Which program runs?

The public release has 528 Python source files. The browser imports their compiled Python code into [Pyodide 314.0.8](https://github.com/pyodide/pyodide/releases/tag/314.0.8) in a dedicated worker. Each message calls the original [`turn()`](https://github.com/huggingface/pybot/blob/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e/bot/runtime.py#L82-L116) with the message text and a dictionary that persists between turns. We seed Python's random generator with 42 at the beginning of each conversation. The interface accepts up to 320 UTF-16 code units per turn.

The loader verifies that all 109 modules loaded. Sixteen observers can update shared context, 97 responders can propose replies and two hooks run after selection. A module can have multiple roles. Each responder gets a working copy of memory. The selected one commits its changes. The conversation stays in the worker and the page until a reset, a switch to another task or a reload. The first turn loads about 26 MB from this site. The browser sends no prompt to a chat service.

[The observer](../../docs/lab/pybot/observe.py) listens for CPython line events in `turn()`. The active line is the line about to execute. Python sends each accepted candidate to the page. In browsers with [WebAssembly JSPI](https://pyodide.org/en/314.0.8/usage/api/python-api.html#pyodide.ffi.run_sync), **Step line** can suspend that Python frame until the next click. Without JSPI, review the recorded line events after the reply. The slider always reviews a completed turn. It never changes the chatbot's memory.

## What was checked?

The [native reference](reference.py) and [worker check](check.mjs) used five conversations, including the four-turn example published in the upstream README. Every turn started with the history of earlier messages in that conversation. We compared the exact response string, selected module, ordered candidate modules, priorities, proposed strings and sequence of executed source lines in `turn()`. The [ledger](native.json) stores the input prompts and digests of the outputs. The worker receives only the user messages.

| Comparison | Native Python and Chrome |
| --- | ---: |
| Selected replies and modules | 20 / 20 |
| Candidate replies, modules and priorities | 45 / 45 |
| Line events in `turn()` | 11,155 / 11,155 |

These tests check that a browser runs the same rules on those inputs. They do not measure answer quality. Hugging Face reports the [SmolTalkBench evaluation](https://github.com/huggingface/pybot/tree/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e#pybot-can-python-be-a-chatbot). Jiayi Weng [describes](https://x.com/Trinkle23897/status/2136948086408921100) a [separate experiment](https://x.com/Trinkle23897/status/2136956601747800199) with a revised bot. The sources do not identify a public checkout for that revision.

## Reproduce

Use CPython 3.14, Node.js, Playwright with Chromium, Git and the GitHub CLI. The reference used CPython 3.14.11 on Apple silicon. The worker uses CPython 3.14.2 under WebAssembly. The [manifest](../../docs/lab/pybot/build.json) identifies the source and the exact files served. From the repository root, prepare the input in a scratch directory.

~~~sh
work=$(mktemp -d)
git clone https://github.com/huggingface/pybot.git "$work/pybot"
git -C "$work/pybot" checkout 7d63c7fbebb44c7e466e5c8b5c1f341ab767929e
gh release download 314.0.8 -R pyodide/pyodide -D "$work" -p pyodide-core-314.0.8.tar.bz2
PYTHONHASHSEED=0 python3.14 -B tools/pybot/build.py "$work/pybot" "$work/pyodide-core-314.0.8.tar.bz2"
PYTHONHASHSEED=0 python3.14 -B tools/pybot/reference.py "$work/pybot" --output "$work/native.json"
cmp "$work/native.json" tools/pybot/native.json
node tools/preview.mjs 4198
~~~

In another terminal, run `node tools/pybot/check.mjs`. Set `HP_BROWSER=chrome` to choose installed Chrome. The test also accepts the URL of a deployed site.

## Distribution

- The compiled Python archive and the [displayed runtime](../../docs/lab/pybot/runtime.txt) come from [Hugging Face PyBot](https://github.com/huggingface/pybot/tree/7d63c7fbebb44c7e466e5c8b5c1f341ab767929e) under [Apache 2.0](../../docs/lab/pybot/LICENSE-PyBot.txt). The build compiles the committed files without editing the Python source.
- The five runtime assets in [python](../../docs/lab/pybot/python/) come unmodified from the [Pyodide core release](https://github.com/pyodide/pyodide/releases/tag/314.0.8). [Pyodide source](https://github.com/pyodide/pyodide/tree/314.0.8) · [MPL 2.0](../../docs/lab/pybot/LICENSE-Pyodide.txt) · [CPython source](https://github.com/python/cpython/tree/v3.14.2) · [Python license](../../docs/lab/pybot/LICENSE-Python.txt).
