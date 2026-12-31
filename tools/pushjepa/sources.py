"""Download or verify the exact public inputs. No executable code is imported here."""
from argparse import ArgumentParser
from pathlib import Path
import hashlib
import json
import urllib.request

HERE=Path(__file__).resolve().parent
UI=HERE.parents[1]/"docs/lab/pushjepa"
MANIFEST=json.loads((UI/"sources.json").read_bytes())

def checked(data,spec):
    if len(data)!=spec["bytes"] or hashlib.sha256(data).hexdigest()!=spec["sha256"]:
        raise ValueError("Unexpected size or SHA-256 digest")
    return data

def obtain(root,download=False):
    root=Path(root).resolve()
    repo,commit=MANIFEST["repo"],MANIFEST["commit"]
    for file,spec in MANIFEST["files"].items():
        target=root/file
        if target.exists() or not download:
            checked(target.read_bytes(),spec)
            continue
        target.parent.mkdir(exist_ok=True,parents=True)
        for prefix in [f"https://raw.githubusercontent.com/{repo}/{commit}/",
                       f"https://cdn.jsdelivr.net/gh/{repo}@{commit}/"]:
            try:
                with urllib.request.urlopen(prefix+file,timeout=30) as response:
                    data=checked(response.read(spec["bytes"]+1),spec)
                break
            except (OSError,ValueError) as exc:
                error=exc
        else:
            raise RuntimeError(f"Could not verify {file}") from error
        with target.open('xb') as output:
            output.write(data)
    if (root/"LICENSE").read_bytes()!=(UI/"PushJEPA-LICENSE.txt").read_bytes():
        raise ValueError("Incorrect license")
    return root

if __name__=="__main__":
    cmd=ArgumentParser(description=__doc__)
    cmd.add_argument('root',type=Path)
    cmd.add_argument('--get',action='store_true',help="Fetch missing files from the public repository")
    args=cmd.parse_args()
    print("Verified",obtain(args.root,args.get),MANIFEST["commit"])
