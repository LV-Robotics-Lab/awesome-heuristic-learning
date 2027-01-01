// Only compact measurements and source references leave the scratch run.
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {join} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';

const [run,out]=process.argv.slice(2);
if(!run||!out)throw Error('node report.mjs <scratch> <results>');
const get=stem=>JSON.parse(readFileSync(join(run,stem+'.json')));
const sha=val=>createHash('sha256').update(JSON.stringify(val)).digest('hex');
const cell=v=>v==null?'':typeof v==='object'?cell(JSON.stringify(v)):
  /[",\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v);
const tick=(item,k)=>item.first[k]??'';
const plan=get('plan'),beforeGain=get('camera');
const pins=JSON.parse(readFileSync(new URL('./sources.json',import.meta.url)));
assert.equal(plan.commit,pins.rev);
const rows=[],traces={},differences=[],signedZeroOnly=[],totals={};
let env;
for(const item of plan.items){
  const {key,group,task,shift,seed,revision,known}=item;
  const n=get(key+'.native'),b=get(key+'.chrome');
  assert.deepEqual(n.meta,item);assert.deepEqual(b.meta,item);assert.equal(b.ref,sha(n));
  assert.equal(n.source,pins.sha256[{before:'before',after:'policy.py',idle:'base.py'}[revision]]);
  env??=b.env;assert.deepEqual(env,b.env);assert.equal(env.commit,plan.commit);
  const a=n.verdict,v=b.verdict;
  const original=known&&Object.keys(known).every(k=>same(a[k],known[k]));
  assert.equal(n.recorded_agrees,original);
  const fields=['passed','reason','ticks','images'];
  const agree=fields.every(k=>same(a[k],v[k]));
  // JSON serialization maps +0 and -0 to the same numeric value.
  const changed=[...new Set([...Object.keys(a),...Object.keys(v)])].filter(k=>!same(a[k],v[k]));
  const changes=changed.filter(k=>JSON.stringify(a[k])!==JSON.stringify(v[k]));
  if(changed.length&&!changes.length)signedZeroOnly.push(key);
  const pairs=Object.fromEntries(changes.map(k=>[k,[a[k],v[k]]]));
  if(changes.length)differences.push({key,native_then_browser:pairs});
  const stateKey=group+'/'+revision;
  const sum=totals[stateKey]??={runs:0,native_pass:0,browser_pass:0,agree:0,original:0,checked:0};
  sum.runs++;sum.native_pass+=+a.passed;sum.browser_pass+=+v.passed;sum.agree+=+agree;
  if(known){sum.checked++;sum.original+=+!!original}
  const row={
    group,task,shift:+shift,seed,revision,
    published_pass:known?.passed,published_reason:known?.reason,published_ticks:known?.ticks,
    published_images:known?.images,native_matches_published:original,
    native_pass:a.passed,browser_pass:v.passed,native_reason:a.reason,browser_reason:v.reason,
    native_ticks:a.ticks,browser_ticks:v.ticks,integrated_seconds:b.integrated/100,
    native_reads:a.images,browser_reads:v.images,agree,
    native_bud_lid:tick(n,'bud'),browser_bud_lid:tick(b,'bud'),
    native_left_lid:tick(n,'left'),browser_left_lid:tick(b,'left'),
    native_right_lid:tick(n,'right'),browser_right_lid:tick(b,'right'),
    native_push:tick(n,'push'),browser_push:tick(b,'push'),events_equal:same(n.first,b.first),
    rgb_paired:b.rgb.paired,rgb_exact:b.rgb.exact,mask_sets_exact:b.rgb.maskSets,rgb_changed_pixels:b.rgb.different,
    fixed_paired:b.fixed.paired,fixed_exact:b.fixed.exact,fixed_1e10:b.fixed.close,fixed_max:b.fixed.max,
    closed_paired:b.closed.paired,closed_exact:b.closed.exact,closed_1e10:b.closed.close,closed_max:b.closed.max,
    native_samples:n.states,paired_state_samples:b.position.paired,max_free_body_delta_mm:1000*b.maxCentre,
    exec_visits:b.visits,signed_zero_only:signedZeroOnly.includes(key),changed_fields:changes.join(' '),native_then_browser:changes.length?pairs:''
  };
  rows.push(row);
  if(shift&&(group==='examples'&&revision==='after'||seed===809)){
    traces[key]={source:n.source,reported:known,native:a,browser:v,
      native_input_sha256:n.frames,native_masks_sha256:n.masks,first:b.first,visits:b.visits,
      calls:b.calls,entries:b.entries,conditions:b.rows,first_yield:b.evidence};
  }
}
const total=key=>rows.reduce((n,r)=>n+Number(r[key]),0);
const largest=key=>Math.max(...rows.map(r=>r[key]));
const worst=key=>rows.filter(r=>r[key]===largest(key)).map(x=>[x.task,x.shift,x.seed,x.revision]);
assert.equal(beforeGain.frames,total('native_reads'));
const summary={
  commit:plan.commit,suite:plan.suite,native:plan.env,browser:env,totals,
  runs:rows.length,verdict_reason_ticks_and_reads:total('agree'),event_timing:total('events_equal'),
  before_gain:beforeGain,
  after_gain:{native:total('native_reads'),browser:total('browser_reads'),paired:total('rgb_paired'),
    exact:total('rgb_exact'),mask_sets_exact:total('mask_sets_exact'),changed_pixels:total('rgb_changed_pixels')},
  commands:{native:total('native_ticks'),browser:total('browser_ticks')},
  states:{native:total('native_samples'),paired:total('paired_state_samples'),
    max_free_body_delta_mm:largest('max_free_body_delta_mm'),worst:worst('max_free_body_delta_mm')},
  exec_visits:total('exec_visits'),numerically_equal_reports:rows.length-differences.length,signedZeroOnly,differences
};
for(const k of ['fixed','closed'])summary.commands[k]={paired:total(k+'_paired'),exact:total(k+'_exact'),
  within_1e_minus_10:total(k+'_1e10'),max_delta:largest(k+'_max')};
mkdirSync(out,{recursive:true});
for(const [name,data] of Object.entries({traces,summary}))
  writeFileSync(join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const cols=Object.keys(rows[0]);
writeFileSync(join(out,'comparison.csv'),[cols,...rows.map(r=>cols.map(c=>r[c]))]
  .map(r=>r.map(cell).join(',')).join('\n')+'\n');
console.log({...summary,differences:differences.length});
