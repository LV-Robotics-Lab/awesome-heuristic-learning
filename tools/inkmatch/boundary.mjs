// Split the score comparison at geometric checkpoints. Only this temporary
// worker receives intermediate arrays, never the page or its tests of accuracy.
import {launch,worker} from './server.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const [root,runs,results]=process.argv.slice(2);
if(!root||!runs)throw Error('Pass the work directory and browser.ndjson');
const records=readFileSync(runs,'utf8').trim().split('\n').map(row=>JSON.parse(row));
const archive=JSON.parse(readFileSync(results||new URL('./results.json',import.meta.url),'utf8'));

async function inspect(base,suite,episodes){
  const {open}=await import(base+'/lab/inkmatch/engine.js');
  const {keys,py,ensure}=await open(new AbortController().signal);
  const data=async file=>{
    const r=await fetch(base+'/test/'+file);
    if(!r.ok)throw Error(file+' '+r.status);
    return r;
  };
  const name=await ensure(suite);
  py.runPython(await (await data('anchors.py')).text(),{filename:'anchors.py'});
  const site=py.globals.get('site_report'),score=py.globals.get('probe_scores');
  const sites=[],cross=[],powers=[];
  if(suite==='fresh'){
    const released=await (await data('powers.json')).json();
    const local=JSON.parse(py.runPython('json.dumps(powers())'));
    for(const [i,row] of local.entries())for(const j of [0,1]){
      if(row[j]===released[i][j])continue;
      const exponent=[.55,.45][j];
      const doubleRounded=Math.fround(Math.pow(i+1,Math.fround(exponent)));
      powers.push({span:i+1,exponent,native:released[i][j],chrome:row[j],doubleRounded});
    }
  }
  for(const [i,row] of keys[suite].entries()){
    const file=suite+'-'+i;
    const read=async suffix=>new Uint8Array(await (await data(file+suffix+'.npz')).arrayBuffer());
    sites.push(JSON.parse(site(name,JSON.stringify(row),await read('-sites'))));
    if(episodes.includes(i+1)){
      const output=JSON.parse(score(await read('')));
      cross.push({episode:i+1,...output});
    }
    if(!i||(i+1)%20===0||i+1===keys[suite].length)postMessage({progress:suite+' '+(i+1)+'/'+keys[suite].length});
  }
  return {sites,cross,powers};
}

await launch(root,async(page,base,browser)=>{
  page.on('console',m=>{if(m.type()==='log')console.error(m.text())});
  await page.goto(base+'/empty');
  const output={browser,metrics:['Pocket','Full','Lite'],splits:{}};
  for(const [suite,report] of Object.entries(archive.suites)){
    const check=new Set([1]);
    for(const metric of ['pocket','full','lite']){
      const d=report[metric].chrome_vs_native;
      check.add(d.worst[0]);
      for(const [i] of d.changed_top)check.add(i);
      for(const [i] of d.changed_flags||[])check.add(i);
    }
    const {sites,cross,powers}=await worker(page,base,inspect,suite,Array.from(check));
    if(suite==='fresh')output.changedPowers=powers;
    const fresh=records.filter(row=>row.suite===suite);
    assert.equal(fresh.length,sites.length);
    assert.equal(cross.length,check.size);
    const totals={};
    for(const [i,row] of sites.entries()){
      assert.equal(row.changed_positions,fresh[i].points_changed);
      for(const [key,v] of Object.entries(row))
        totals[key]=key.startsWith('max_')?Math.max(totals[key]||0,v):(totals[key]||0)+v;
    }
    output.splits[suite]={sampling:totals,diagnostic:cross};
  }
  console.log(JSON.stringify(output,null,2));
});
