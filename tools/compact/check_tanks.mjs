// The browser receives only the notebook text. Compare reference outputs in Node.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const [reference,url] = process.argv.slice(2);
const text = readFileSync(new URL('../../docs/media/sources/small_ctsubnet.ipynb.txt',import.meta.url),'utf8');
const b = readFileSync(reference);
const expected = new Float64Array(b.buffer,b.byteOffset,b.length/8);

async function simulate({base,text}){
  const model = await import(new URL('engine.js?v=paths',base).href);
  const {uVal,yVal} = await import(new URL('measurements.js',base).href);
  const {encoded,P} = await model.parseNotebook(text);
  const state = model.fromProgram(encoded);
  const rows = [...uVal,...yVal,...P];
  while(state.k<1024){
    const index = state.k;
    const slopes = Array.from(model.step(state)).flatMap(ev=>ev.slope||[]);
    rows.push(...state.readoutX,state.predicted[index],...slopes,...state.x,model.rmse(state));
  }
  return rows;
}

function verify(rows,name){
  assert.equal(rows.length,expected.length);
  const offset = 2*1024+40;
  let errors = 0, maximum = 0;
  for(let i=0;i<rows.length;i++){
    if(rows[i]===expected[i])continue;
    if(i<offset)assert.fail('The data or decoded coefficient differs at '+i);
    errors++;
    maximum=Math.max(maximum,Math.abs(rows[i]-expected[i]));
  }
  console.log(name,'974 rows, 3,896 derivatives, 974 running RMSE values', {errors,maximum});
  assert.equal(errors,0);
}

verify(await simulate({base:new URL('../../docs/lab/tanks/',import.meta.url).href,text}),'Node');
if(url){
  const {chromium} = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({channel:process.env.HP_BROWSER||undefined});
  try {
    const page = await browser.newPage();
    const base = new URL('lab/tanks/',url).href;
    await page.goto(base+'measurements.js');
    verify(await page.evaluate(simulate,{base,text}),'Chromium');
  } finally {await browser.close()}
}
