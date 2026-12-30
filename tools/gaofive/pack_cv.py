"""Split the published Apache 2.0 OpenCV.js artifact into an ES module and its unmodified WASM binary."""
from pathlib import Path
import base64, gzip, hashlib, re, sys

src=Path(sys.argv[1])
out=Path(__file__).resolve().parents[2]/'docs/lab/gaofive'
raw=(src/'dist/opencv.js').read_bytes()
assert hashlib.sha256(raw).hexdigest()=='bd0c3e6448043de04f6a64a12cb7b759f78c3ab8f7c35c9f2e0f71c88bb17103'
text=raw.decode()
file=re.search(r'var wasmBinaryFile="data:application/octet-stream;base64,([a-zA-Z0-9+/=]+)"',text)
wasm=base64.b64decode(file[1],validate=True)
text=text[:file.start()]+'var wasmBinaryFile="opencv.wasm"'+text[file.end():]
text=text[text.index('var cv = (function()'):text.index('if (typeof exports ===')].strip()
digest=hashlib.sha256(wasm).hexdigest()
prefix="""// Apache 2.0 OpenCV.js 4.12.0 from @techstark/opencv-js 4.12.0-release.1.
// Modified for ES module workers and an explicitly supplied WASM byte array.
// See LICENSE-OpenCV.txt and tools/gaofive/pack_cv.py.
export const digest='"""+digest+"""';
export function initialize(wasmBinary){
  const process=undefined,importScripts=()=>{},self=globalThis.location?globalThis:{location:{href:import.meta.url}};
"""
end="""
  return new Promise((resolve,reject)=>{
    const pending=cv({wasmBinary,onAbort:reject});
    pending.then(lib=>resolve({cv:lib}));
  });
}
"""
(out/'opencv.js').write_text(prefix+text+end)
with (out/'opencv.bin').open('wb') as fp:
    with gzip.GzipFile(filename='',mode='wb',fileobj=fp,mtime=0,compresslevel=9) as f:
        f.write(wasm)
(out/'LICENSE-OpenCV.txt').write_bytes((src/'LICENSE').read_bytes())
print(digest,len(wasm),(out/'opencv.bin').stat().st_size)
