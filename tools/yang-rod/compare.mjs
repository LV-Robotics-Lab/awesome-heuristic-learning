// Run from the maintained tree. All inputs, modules and assertions are local.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir,platform,arch} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {evaluate} from './evaluate.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const docs=new URL('../../docs/lab/yang-rod/',import.meta.url);
const metrics=JSON.parse(readFileSync(join(dir,'metrics.json')));
const temp=mkdtempSync(join(tmpdir(),'rod-check-'));
const oracle=join(temp,'reference.f64');
const local='http://127.0.0.1/';
let browser;
const save=(name,value)=>writeFileSync(join(dir,name),value);
const csv=(file,fields,rows)=>{
  const head=fields.split(' ');
  const data=rows.map(row=>head.map(key=>{
    assert.ok(Object.hasOwn(row,key),key);
    const cell=String(row[key]);
    assert.ok(!/[,\r\n]/.test(cell));
    return cell;
  }).join(','));
  save(file,[head.join(','),...data,''].join('\n'));
};
try{
  const result=execFileSync(process.env.PYTHON||'python3',['-B','-s',join(dir,'verify.py'),'--oracle',oracle],{
    env:{...process.env,OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OMP_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'},
  });
  const python=JSON.parse(result).python;
  const node=await evaluate({metrics,base:docs.href,oracleURL:pathToFileURL(oracle).href});
  console.log('Node',process.version,node.fixed,node.custom);
  browser=await chromium.launch({channel:process.env.ROD_BROWSER||'chrome',headless:true,
    args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking']});
  const context=await browser.newContext({serviceWorkers:'block'});
  // Serve just the release modules, measurement extract and numeric oracle
  // to an empty document. ui.mjs separately opens the entire gallery.
  const allow=new Set(['data.js','experiment.js','solver.js','fit.js','aluminum.bin']);
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url===local)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Rod check</title>'});
    if(url===local+'reference.f64')return route.fulfill({path:oracle,contentType:'application/octet-stream'});
    const id=url.slice(local.length);
    if(!url.startsWith(local)||!allow.has(id))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL(id,docs)),
      contentType:id.endsWith('.js')?'text/javascript':'application/octet-stream'});
  });
  const page=await context.newPage();
  await page.goto(local);
  const chrome=await page.evaluate(evaluate,{metrics,base:local,oracleURL:local+'reference.f64'});
  const version=browser.version();
  await browser.close();browser=null;
  console.log('Chrome',version,chrome.fixed,chrome.custom);
  const rows=node.rows.map((a,i)=>{
    const b=chrome.rows[i];
    for(const key of ['law','split','trial','hz','changed','k','loss','points','native'])assert.equal(a[key],b[key]);
    return {...a,node_rmse:a.solver,chrome_rmse:b.solver,node_max_abs:a.worst,chrome_max_abs:b.worst,
      node_peak_sample:a.sample,node_peak_TC:a.probe,chrome_peak_sample:b.sample,chrome_peak_TC:b.probe};
  });
  csv('results.csv','hz changed law split trial k loss points native node_rmse chrome_rmse node_max_abs chrome_max_abs node_peak_sample node_peak_TC chrome_peak_sample chrome_peak_TC',rows);
  const fits=['node','chrome'].flatMap(runtime=>(runtime==='node'?node:chrome).fitted.map(r=>({...r,runtime})));
  csv('refits.csv','runtime hz search law k loss evaluations atLimit training held',fits);
  const output={scope:'Independent reconstruction with the two observed endpoints at each interval',
    versions:{python,node:process.version,chrome:version,host:platform()+' '+arch()},tests:node.boundaryTests,
    coverage:{fixed:node.fixed,manual:node.custom,per_runtime:true},peaks:{},holdout:[]};
  for(const changed of [false,true]){
    const filter=rows.filter(row=>row.changed===changed);
    output.peaks[changed?'manual':'fixed']={
      node:Math.max(...filter.map(r=>r.node_max_abs)),chrome:Math.max(...filter.map(r=>r.chrome_max_abs))};
  }
  for(const hz of [5,1]){
    for(const law of ['none','proportional','constant']){
      const select=rows.filter(r=>r.hz===hz&&!r.changed&&r.law===law&&r.split==='test');
      const rms=key=>Math.sqrt(select.reduce((s,r)=>s+r[key]**2,0)/select.length);
      assert.equal(select.length,3);
      output.holdout.push({hz,law,points:select.reduce((s,r)=>s+r.points,0),python:rms('native'),node:rms('node_rmse'),chrome:rms('chrome_rmse')});
    }
  }
  output.lastMinuteTC3=chrome.examples;
  save('runtime.json',JSON.stringify(output,null,2)+'\n');
  console.log(output.peaks);
}finally{
  await browser?.close();
  rmSync(temp,{recursive:true,force:true});
}
