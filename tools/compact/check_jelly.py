"""Check the actual Jelly programs from the pinned MNIST benchmark.

Supply the upstream interpreter checkout followed by the directory containing
data.js, model78.jelly, digit{79,80,85,86}.jelly and both official IDX test files. Only allow the reviewed program hashes.
"""
from pathlib import Path
import sys, hashlib, json, gzip
import numpy as np

pins = {
    79: '16f12c437c966a2a7d8b14a7cdb8b0204231ca532e0f92bb35adf21b4acc6dc0',
    80: 'd59c2c9c884d28128b1609b8fc1e667ec38919385159cf055768479a4f128ebc',
    85: '39ff9378856951706041f54174f39751552ec7a1cf123b56a3ac3f1071c62d16',
    86: '21d909346caa0a4e17db7978c83d0d6c71212142dccbde99fad1af2ba945189a',
    78: '2bf7a6792c920fbd598b0cd89c24a6ec6de74e80f11147b2f5445e3dfecbda40',
    130: 'c0b0c5049d388a7072de38d568b82fc8e2d2e2e610571c61ae37aa0608d61a55',
    128: '619e278345910894f23027f1efe8d1ae3ab550c4775b87d9bdc3e83dd85d6cb6',
    96: 'e1d593c3e7e9435b7e9160105327a113d70994bfa45dfc28966bbe83bdd53f52'
}
sys.path.insert(0, sys.argv[1])
from jelly import interpreter

d = Path(sys.argv[2])
x = np.frombuffer(gzip.decompress((d/'t10k-images-idx3-ubyte.gz').read_bytes()),np.uint8,offset=16).reshape(-1,28,28)
y = np.frombuffer(gzip.decompress((d/'t10k-labels-idx1-ubyte.gz').read_bytes()),np.uint8,offset=8)
assert len(x) == len(y) == 10000
line = next(s for s in (d/'data.js').read_text().splitlines() if s.startswith('window.sweet = '))
records = json.loads(line.split(' = ',1)[1].rstrip(';'))['records']
programs = [(d/'model78.jelly').read_bytes()] + [bytes(r[1] for r in record) for record in reversed(records[3:6])]
assert [len(p) for p in programs] == [78, 96, 128, 130]
programs.extend((d/f'digit{n}.jelly').read_bytes() for n in (79,80,85,86))
for program in programs:
    if len(sys.argv)>3 and str(len(program)) not in sys.argv[3:]:
        continue
    assert hashlib.sha256(program).hexdigest() == pins[len(program)]
    # Match Jelly's binary-file mode. A paragraph sign inside a base-250
    # literal (the first key byte in digit85) is a data byte with value 127.
    code = ''.join(interpreter.code_page[b] for b in program)
    chain = interpreter.parse_code(code)[-1]
    outputs = bytearray()
    for sample in x:
        answer = interpreter.variadic_chain(chain,[sample.tolist()])
        while isinstance(answer,list):
            answer = answer[0] if len(answer)==1 else 255
        outputs.append(int(answer))
        if len(outputs)%1000==0:
            print(len(program),len(outputs),flush=True)
    print(len(program), 'bytes',sum(a==b for a,b in zip(outputs,y)),
          hashlib.sha256(outputs).hexdigest(),flush=True)
    (d/f'jelly-{len(program)}.bin').write_bytes(outputs)
