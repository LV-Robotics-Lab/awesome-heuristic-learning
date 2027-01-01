// Offline structural check. Native --suite full writes plan.json before running.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {lookStarts} from '../../docs/lab/gerald/looks.js';
import {settings,slot,layoutsFor} from '../../docs/lab/gerald/trials.js';
import {order} from '../../docs/lab/gerald/plans.js';

const plan=JSON.parse(readFileSync(process.argv[2]));
assert.equal(plan.suite,'full');
const plain=gunzipSync(readFileSync(new URL('../../docs/lab/gerald/'+lookStarts.name,import.meta.url)));
assert.equal(plain.length,lookStarts.size);
assert.equal(createHash('sha256').update(plain).digest('hex'),lookStarts.sha);
const entries=JSON.parse(plain);
const ids=new Set();
for(const task of order){
  for(const name of ['orig','wide','plus','first','final','all','table']){
    const options=layoutsFor(task,name);
    const n=['orig','wide','plus'].includes(name)?500:['all','table'].includes(name)?200:100;
    assert.equal(options.length,n);
    for(const layout of options){
      assert.equal(slot(layout).task,task);
      ids.add(layout);
    }
  }
}
assert.equal(ids.size,10500);
assert.equal(plan.jobs.length,3000);
for(const row of plan.jobs){
  const {task,layout,revision,seed,surface}=row;
  const [name,key]=layout.split('-'),data=entries[name][key];
  assert.equal(data.length,5);
  assert.equal(data[0],seed);
  assert.equal(typeof data[0],'string');
  assert.deepEqual(data[4],row.look);
  assert.deepEqual(settings(new URLSearchParams({layout,revision})),{task,layout,revision,arm:surface});
  const controls=name==='all'?['all','table','other','original']:['original','table'];
  for(const arm of controls){
    assert.deepEqual(settings(new URLSearchParams({layout,arm,revision})),{task,layout,revision,arm});
  }
}
assert.deepEqual(settings(new URLSearchParams()),{task:'cube_turn',layout:1,revision:'small',arm:'original'});
assert.equal(settings(new URLSearchParams('arm=white')).revision,'masked');
assert.equal(settings(new URLSearchParams('layout=all-299')).revision,'adapt');
assert.equal(settings(new URLSearchParams('layout=all-570')).revision,'adapt');
console.log('Verified 10,500 unique starts and all 3,000 appearance bindings.');
