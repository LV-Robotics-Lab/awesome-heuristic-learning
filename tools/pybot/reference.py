"""Run the public Python implementation directly, with an optional line ledger."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import subprocess
import sys

REV = '7d63c7fbebb44c7e466e5c8b5c1f341ab767929e'
SUITE = (
    ("hi, i'm Sam", "my kettle is full of limescale, how do i get rid of it?",
     "how long does that take", "what's my name?"),
    ("hello", "what is 17 + 25?", "what is the capital of France?", "thank you"),
    ("My name is Nina.", "What's my name?", "I live in London.", "Where do I live?"),
    ("Why do onions make you cry?", "Why is the sky blue?", "Why is grass green?", "bye"),
    ("How many days are in a week?", "How many minutes are in an hour?",
     "What is 6 times 7?", "What is 144 divided by 12?"),
)


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--output', type=Path, default=Path(__file__).with_name('native.json'))
    opts = parser.parse_args()
    base = opts.checkout.resolve()
    assert sys.version_info[:2] == (3, 14)
    git = ['git', '-C', str(base)]
    assert subprocess.check_output(git + ['rev-parse', 'HEAD']).decode().strip() == REV
    assert not subprocess.check_output(git + ['status', '--porcelain', '--', 'bot'])
    sys.path.insert(0, str(base))
    from bot import runtime
    assert Path(runtime.__file__).resolve() == base / 'bot/runtime.py'
    counts = [len(x) for x in (runtime._MODULES, runtime._OBSERVERS, runtime._HANDLERS, runtime._AFTER)]
    assert counts == [109, 16, 97, 2]
    results = []
    mon = sys.monitoring
    tool = mon.PROFILER_ID
    mon.use_tool_id(tool, 'native ledger')
    lines = []
    mon.register_callback(tool, mon.events.LINE, lambda code, line: lines.append(line))
    mon.set_local_events(tool, runtime.turn.__code__, mon.events.LINE)
    for prompts in SUITE:
        random.seed(42)
        memory = {}
        group = []
        for prompt in prompts:
            lines.clear()
            result = runtime.turn(prompt, memory)
            reply = result['reply']
            options = [[a['module'], a['priority'], a['reply']] for a in result['candidates']]
            group.append(dict(text=prompt, module=result['module'], reply=fingerprint(reply),
                              candidates=[o[0] for o in options], proposals=fingerprint(options),
                              lineEvents=len(lines), trace=fingerprint(lines)))
            print(len(results)+1, len(group), result['module'], len(options), len(lines), flush=True)
        results.append(group)
    opts.output.write_text(json.dumps(dict(revision=REV, python=sys.version.split()[0], seed=42,
                                        modules=counts, sessions=results), indent=2) + '\n')


if __name__ == '__main__':
    main()
