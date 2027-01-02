const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1']});
try{
const p=await b.newPage();p.on('pageerror',e=>{throw e});
p.on('console',e=>{if(e.type()==='error')console.error(e.text())});
p.setDefaultTimeout(18000);
const find=q=>p.locator('.rv-bench '+q).first();
const click=q=>find(q).click();
const snap=async name=>{
  const node=p.locator('.rv-bench');
  const widths=await node.evaluate(n=>[document.documentElement,...n.querySelectorAll('.stage-head,.stage,.editor,.rv-main')].map(e=>e.scrollWidth-e.clientWidth));
  assert(widths.every(x=>x<=1),name+' horizontal overflow');
  console.log(name,'ok');
};
for(const w of [1360,345]){
  await p.setViewportSize({width:w,height:900});
  const url=new URL(process.argv[2]||'http://localhost:4322/');
  url.search='?lidarSeed=813701&lidarCourse=corridor_3box'+(w===345?'&lang=zh':'');
  url.hash='go2-lidar';
  await p.goto(url.href,{waitUntil:'domcontentloaded'});
  await p.waitForSelector('.go2-lidar[data-ready=true]');
  await find('.speed select').selectOption('4');
  await p.waitForFunction(()=>parseInt(document.querySelector('.rv-bench').dataset.frame)>1250);
  await click('.toggle');await snap('lidar'+w+'run');
  await click('.lidar-next');await p.waitForTimeout(500);await snap('lidar'+w+'scan');
  for(let i=0;i<9;i++)await click('.step');
  await snap('lidar'+w+'candidate');await click('.exec-button');await snap('lidar'+w+'calls');await click('.exec-button');
  await click('.rv-end');await p.waitForSelector('[data-done=true]');
  await snap('lidar'+w+'end');
  await click('.lidar-score');await snap('lidar'+w+'score');await click('.lidar-score');
  assert.equal(await find('.lidar-decision').getAttribute('data-result'),'ok');
  await find('.lidar-eye').selectOption('wide');await snap('lidar'+w+'wide');
  await find('.lidar-course').selectOption('clutter');await click('.rv-end');await p.waitForSelector('[data-done=true]');
  assert.equal(await find('.lidar-decision').getAttribute('data-result'),'fail');
  await click('.lidar-score');assert.equal(await p.locator('.lidar-card .miss').count(),1);await snap('lidar'+w+'failure');
  await find('.lidar-seed').selectOption('813703');await click('.rv-end');await p.waitForSelector('[data-done=true]');
  assert.equal(await find('.lidar-decision').getAttribute('data-result'),'ok');
  await click('[data-version=raw]');await snap('lidar'+w+'raw');
}
}finally{await b.close()}})();
