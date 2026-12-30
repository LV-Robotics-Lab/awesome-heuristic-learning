// Keep a measurable gap between the physical view, legend and metrics.
// Check the text rectangles too. CSS grids can fit even when text spills out.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
// HP_BROWSER can be a Chromium channel (e.g. chrome), webkit or firefox.
const pw=createRequire(import.meta.url)('playwright');
const channel=process.env.HP_BROWSER;
const other=channel==='webkit'||channel==='firefox';
const mobile=process.env.HP_TOUCH==='1';
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=other?await pw[channel].launch({headless:true}):
  await pw.chromium.launch({channel:channel||undefined,headless:true});
console.log(browser.browserType().name(),browser.version());
const main=[
  [1440,900],[1280,684],[1140,704],[1024,748],[912,760],[821,730],
  [820,780],[705,734],[560,779],[430,932],[375,810],[320,600]
];
const wide=[
  [1280,458],[1024,500],[938,432],[915,412],[880,548],[844,390],
  [821,375],[812,375],[745,370],[680,395],[667,375],[568,320]
];
function bounds({fluid,short}){
  const p=document.querySelector('.bench.mx');
  const failures=[];
  const one=s=>p.querySelector(s);
  const box=s=>one(s).getBoundingClientRect();
  const all=s=>Array.from(p.querySelectorAll(s),x=>x.getBoundingClientRect());
  const above=(a,b,key)=>{if(a.bottom>b.top+.5)failures.push(key)};
  const within=(a,b,key)=>{
    if(a.top+.5<b.top||a.bottom>b.bottom+.5||a.left+.5<b.left||a.right>b.right+.5)failures.push(key);
  };
  const sizes=['.mx-head','.mx-error','.mx-total','.stage-head','.measure','.tools',
    '.mx-kind','.mx-stage','.editor-head','.mx-pair','.mx-legend','.film-key','.film-picker','.mx-body'];
  for(const s of sizes)for(const e of p.querySelectorAll(s)){
    if(e.clientWidth&&e.scrollWidth>e.clientWidth+1)failures.push('width '+s);
    if(s!=='.mx-body'&&s!=='.mx-kind'&&e.clientHeight&&e.scrollHeight>e.clientHeight+1)failures.push('height '+s);
  }
  for(const item of p.querySelectorAll('.mx-error,.mx-total')){
    for(const child of item.children)within(child.getBoundingClientRect(),item.getBoundingClientRect(),'metric text');
  }
  const stage=box('.stage'),tools=box('.tools');
  if(p.classList.contains('expanded'))above(stage,tools,'controls over readings');
  if(short){
    if(tools.bottom>innerHeight+.5||tools.top<0)failures.push('playback controls');
    if(stage.right>box('.editor').left+.5)failures.push('columns');
    within(box('.enlarge'),tools,'exit');
  }
  const film=fluid==='film';
  const key=box(film?'.film-key':fluid==='mixing'?'.mx-legend':'.mx-key');
  let gap=Infinity;
  for(const c of all('canvas')){
    above(c,key,'canvas and legend');
    within(c,stage,'canvas');
    if(Math.min(c.width,c.height)<(film?41:98))failures.push('canvas size '+Math.min(c.width,c.height));
  }
  if(!film){
    const color=fluid==='mixing'?box('.mx-legend i'):key;
    for(const metric of all('.mx-error,.mx-total')){
      above(key,metric,'legend and readings');
      above(metric,box('.measure'),'readings and actions');
      gap=Math.min(gap,metric.top-color.bottom);
    }
  }else{
    for(const row of p.querySelectorAll('.mx-tank')){
      const head=row.querySelector('.mx-head').getBoundingClientRect();
      const canvas=row.querySelector('canvas').getBoundingClientRect();
      above(head,canvas,'jet readings');
      for(const readout of row.querySelectorAll('.mx-error,.mx-total')){
        within(readout.getBoundingClientRect(),head,'film metric');
        for(const child of readout.children)above(child.getBoundingClientRect(),canvas,'film text');
      }
    }
    above(key,box('.measure'),'jet legend');
  }
  within(box('.measure'),stage,'action');
  return {failures,gap};
}
try{
  const page=await browser.newPage({reducedMotion:'reduce',
    ...(mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})});
  const failed=[];
  page.on('pageerror',e=>failed.push(e.message));
  let count=0,min=Infinity;
  for(const lang of ['en','zh']){
    await page.goto(new URL('?lang='+lang+'&compare=99#flow',base).href,{waitUntil:'domcontentloaded'});
    const lab=page.locator('.bench.mx');
    await lab.locator('.toggle:enabled').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const check=async (list,fluid,short=false)=>{
      for(const [width,height] of list){
        await page.setViewportSize({width,height});
        const {failures,gap}=await page.evaluate(bounds,{fluid,short});
        if(failures.length)failed.push({lang,fluid,width,height,failures});
        if(fluid==='mixing')min=Math.min(min,gap);
        count++;
      }
    };
    await check(main,'mixing');
    await lab.locator('.enlarge').click();
    await check(main,'mixing');
    for(const fluid of ['mixing','film','sloshing','vortex']){
      if(fluid!=='mixing'){
        await lab.locator('.mx-kind').selectOption(fluid);
        await page.locator('.expanded[data-fluid="'+fluid+'"] .toggle:enabled').waitFor();
      }
      await check(wide,fluid,true);
      await check([[820,550],[650,560],[480,405],[375,530]],fluid);
    }
    await page.keyboard.press('Escape');
  }
  console.log(count,'layouts, minimum gap below the dye scale',min,'CSS px');
  console.log('failures',failed.length,failed.slice(0,5));
  assert.equal(failed.length,0);
  assert.ok(min>=8);
}finally{await browser.close()}
