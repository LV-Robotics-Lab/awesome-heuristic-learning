"""Run the published Python and JS on the 2,368 bundled examples, then the trace."""
from pathlib import Path
import subprocess as sp
import sys, json, hashlib, collections
p=Path(sys.argv[1]).resolve()
paths=['data/heldout_2368.json','langid_micro.py','langid_micro.js']
sha=['540cd8328e1455a303f8217377e45c8be2b619dded1f17e845ec04fbe3900288',
     'a7a2d0450f46021f3e9a5497186c1a9388f630dcea3b60021af0bd66810a6ebe',
     '1a3dcec0d05ad6e57a1c82a0a88cf6532eb0b0aa00788626a4c562df95c9aa41']
files=[(p/f).read_bytes() for f in paths]
assert [hashlib.sha256(f).hexdigest() for f in files]==sha
data=json.loads(files[0])
rows=data['kaggle_heldout']+data['cjk_heldout']
assert len(rows)==2368
labels=[s[0] for s in rows]
# The only code run here is the short, reviewed, hash-pinned submission.
env={}
exec(compile(files[1],'langid_micro.py','exec'),env)
python=[env['L'](s) for _,s in rows]
module=(Path(__file__).resolve().parents[2]/'docs/lab/langid/model.js').as_uri()
js=files[2].decode()+'''
const fs=require('node:fs');
const data=JSON.parse(fs.readFileSync(0,'utf8'));
const result=data.text.map(L);
import(process.argv[1]).then(({model,classify})=>{
  const rules=model(data.program);
  const browser=data.text.map(x=>{const s={};for(const _ of classify(rules,x,s)){}return s.result});
  process.stdout.write(JSON.stringify([result,browser]));
});
'''
res=sp.run(['node','--input-type=commonjs','-e',js,module],input=json.dumps({'text':[x[1] for x in rows],'program':files[2].decode()}),capture_output=True,text=True,check=True)
original,trace=json.loads(res.stdout)
assert len(set(labels))==20 and original==python==trace
assert hashlib.sha256(''.join(trace).encode()).hexdigest()=='ffa063d4d1477abea9b0f9aefbb9013873447e5ffc837c4ce19387bf0400a775'
right=collections.Counter(a for a,b in zip(labels,trace) if a==b)
print('Correct',sum(right.values()),'of',len(rows),'macro F1',sum(2*right[k]/(labels.count(k)+trace.count(k)) for k in set(labels))/20)
print('File bytes',*[len(x) for x in files[1:]],'without trailing LF',*[len(x.removesuffix(b"\n")) for x in files[1:]])
print('17-language correct',sum(a==b for a,b in zip(labels[:2068],trace)),'distinct strings',len(set(s for _,s in rows)))
