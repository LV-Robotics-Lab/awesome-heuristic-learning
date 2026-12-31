// Additional browser checks, independent of the app controls.
// 1. Run the original, unsuspended run_worker against the same environment.
// 2. Withhold the first frame in a separate diagnostic to test RGB causality.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const page=await browser.newPage();
  const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
  const here=new URL('pixel-integrity.html',site).href;
  await page.route(here,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Push-T</title>'}));
  await page.goto(here);
  const result=await page.evaluate(async()=>{
    const {install}=await import('./lab/pixel/runtime.js');
    const {createWorld}=await import('./lab/pixel/engine.js');
    const {py}=await install();
    const load=async src=>{
      const response=await fetch('./lab/pixel/'+src);
      if(!response.ok)throw Error(src);
      return response;
    };
    const world=await createWorld(await (await load('world.wasm')).arrayBuffer());
    const bridge=await (await load('evaluate.py')).text();
    const sensor=world.sensor.bind(world),step=world.step.bind(world);
    const rgb=new Uint8Array(301*96*96*3);
    let count=0,commands=[],withheld=false;
    world.sensor=()=>{
      const frame=sensor();
      rgb.set(frame,count);
      count+=frame.length;
      return withheld?new Uint8Array(frame.length).fill(255):frame;
    };
    world.step=(x,y)=>{
      const coverage=step(x,y);
      commands.push(x,y,coverage);
      return coverage;
    };
    py.globals.set('world',world);
    py.FS.writeFile('/pixel/evaluate.py',bridge);
    py.runPython(bridge,{filename:'/pixel/evaluate.py'});
    py.runPython(`
session = Session(world)
def untouched(seed):
    session.output = session.out / f"episodes_{seed}.jsonl"
    session.output.unlink(missing_ok=True)
    record, = evaluation.run_worker(("pusht", "/pixel/sim_tasks/push_t/policy", [seed], str(session.out), set()))
    session.output.unlink(missing_ok=True)
    if record["error"]:
        raise ValueError(record["error"])
    return record["steps"]

def interactive(seed):
    session.reset(seed)
    while (event := json.loads(session.advance()))["kind"] != "end":
        pass
    return event["issued"]

def first(seed):
    session.reset(seed)
    packet = json.loads(session.advance())
    assert packet["kind"] == "chunk"
    return json.dumps([packet["debug"]["skill"], packet["targets"][0]])
`);
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      v=>v.toString(16).padStart(2,'0')).join('');
    async function run(name,seed){
      commands=[];count=0;
      const steps=py.runPython(name+'('+seed+')');
      if(count!==(steps+1)*96*96*3||commands.length!==steps*3)throw Error('Missing frame or action');
      return [steps,await digest(rgb.subarray(0,count)),await digest(Float64Array.from(commands))];
    }
    const episodes=[];
    for(const seed of [1000,1001,1179,100019]){
      const base=await run('untouched',seed),paused=await run('interactive',seed);
      if(JSON.stringify(base)!==JSON.stringify(paused))throw Error('Suspension altered episode '+seed);
      episodes.push([seed,...base]);
    }
    function first(mask){
      count=0;commands=[];withheld=mask;
      const [skill,target]=JSON.parse(py.runPython('first(1001)'));
      if(commands.length||count!==96*96*3)throw Error('Expected one camera frame and no motion');
      return {state:[...world.state()],skill,target};
    }
    return {episodes,actual:first(false),white:first(true)};
  });
  assert.deepEqual(result.actual.state,result.white.state);
  assert.notDeepEqual(result.actual.target,result.white.target);
  assert.deepEqual(result.white.target,result.white.state.slice(0,2));
  console.log(JSON.stringify(result,null,2));
}finally{await browser.close()}
