// Check only the 17 groups of initial parameters in the published 'drawn'
// fields. Calls kao.draw in both interpreters and never advances a simulator.
import {context} from '../context.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [site,walk,output]=process.argv.slice(2);
assert(site&&walk&&output,'node draws.mjs SITE native/walk report.json');
const pin=JSON.parse(readFileSync(new URL('./frozen.json',import.meta.url)));
const sha=x=>createHash('sha256').update(x).digest('hex');
function read(file){
  const bytes=readFileSync(join(walk,file));
  assert.equal(sha(bytes),pin.files[file],file);
  return bytes.toString('utf8');
}
for(const file of ['exam/kao.py','exam/go2.py'])read(file);
const fields={
  mocha:'foot_friction',zhiliang:'added_mass_kg',zhongxin:'com_shift_m',dianji:'motor_strength',
  zuni:'joint_damping',ganmoca:'joint_dry_friction_nm',lingwei:'joint_zero_error_rad',
  yanchi:'command_delay_s',zaosheng:'noise_level',gpian:'gyro_bias_radps',apian:'accel_bias_mps2',
  podu:'slope_deg',qifu:'bump_height_m',kaiju:'start_joint_offset_rad',chaoxiang:'start_heading_rad',
  tui:'shove_time_s_and_direction_rad',poxiang:'slope_direction_rad'
};
const seeds=[],expected=[],byTest={};
for(const test of ['main','push','topple','sensor_dead','sensor_blink','slip','official2','official5']){
  const raw=read('results/exam4/zou4_'+test+'.jsonl').trim().split('\n').map(JSON.parse);
  const offset=seeds.length;
  for(const {seed,drawn} of raw){
    if(test.startsWith('official')){assert(!drawn);continue}
    assert.deepEqual(Object.values(fields).sort(),Object.keys(drawn).sort());
    seeds.push(seed);expected.push(Object.values(fields).map(k=>drawn[k]));
  }
  byTest[test]={published:raw.length,drawn:seeds.length-offset};
}
assert.equal(seeds.length,2400);
// Round the same way as the original logging code at the end of kao2.ju.
const pySource=[
  'import kao, sys, json, numpy as np',
  'def published_values(text):',
  '    keys, seeds = json.loads(text)',
  '    rows = []',
  '    for seed in seeds:',
  '        p, _ = kao.draw(seed)',
  '        rows.append([round(p[key], 4) if isinstance(p[key], float) else np.round(p[key], 4).tolist() for key in keys])',
  '    return json.dumps(dict(rows=rows, numpy=np.__version__, python=sys.version.split()[0]), allow_nan=False)'
].join('\n');
const input=JSON.stringify([Object.keys(fields),seeds]);
const native=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-I','-B','-c',[
  'import sys','sys.path.insert(0,sys.argv[1])',pySource,'print(published_values(sys.stdin.read()))'
].join('\n'),resolve(walk,'exam')],{input,encoding:'utf8',maxBuffer:8*1024*1024}));
const {page,browser,origin,errors}=await context(site,'.');
try{
  await page.goto(origin+'/go2-test');
  const other=await page.evaluate(async([source,text])=>{
    const {init}=await import('/lab/go2/gerald/engine.js');
    const {runtime}=await import('/lab/jepa2265/source.js');
    let py;
    await init(new AbortController().signal,async packages=>py=await runtime(packages));
    py.runPython('load_modules(False)\n'+source);
    const run=py.globals.get('published_values');
    try{return JSON.parse(run(text))}finally{run.destroy()}
  },[pySource,input]);
  assert.deepEqual(errors,[]);
  const report={
    source:pin.revision,fields,byTest,
    check:'Initial parameters from kao.draw, rounded to four decimals as in Exam 4. No physical episodes ran in this check.',
    order:'Each row starts with the seed. Values follow the fields map, arrays flattened in joint order.',
    rows:seeds.length,scalars:expected.flat(2).length,chrome:browser.version()
  };
  for(const [kind,values] of Object.entries({published:{rows:expected},native,browser:other})){
    const {rows,...info}=values;
    assert.equal(rows.length,seeds.length);
    let matched=0;
    for(const [i,data] of rows.entries()){
      if(JSON.stringify(data)===JSON.stringify(expected[i]))matched++;
      else console.log('Different published draw',kind,seeds[i]);
    }
    report[kind]={...info,matched,sha256:sha(JSON.stringify(rows.map((r,i)=>[seeds[i],...r.flat()])))};
  }
  writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  console.log(report);
  assert.equal(report.native.matched,seeds.length);
  assert.equal(report.browser.matched,seeds.length);
}finally{await browser.close()}
