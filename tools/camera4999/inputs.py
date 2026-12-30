"""Verify the released sources and all 82 files used by the arm model."""
from hashlib import sha256
import json
from pathlib import Path
import re
import mujoco
import numpy as np

PIN = 'dfa176ce4135643c7e819e3f65dc32d6b5a5418c'
ARM = '0b8773ab17a2472e819ac366cd9f73d4df352435'
PIPER = 'third_party/mujoco_menagerie/agilex_piper'
PINS = json.loads(Path(__file__).with_name('pins.json').read_bytes())


def check(root):
    assert (mujoco.__version__, np.__version__) == ('4.2.0','2.6.0')
    for path, digest in PINS.items():
        if path != 'assets':
            assert sha256((root/path).read_bytes()).hexdigest() == digest, path
    piper = root/PIPER
    names = sorted(set(re.findall(r'file="([^"]+\.(?:stl|obj))"',(piper/'piper.xml').read_text())))
    assert len(names)==82, names
    h = sha256()
    for name in names:
        h.update(name.encode()+b'\x00')
        h.update((piper/'assets'/name).read_bytes())
    assert h.hexdigest()==PINS['assets']
