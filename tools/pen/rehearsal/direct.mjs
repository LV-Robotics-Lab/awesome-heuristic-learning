// Countercheck the suspended Python with a plain CPython run_path on the
// original bytes. Only one six-number observation crosses into each call.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,file,results,limit='']=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!file||!results)
  throw Error('node direct.mjs http://127.0.0.1:8000/ /path/to/365b.py chrome.jsonl [seed,seed]');
const samples=readFileSync(results,'utf8').split('\n').filter(Boolean).map(JSON.parse)
  .filter(row=>(!row.variant||row.variant==='ours')&&(!limit||limit.split(',').includes(String(row.seed))));
if(!samples.length)throw Error('No observations');
const code=readFileSync(file);
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-first-run','--disable-background-networking']});
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base+'plain.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Plain source</title>'});
    if(url===base+'media/sources/365b.py.txt')return r.fulfill({contentType:'text/plain',body:code});
    return url.startsWith(base)?r.continue():r.abort();
  });
  const check=String.raw`
# This fresh namespace imports the two untouched upstream Python files.
# Its plant still uses the same MuJoCo Wasm adapter. Record returns only.
plain = runpy.run_path(str(SOURCE))
mon = sys.monitoring
tool = mon.PROFILER_ID
chooser = plain['choose'].__code__
tester = plain['test'].__code__
trace = []
selection = []


def returned(code, offset, val):
    if code is chooser:
        selection.extend(val)
    elif code is tester:
        frame = sys._getframe(1).f_locals
        d = frame["d"]
        trace.append([bool(val), round(50 * d.time), frame["total"], *d.qpos[22:25]])


def direct(payload):
    events.clear()
    trace.clear()
    selection.clear()
    plain["plant"].cache_clear()
    mon.use_tool_id(tool, "plain source check")
    try:
        mon.register_callback(tool, mon.events.PY_RETURN, returned)
        for code in (chooser, tester):
            mon.set_local_events(tool, code, mon.events.PY_RETURN)
        intro, loop = plain["play"](list(np.asarray(json.loads(payload))))
    finally:
        for code in (chooser, tester):
            mon.set_local_events(tool, code, 0)
        mon.register_callback(tool, mon.events.PY_RETURN, None)
        mon.free_tool_id(tool)
    data = np.asarray(intro + loop, dtype="<f8")
    return json.dumps([list(data.shape), len(intro), hashlib.sha256(data.tobytes()).hexdigest(),
                       selection, trace], allow_nan=False)


direct
`;
  await page.goto(base+'plain.html');
  const version=await page.evaluate(async text=>{
    const {runtime}=await import('./lab/jepa2265/source.js');
    const {prepare}=await import('./lab/pen/rehearsal/source.js');
    const {sceneBytes}=await import('./lab/pen/index.js');
    const {solver,world}=await import('./lab/vendor/mj315/index.js?v=contacts');
    const signal=new AbortController().signal;
    const [py,engine,mjb]=await Promise.all([runtime(),solver(signal),sceneBytes(signal,false)]);
    const model=world(engine,mjb);
    const adapter=await prepare(signal,true,()=>py);
    const program=adapter.attach(model,mjb);
    const run=py.runPython(text);
    window.plain=observation=>JSON.parse(run(JSON.stringify(observation)));
    window.dispose=()=>{run.destroy();program.close();model.model.delete()};
    return program.version;
  },check);
  const report={chrome:browser.version(),version,source:'rehearse.py',input:samples[0].variant?'browser':'native',
    cases:samples.length,tests:0,targets:0,decisions:[],commands:[],trialOutcomes:[],maxSumDelta:0,maxXYZDelta:0};
  for(const [i,r] of samples.entries()){
    const row=r.ours??r;
    const [shape,intro,hash,[choice,count],trace]=await page.evaluate(eye=>window.plain(eye),row.eye);
    if(choice!==row.choice||count!==row.count||trace.length!==row.tests.length)report.decisions.push(r.seed);
    if(hash!==row.commands||intro!==row.intro||shape.toString()!==row.shape.toString())report.commands.push(r.seed);
    for(const [j,[ok,ticks,sum,...xyz]] of trace.entries()){
      const a=row.tests[j];
      const [x,y,z]=xyz;
      const reason=ok?'ok':z<.10?'drop':!(sum < -1.27)?'spin':!(Math.abs(y)<.045)?'y':
        !(Math.abs(x+.105)<.047)?'x':'z';
      if(!a||reason!==a[0]||ticks!==a[1]){report.trialOutcomes.push(r.seed);break}
      if(Math.abs(a[2]-sum)>report.maxSumDelta){
        report.maxSumDelta=Math.abs(a[2]-sum);
        report.sumAt={seed:r.seed,test:j+1,reason,reference:a[2],plain:sum};
      }
      for(let k=0;k<3;k++){
        const delta=Math.abs(xyz[k]-a[3+k]);
        if(delta>report.maxXYZDelta){
          report.maxXYZDelta=delta;
          report.xyzAt={seed:r.seed,test:j+1,reason,axis:'xyz'[k],reference:a[3+k],plain:xyz[k]};
        }
      }
    }
    report.tests+=trace.length;report.targets+=shape[0]*shape[1];
    if(i===0||(i+1)%64===0)console.error('Plain source',i+1,report.tests);
  }
  await page.evaluate(()=>window.dispose());
  console.log(JSON.stringify(report,null,2));
  if(report.input==='browser'&&(report.decisions.length||report.commands.length||report.trialOutcomes.length||
    report.maxSumDelta||report.maxXYZDelta))process.exitCode=1;
}finally{await browser.close()}
