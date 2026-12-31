// Run from a clean checkout served by tools/preview.mjs. Only the reviewed
// classifier and the two pinned IDX files can influence prediction.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const [base,output,n='20800']=process.argv.slice(2);
if(!output||!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Usage: browser.mjs http://127.0.0.1:4292/ /tmp/check.json [count]');
const native=JSON.parse(await readFile(new URL('./native.json',import.meta.url)));
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('verified '))console.log(m.text().slice(0,230))});
  await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
  const file=name=>new URL('lab/emnist/'+name,base).href;
  await page.goto(file('expanded.py'));
  const out=await page.evaluate(async({url,count})=>{
    const {install}=await import(url+'engine.js'),{letters}=await import(url+'data.js');
    const signal=AbortSignal.timeout(60000);
    const [{py,info},dataset]=await Promise.all([install(signal),letters(signal)]);
    if(!info.raw)throw Error('Original post unavailable');
    py.globals.set('idx_bytes',dataset.images);
    py.globals.set('lbl_bytes',dataset.labels);
    py.runPython(`
images = np.frombuffer(idx_bytes.to_py(), dtype=np.uint8).reshape(-1,28,28)
truth = np.frombuffer(lbl_bytes.to_py(), dtype=np.uint8) - 1
original = compile(posted, "post.py", "exec")
other = install("", expanded, data_codes)
env = {}
unadjusted = {}
observed = {}
def evaluate(a, b, transpose):
    tag = "upright" if transpose else "stored"
    pred, ix, wasm = observed.setdefault(tag, (bytearray(), bytearray(), bytearray()))
    for j in range(a, b):
        x = (images[j].T if transpose else images[j]).astype(np.float64)
        env["X"] = x
        exec(original, env)
        actual = env["p"]
        unadjusted["X"] = x
        columns = np.c_
        try:
            np.c_ = original_columns
            exec(original, unadjusted)
        finally:
            np.c_ = columns
        wasm.append(int(unadjusted["p"]))
        v = list(current.run(x))
        local = list(other.run(x))
        assert len(v) == len(local) == 24
        assert v[-1][1] == actual == local[-1][1]
        assert v[-2][1] == local[-2][1]
        assert np.array_equal(v[-3][1], local[-3][1]) and np.isfinite(v[-3][1]).all()
        ix.append(int(v[-2][1]))
        pred.append(int(actual))
def totals():
    d = dict(python=sys.version.split()[0], numpy=np.__version__)
    for tag, (pred, ix, wasm) in observed.items():
        correct = int(np.sum(np.frombuffer(pred, np.uint8) == truth[:len(pred)]))
        d[tag] = dict(images=len(pred), correct=correct, defaultInteger=str(np.dtype(int)),
                      defaultCorrect=int(np.sum(np.frombuffer(wasm, np.uint8) == truth[:len(wasm)])),
                      defaultSha=hashlib.sha256(wasm).hexdigest(), stops=len(pred)*24,
                      prediction_sha256=hashlib.sha256(pred).hexdigest(),
                      winners_sha256=hashlib.sha256(ix).hexdigest())
    return json.dumps(d)
`);
    const evaluate=py.globals.get('evaluate');
    for(const tr of [true,false]){
      for(let i=0;i<count;i+=200){
        evaluate(i,Math.min(count,i+200),tr);
        if(i%2000===0)console.log('verified '+tr+' '+Math.min(count,i+200));
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    evaluate.destroy();return JSON.parse(py.runPython('totals()'));
  },{url:file(''),count:Number(n)});
  if(n==='20800'){
    for(const key of ['upright','stored'])for(const field of ['images','correct','prediction_sha256','winners_sha256'])
      assert.equal(out[key][field],native[key][field],key+' '+field);
  }
  out.chromium=browser.version();
  await writeFile(output,JSON.stringify(out,null,2)+'\n');
  console.log(out);
}finally{await browser.close()}
