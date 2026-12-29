"""Evaluate LotusDecoder's reviewed 562 B formula on the public 0.01 test archive.
Usage: speech.py WORK [--write] with golf_formula.py and test.tar.gz in WORK.
The author's particular held-out split is not specified by the post.
"""
from pathlib import Path
import wave, tarfile, io, sys, hashlib, json, ast
import numpy as np

root=Path(sys.argv[1])
target=Path(__file__).resolve().parents[2]/'docs/lab/commands'
program=(root/'golf_formula.py').read_bytes()
archive=root/'test.tar.gz'
assert hashlib.sha256(program).hexdigest()=='f78aed45b91d89e6889e9780d03350eb7359f580127bde2e482eecea4af9f972'
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='0ccb217235db6b9e12a3ba3436180bac56d488155ce857614d14584d2b6a3546'
code=compile(program,'golf_formula.py','exec')
weights,=[c.value for c in ast.walk(ast.parse(program)) if isinstance(c,ast.Constant) and isinstance(c.value,bytes)]
assert len(weights)==183
names='yes no up down left right on off stop go _silence_ _unknown_'.split()
samples=[None]*24
conf=np.zeros((12,12),dtype=int)
audio=bytearray()
answers=bytearray()
examples={}
with tarfile.open(archive,'r|gz') as stream:
    for file in stream:
        if not file.name.endswith('.wav') or not file.isfile():continue
        content=stream.extractfile(file).read()
        with wave.open(io.BytesIO(content)) as wav:
            assert (wav.getframerate(),wav.getnchannels(),wav.getsampwidth())==(16000,1,2)
            data=wav.readframes(16000)
        signal=np.frombuffer(data,dtype='<i2')/32768.
        label=file.name.split('/')[0]
        expected=names.index(label) if label in names else 11
        env={'X':signal}
        exec(code,env)
        p=env['p']
        conf[expected,p]+=1
        answers.append(p)
        audio+=len(signal).to_bytes(2,'little')+data
        slot=expected+12*int(p!=expected)
        if slot not in examples or file.name<examples[slot][0]:
            examples[slot]=(file.name,content,p)
(root/'pcm.bin').write_bytes(audio)
(root/'labels.bin').write_bytes(answers)
print('inputs',len(answers),'correct',np.trace(conf),'overall',np.trace(conf)/conf.sum(),'balanced',np.mean(conf.diagonal()/conf.sum(axis=1)))
print('label digest',hashlib.sha256(answers).hexdigest())
print('per class',conf.diagonal().tolist(),conf.sum(axis=1).tolist())
if '--write' in sys.argv:
    target.mkdir(parents=True,exist_ok=True)
    for i,(file,data,p) in sorted(examples.items()):
        (target/(names[i%12]+('-miss' if i>=12 else '')+'.wav')).write_bytes(data)
        samples[i]=dict(file=file,sha=hashlib.sha256(data).hexdigest(),expected=p)
    obj=dict(key=weights.hex(),labels=names,examples=samples)
    (target/'inputs.js').write_text('export const inputs = '+json.dumps(obj,indent=2)+'\n')
