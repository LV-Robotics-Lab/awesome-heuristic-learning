"""Use the gallery's identical copy of the official SO-ARM100 STL assets."""
import gzip, hashlib, json
from pathlib import Path
folder=Path(__file__).resolve().parents[2]/'docs/lab/so101'
out=Path('assets/so101/assets')
out.mkdir(parents=True,exist_ok=True)
files=json.loads((folder/'release.js').read_text().split('=',1)[1].strip().rstrip(';'))
data=gzip.decompress((folder/'meshes.bin').read_bytes())
assert hashlib.sha256(data).hexdigest()==files['meshesSha']
pins=json.loads(Path(__file__).with_name('meshes.json').read_text())
for path,size in files['meshes'].items():
    name=Path(path).name
    chunk,data=data[:size],data[size:]
    assert hashlib.sha1(f'blob {size}\0'.encode()+chunk).hexdigest()==pins[name]
    (out/name).write_bytes(chunk)
assert not data
