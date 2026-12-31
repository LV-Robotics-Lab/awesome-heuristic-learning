"""CyberStudio source inventory. Read files from a checkout of the pinned revision."""
from hashlib import sha256
from pathlib import Path
import json
import sys

REF='aa0dafb0371ec61d8a6f270029203cae5b74cab1'
REPO='https://github.com/CyberOrigin2077/CyberStudio'
HERE=Path(__file__).resolve().parent
WEB=HERE.parents[1]/'docs/lab/cyberdex'
P='CyberAgent/tools/physics/'
LEDGER='CyberAgent/cyberstudio/web/assets/physics/inhand.json'
NAMES=['spin','cube','roll','knob']
SOURCES=['NOTICE','LICENSE-DATA','CyberAgent/LICENSE','CyberAgent/README.md',LEDGER,
         'CyberAgent/tests/test_inhand.py']+[P+s for s in (
            'rig.py','inhand.py','cyberdex/right.xml','cyberdex/meshes.npz',
            *('cyberdex/inhand/'+n+'.json' for n in NAMES))]
def digest(data):
    return sha256(data).hexdigest()

def sources(checkout):
    root=Path(checkout).resolve()
    hashes={n:digest((root/n).read_bytes()) for n in SOURCES}
    pins=json.loads((HERE/'source.json').read_bytes())
    assert pins['commit']==REF and pins['sha256']==hashes,'Wrong CyberStudio source bytes'
    sys.path.insert(0,str(root/P))
    import inhand
    assert inhand.mj.__version__=='4.2.0'
    return inhand,root
