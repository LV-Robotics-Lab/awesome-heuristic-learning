"""Package only the files read by the upstream CPU Preview, without editing their bytes."""
import base64
import gzip
import hashlib
import json
import subprocess
import sys
from pathlib import Path

COMMIT = '1a807faed517dec58a3d09b6308d8002dcadc18e'
LAB = Path(__file__).resolve().parents[2] / 'docs' / 'lab' / 'push-alphabet'

def pack(root):
    assert subprocess.check_output(['git','-C',root,'rev-parse','HEAD'], text=True).strip() == COMMIT
    subprocess.run(['git','-C',root,'diff','--quiet',COMMIT], check=True)
    scripts = 'registry/skills/push-letters-mpc/scripts/'
    task = 'tasks/ur5_bimanual/'
    patterns = ['LICENSE', *['push_alphabet/' + file + '.py'
                            for file in ['__init__','words','twin_world','preview']],
                *[scripts + file for file in ['pushx_config.py','phrase_rss.py','push_phrase_bimanual.py',
                                               'bimanual_rss.py','pushmpc/*.py']],
                *[scripts + 'pushmpc/letter_blocks_t25/dejavu/?_h80/' + file
                  for file in ['footprint.wkb','meta.json','letter_*.xml']],
                *[task + file for file in ['records.py','assets/calibration.json','assets/reach_2f85_t25.json',
                                           'graphs/mpc_2f85_h80_viewer/workflow.json','assets/letters_h80_t25/layout.json',
                                           'assets/letters_h80_t25/?/footprint.wkb']]]
    paths = {}
    for pattern in patterns:
        matches = sorted(root.glob(pattern))
        assert len(matches) == 26 if '?' in pattern else len(matches)>0, pattern
        for path in matches:
            paths[path.relative_to(root).as_posix()] = base64.b64encode(path.read_bytes()).decode()
    data = gzip.compress(json.dumps(paths, separators=(',',':')).encode(), mtime=0)
    (LAB/'source.bin').write_bytes(data)
    (LAB/'LICENSE.txt').write_bytes((root/'LICENSE').read_bytes())
    print(len(paths),'files',len(data),'bytes', hashlib.sha256(data).hexdigest())

if __name__ == '__main__':
    pack(Path(sys.argv[1]).resolve())
