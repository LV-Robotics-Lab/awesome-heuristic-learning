// Run with Node, Playwright Core and Chrome. Use the 6.3 data.pt checkpoint.
import {createRequire} from 'node:module';
import {readFileSync,readSync,openSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [, , file, wasm, checkpoint, mode]=process.argv;
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const source=readFileSync(file,'utf8');
const prefix=Buffer.alloc(1272832);
const fd=openSync(checkpoint,'r');
try{assert.equal(readSync(fd,prefix),prefix.length)}finally{closeSync(fd)}
assert.equal(createHash('sha256').update(prefix).digest('hex'),'7dd536fa5b2dae2886eace5334bac2b22fce76e79afc5723d7e92c69cf571d10');
const e=(await WebAssembly.instantiate(readFileSync(wasm))).instance.exports;
new Uint8Array(e.memory.buffer,e.weights(),prefix.length).set(prefix);
e.unpack();
assert.equal(e.reset(480,480),1);
const data=new Uint8Array(e.memory.buffer,e.input(),480*480*3);
for(let y=0,p=0;y<480;y++)for(let x=0;x<480;x++){
  data[p++]=x/2;data[p++]=y/2;data[p++]=(x*y)%253;
}
function measure(k,side,count,stop){
  assert.equal(e.scale(k),count);
  assert.equal(e.assign(side,k,0,stop),1);
  return Array.from(new Uint8Array(e.memory.buffer,e.matches(k),stop*8));
}
const orig=measure(4,0,2025,1536),flip=measure(6,1,441,441);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer','--disable-background-networking','--disable-component-update','--no-first-run','--disable-sync','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const page=await browser.newPage({viewport:{width:720,height:700}});
  await page.route('**/*',route=>route.abort());
  for(const language of ['en','zh']){
    const report=await page.evaluate(async ({source,orig,flip,language})=>{
      const {display,pipeline}=await import(URL.createObjectURL(new Blob([source],{type:'text/javascript'})));
      document.body.style.margin='0';
      document.body.innerHTML='<main><canvas></canvas><output></output><div class="im-live"><span class="im-live-title"></span><span class="im-live-number"></span><span class="im-live-detail"></span><canvas width=300 height=198></canvas></div><div class="im-summary"></div><div class="im-ranks"></div><div class="im-truth"></div><div class="im-stages">'+'<span></span>'.repeat(6)+'</div></main>';
      const get=s=>document.querySelector(s);
      const root=get('main'),canvas=get('canvas'),out=get('output'),plot=get('.im-live canvas').getContext('2d');
      const t=(en,zh)=>language==='en'?en:zh;
      let word;
      const photo=display(canvas,out,t,id=>word=id),pipe=pipeline(root,t,photo,(...args)=>photo.show(...args));
      const data=new Uint8Array(480*480*3);
      for(let y=0,p=0;y<480;y++)for(let x=0;x<480;x++){
        data[p++]=x/2;data[p++]=y/2;data[p++]=(x*y)%253;
      }
      photo.setImage({data,width:480,height:480});
      const sample=()=>Array.from(plot.getImageData(78,27,1,1).data).slice(0,2);
      const point=(x,y)=>canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y}));
      const key=k=>canvas.dispatchEvent(new KeyboardEvent('keydown',{key:k}));
      const tests=[];
      let cols,step,side,words;
      function batch(s,n,size,stop,bytes){
        cols=size;step=1440/n;side=s;
        const data=new Uint8Array(bytes);
        words=new Int32Array(data.buffer);
        pipe.draw({line:5,side,n,done:stop,total:size*size,batch:{width:size,height:size,start:0,stop,data}});
      }
      function check(name,c,r){
        const expected=[Math.floor((c+(side?3.5:.5))*step/2),Math.floor((r+.5)*step/2)];
        const actual=sample(),wanted=words[2*(r*cols+c)+1];
        const ok=actual.every((x,i)=>Math.abs(x-expected[i])<=1)&&word===wanted;
        tests.push({name,ok,expected,actual,wanted,word,readout:out.textContent});
      }
      batch(0,144,45,1536,orig);
      check('automatic',22,17);
      photo.show('map',false);
      point(75,95);check('pointer',6,8);
      key('ArrowRight');check('keyboard',7,8);
      point(470,470);check('bounded',5,34);
      key('ArrowLeft');check('leave-unread',4,34);
      batch(1,72,21,441,flip);check('mirror-auto',10,10);
      photo.show('map',false);
      point(100,160);check('mirror-manual',3,6);
      photo.show('photo',false);photo.show('map',false);point(120,160);check('mirror-return',4,6);
      pipe.draw({line:6,field:new Float32Array(992).fill(.2)});
      const pooled=sample();
      photo.show('map',false);point(75,95);
      tests.push({name:'pool-intact',ok:sample().join()===pooled.join()&&word===new Int32Array(new Uint8Array(orig).buffer)[2*366+1]});
      return tests;
    },{source,orig,flip,language});
    const failed=report.filter(x=>!x.ok);
    console.log(language,report.length+' checks. Failing '+failed.map(x=>x.name).join(','));
    console.log(JSON.stringify(report.filter(x=>['pointer','mirror-manual'].includes(x.name))));
    if(mode==='--before')assert.ok(failed.some(x=>x.name==='pointer')&&failed.some(x=>x.name==='mirror-manual'));
    else assert.deepEqual(failed,[]);
  }
}finally{await browser.close()}
