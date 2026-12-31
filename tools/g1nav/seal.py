"""Hash the browser bindings, separately from the upstream program."""
from pathlib import Path
from hashlib import sha256
import json
import sys

folder=Path(__file__).resolve().parents[2]/'docs/lab/g1nav'
digests={k:sha256((folder/k).read_bytes()).hexdigest() for k in ['bridge.py','trace.py']}
text='export const hashes = '+json.dumps(digests,sort_keys=True)+';\n'
target=folder/'hashes.js'
if '--write' in sys.argv:
    target.write_text(text)
else:
    assert target.read_text()==text
