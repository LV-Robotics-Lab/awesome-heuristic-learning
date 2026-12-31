"""Fetch public input files, without checking out or executing the upstream project."""
import argparse
from io import BytesIO
import json
from pathlib import Path
import urllib.request
import zipfile
from pack import OUT, REPO, REF, ROOT, check, digest

def get(urls, expected):
    err=None
    for url in urls:
        if not url.startswith("https://"):
            raise ValueError(url)
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'dishes-check/1'}),timeout=60) as resp:
                data=resp.read()
            if digest(data)!=expected:
                raise ValueError("SHA-256 mismatch for "+url)
            return data
        except (OSError,ValueError) as e:
            err=e
    raise err

def store(base, rel, data):
    rel=Path(rel)
    if rel.is_absolute() or ".." in rel.parts:
        raise ValueError(rel)
    p=base/rel
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_bytes(data)

def obtain(dest):
    dest.mkdir(parents=True)
    info=json.loads((OUT/"sources.json").read_bytes())
    roots=[f"https://raw.githubusercontent.com/{REPO}/{REF}/{ROOT}/",
           f"https://cdn.jsdelivr.net/gh/{REPO}${REF}/{ROOT}/"]
    for name,item in info["files"].items():
        data=get([base+name for base in roots],item["sha256"])
        assert len(data)==item["size"]
        store(dest/"task",name,data)
    check(dest/"task")
    wheel=info["wheel"]
    raw=get([wheel["url"]],wheel["sha256"])
    prefix="mjlab/asset_zoo/robots/unitree_g1/xmls/"
    with zipfile.ZipFile(BytesIO(raw)) as z:
        for name in z.namelist():
            if name.startswith(prefix) and not name.endswith("/"):
                store(dest/"g1",name.removeprefix(prefix),z.read(name))
    hands=(OUT/"hands.zip").read_bytes()
    assert digest(hands)==info["hands"]["sha256"]
    with zipfile.ZipFile(BytesIO(hands)) as z:
        for name in z.namelist():
            store(dest/"wuji",name,z.read(name))
    print("Checked public files at",REF,"and models from mjlab and Wuji.")

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("destination",type=Path,help="A fresh directory outside the repository")
    obtain(ap.parse_args().destination)
