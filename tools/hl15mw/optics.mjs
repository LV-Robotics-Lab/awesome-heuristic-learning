// Offline camera control. Both cameras see one MuJoCo state obtained with
// native inputs. These private commands and reference RGB stay outside docs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {engine} from '../../docs/lab/hl15mw/model.js';
import {Sawyer} from '../../docs/lab/hl15mw/world.js';
import {Camera,rasterizer} from '../../docs/lab/hl15mw/sensor.js';
import {orange} from '../../docs/lab/hl15mw/mask.js';

const [folder,path]=process.argv.slice(2);
assert.ok(folder&&path);
const read=async name=>new Uint8Array(readFileSync(new URL('../../docs/lab/hl15mw/'+name,import.meta.url))).buffer;
const bytes=file=>new Uint8Array(readFileSync(join(folder,file)));
const sha=data=>createHash('sha256').update(data).digest('hex');
const mj=await engine(undefined,read);
const maps=[await rasterizer(undefined,read),await rasterizer(undefined,read)];
const records=readFileSync(join(folder,'reference.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const table=[];
for(const record of records){
  const {task,index,kind,seed}=record;
  const input=bytes([task,kind,index].join('-')+'.f32');
  assert.equal(sha(input),record.native.action);
  const commands=new Float32Array(input.buffer);
  const world=new Sawyer(mj,task);
  world.reset(seed);
  // Separate modules keep vertex and index caches independent.
  const lenses=[new Camera(world,maps[0],'vertex'),new Camera(world,maps[1],'classic')];
  try{
    while(record.images.length){
      const {k,camera,sha:digest,reason}=record.images.shift();
      while(world.k<k){
        const j=4*world.k;
        world.control(commands.subarray(j,j+4));world.motion();world.grade();
      }
      assert.equal(world.k,k);
      const ref=bytes(digest+'.rgb');
      assert.equal(sha(ref),digest);
      const shots=lenses.map(c=>c.capture(camera));
      const check=shots.map(shot=>{
        assert.equal(shot.length,ref.length);
        let mae=0,changed=0;
        for(let i=0;i<ref.length;i++){
          const d=Math.abs(shot[i]-ref[i]);
          mae+=d;if(d)changed++;
        }
        return {mae:mae/ref.length,changed};
      });
      const areas=[ref,...shots].map(s=>task==='Basketball'&&camera===0?orange(s).map(o=>o.stats[0]).join(' '):'');
      table.push({task,group:kind,trial:index,seed,step:k,camera,reason,
        vertex_mae:check[0].mae,classic_mae:check[1].mae,
        vertex_diff_channels:check[0].changed,classic_diff_channels:check[1].changed,
        native_orange_px:areas[0],vertex_orange_px:areas[1],classic_orange_px:areas[2]});
    }
  }finally{
    for(const c of lenses)c.close();
    world.close();
  }
}
const fields=Object.keys(table[0]);
const csv=[fields.join(','),...table.map(r=>fields.map(k=>r[k]).join(','))];
writeFileSync(path,csv.join('\n')+'\n');
for(const task of [...new Set(table.map(r=>r.task)),'All']){
 const rows=table.filter(r=>task==='All'||r.task===task);
 const mean=key=>rows.reduce((s,v)=>s+v[key],0)/rows.length;
 const gains=rows.filter(r=>r.classic_mae<r.vertex_mae).length;
 console.log(task,rows.length,'vertex',mean('vertex_mae'),'classic',mean('classic_mae'),'lower MAE',gains);
}
