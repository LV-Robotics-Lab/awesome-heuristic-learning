"""Compare all instrumented detector outputs with unmodified CPython."""
from functools import reduce
from hashlib import sha256
from pathlib import Path
import json
import operator
import os
import platform
import sys
import wave

root = Path(__file__).resolve().parents[2] / 'docs/lab'
out = Path(sys.argv[1]).resolve()
os.chdir(root / 'tiny-vad-hl')
sys.path.insert(0, os.getcwd())

pins = {
    'vad_a.py': '63ebbfe78f5b283b71eaa47fbe407f102e3f32c1b3dc40a8bde46d3e66d5040b',
    'vad_b.py': '0a62662590700bb869ac5171dd1edf515aab30a85d9469ac4afee22f72ca0470',
}
for file, digest in pins.items():
    assert sha256(Path(file).read_bytes()).hexdigest() == digest
import numpy as np
import vad_a
import vad_b
import stops

def evaluate(raw):
    states = [[], []]
    stops.reset_stream()
    output = []
    for i in range(0, len(raw) - 959, 960):
        chunk = raw[i:i+960]
        pair = stops.pair(chunk)
        for side, module in enumerate((vad_a, vad_b)):
            ref = module.vad(chunk, states[side])
            got = pair[side]
            assert np.array_equal(stops.states[side], states[side])
            assert got['score'] == ref == reduce(operator.add, got['terms'])
            assert len(got['events']) == (9 if side else 84)
        output.append([float(x['score']) for x in pair])
    return output


clips = {}
for wav in sorted((root / 'commands').glob('*.wav')):
    with wave.open(str(wav)) as w:
        assert (w.getnchannels(), w.getframerate(), w.getsampwidth()) == (1, 16000, 2)
        clips[wav.stem] = w.readframes(w.getnframes())
assert len(clips) == 24
clips['pair'] = clips['yes'] + clips['up']
reports = {name: evaluate(data) for name, data in clips.items()}
out.write_text(json.dumps(dict(pins=pins, python=platform.python_version(), numpy=np.__version__, reports=reports)))
print(len(clips), sum(map(len, reports.values())), 'frames')
