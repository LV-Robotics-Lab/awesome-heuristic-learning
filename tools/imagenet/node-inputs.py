from pathlib import Path
import argparse,csv,hashlib,io,json
from PIL import Image,ImageFile
ImageFile.LOAD_TRUNCATED_IMAGES=True
p=argparse.ArgumentParser(description='Decode pinned 90-photo ImageNetV2 sample for Node WASM verification.')
p.add_argument('archive',type=Path)
p.add_argument('output',type=Path)
a=p.parse_args()
archive=a.archive.read_bytes()
assert hashlib.sha256(archive).hexdigest()=='bf7781ccf2a9086a18d4d7153ab7e3e645e28f54fee8fe875e37a9289e2eedcd'
rows=list(csv.DictReader(Path(__file__).with_name('native.csv').open()))
assert len(rows)==90
dst=a.output;dst.mkdir(parents=True,exist_ok=True)
for i,r in enumerate(rows):
    data=archive[int(r['offset']):int(r['offset'])+int(r['length'])]
    assert hashlib.sha256(data).hexdigest()==r['sha256']
    with Image.open(io.BytesIO(data)) as image:
      rgb=image.convert('RGB')
      assert rgb.size==(int(r['width']),int(r['height']))
      raw=rgb.tobytes()
      assert hashlib.sha256(raw).hexdigest()==r['rgb_sha256'],r['filename']
      (dst/f'{i+1:03}.rgb').write_bytes(raw)
(dst/'manifest.json').write_text(json.dumps(rows))
print('All 90 pinned JPEG and RGB hashes matched')
