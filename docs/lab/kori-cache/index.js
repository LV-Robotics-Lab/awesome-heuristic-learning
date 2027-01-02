import {view} from '../program-view/view.js';
import {project,guide} from './guide.js';
import {raw} from './trace.js';

const int=n=>n.toLocaleString('en-US'),pct=n=>(n*100).toFixed(1)+'%';
const fixed=n=>n===undefined?'—':n.toFixed(2);
const unsigned=n=>n<0?'—':'#'+n;
const limits=[500,1000,2000];
function card(cls,t){
  return '<section class="kc-card '+cls+'"><div class="kc-head"><b></b><output></output></div>'+
    '<div class="kc-rack"><canvas aria-hidden="true"></canvas></div>'+
    '<div class="kc-close" aria-hidden="true"><span></span><span></span><span></span></div>'+
    '<div class="kc-status"><strong></strong><span></span></div>'+
    '<div class="kc-total"><span>'+t('Misses','累计未命中')+'</span><b>0</b></div></section>';
}
function layout(t){
  return '<div class="kc-stage">'+
    '<div class="kc-stream"><b>Glimpse</b><span class="kc-count"></span>'+
    '<span class="kc-reads" aria-label="'+t('Latest requests','最近的访问')+'"></span></div>'+
    '<div class="kc-cards">'+card('kc-rule',t)+card('kc-arc',t)+'</div>'+
    '<div class="kc-explain"><span></span><b></b></div>'+
    '<div class="kc-tools"><button class="kc-next" disabled>'+t('Next eviction','下次淘汰')+' ↦</button>'+
    '<button class="kc-gap" disabled>'+t('Next split','不同结果')+' ↦</button>'+
    '<output class="kc-difference"></output></div></div>'+
    '<div class="kc-recover" hidden><span></span>'+
    '<a href="'+raw+'" target="_blank" rel="noopener">Glimpse · 5.2 KiB ↗</a>'+
    '<button class="kc-retry">'+t('Retry','重试')+'</button>'+
    '<label>'+t('Open trace-glimpse.trc.bin.gz','打开 trace-glimpse.trc.bin.gz')+
    '<input class="kc-file" type="file" accept=".gz"></label></div>';
}
// Store one snapshot every 64 reads. Reconstruct only the prefix up to the
// selected read, even after “Run to end”. Each grid cell is an actual slot.
function ledger(slots){
  const steps=[null],checkpoints=[new Int32Array(2*slots).fill(-1)];
  const live=checkpoints[0].slice();
  function update(v,f){
    v[f.slot]=f.x;v[slots+f.a.slot]=f.x;
  }
  function add(e){
    if(e.pos===1)steps[e.cycle]={x:e.x,a:e.a,misses:e.misses,slot:-1,evicted:-1};
    const f=steps[e.cycle];
    for(const k of ['slot','seen','before','hit','evicted','gap','base','credit','heat','rank','w','freq','short','repeat']){
      if(e[k]!==undefined)f[k]=e[k];
    }
    if(e.cycleEnd){
      update(live,f);
      if(!(e.cycle%64))checkpoints.push(live.slice());
    }
  }
  function get(e){
    const i=e.cycle-1,k=Math.floor(i/64),state=checkpoints[k].slice(),f=steps[i+1];
    for(let j=k*64+1;j<=i;j++)update(state,steps[j]);
    state[slots+f.a.slot]=f.x;
    if(e.cycleEnd)state[f.slot]=f.x;
    else if(e.pos>=6&&f.evicted>=0)state[f.slot]=-1;
    return {state,f};
  }
  return {add,get,steps};
}
function rack(el,t){
  const $=x=>el.querySelector(x),canvas=$('canvas'),z=canvas.getContext('2d');
  const cells=[...el.querySelectorAll('.kc-close span')];
  const size=$('.kc-head output'),title=$('.kc-head b'),mode=$('.kc-status strong'),message=$('.kc-status span'),count=$('.kc-total b');
  let current;
  function draw(){
    if(!current)return;
    const {v,slot,hit,full,evict,other}=current;
    const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);
    const width=Math.round(r.width*d),height=Math.round(r.height*d);
    const margin=4*d,w=width-2*margin,h=height-2*margin;
    if(w<1||h<1)return;
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    z.setTransform(1,0,0,1,0,0);z.clearRect(0,0,width,height);z.translate(margin,margin);
    const cols=Math.max(1,Math.round(Math.sqrt(v.length*w/h))),rows=Math.ceil(v.length/cols);
    const dx=w/cols,dy=h/rows,gap=Math.min(dx,dy)>7?2:1;
    let used=0;
    const color=hit?'#a1ebbf':evict&&!full?'#f87150':'#ffd293';
    for(let i=0;i<v.length;i++){
      const x=Math.round((i%cols)*dx),y=Math.round(Math.floor(i/cols)*dy);
      if(v[i]>=0)used++;
      z.fillStyle=i===slot?color:v[i]<0?'#303a36':other.has(v[i])?'#538376':'#a1ebbf';
      z.fillRect(x,y,Math.max(1,Math.round((i%cols+1)*dx)-x-gap),Math.max(1,Math.round((Math.floor(i/cols)+1)*dy)-y-gap));
    }
    if(slot>=0){
      const x=(slot%cols+.5)*dx,y=(Math.floor(slot/cols)+.5)*dy;
      z.strokeStyle=color;z.lineWidth=1.4*d;
      z.beginPath();z.arc(x,y,Math.max(5*d,dx*.85),0,Math.PI*2);z.stroke();
    }
    size.textContent=int(used)+' / '+int(v.length);
  }
  function paint(name,v,slot,hit,evicted,full,misses,other){
    const evict=evicted>=0;
    title.textContent=name;
    current={v,slot,hit,full,evict,other};draw();
    mode.textContent=hit===undefined?t('Look up','查找'):hit?t('Hit','命中'):t('Miss','未命中');
    el.dataset.status=hit===undefined?'':hit?'hit':'miss';
    message.textContent=evict?t('Out ','淘汰 ')+unsigned(evicted):hit?t('Keep','保留'):full?t('Fill','放入'):'';
    count.textContent=int(misses);
    const first=Math.max(0,Math.min(v.length-3,slot-1));
    cells.forEach((cell,i)=>{
      cell.textContent=unsigned(v[first+i]);
      cell.classList.toggle('kc-on',first+i===slot);
      cell.title=t('Slot ','槽位 ')+(first+i+1);
    });
  }
  return {draw,paint};
}
function bind({$,signal,t,start,check,forwardTo,onlinePicker}){
  const picker=onlinePicker('kori-cache');
  $('.kc-pick').replaceWith(picker);
  const slots=$('.kc-slots'),rule=$('.kc-rulepick'),recover=$('.kc-recover'),msg=$('.kc-recover span');
  const next=$('.kc-next'),gap=$('.kc-gap'),delta=$('.kc-difference');
  const info=$('.kc-explain span'),heat=$('.kc-explain b'),reads=$('.kc-reads');
  const left=rack($('.kc-rule'),t),right=rack($('.kc-arc'),t);
  const resize=new ResizeObserver(()=>{left.draw();right.draw()});
  resize.observe($('.kc-cards'));signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  const params=new URL(location.href).searchParams;
  slots.value=limits.includes(+params.get('cacheSlots'))?params.get('cacheSlots'):'1000';
  rule.value=params.get('cacheRule')==='blend'?'blend':'decay';
  const config=()=>({slots:Number(slots.value),rule:rule.value});
  let listing,files,book,prior=0;
  function change(){
    const url=new URL(location.href);
    url.searchParams.set('cacheSlots',slots.value);url.searchParams.set('cacheRule',rule.value);
    history.replaceState(history.state,'',url);start(config());
  }
  slots.onchange=rule.onchange=change;
  next.onclick=()=>{const from=prior;forwardTo(e=>e.cycle>from&&e.pos===6)};
  gap.onclick=()=>{const from=prior;forwardTo(e=>e.cycle>from&&e.cycleEnd&&book.steps[e.cycle].hit!==book.steps[e.cycle].a.hit)};
  function recoverView(ok,again=false){
    slots.disabled=rule.disabled=!ok;
    recover.hidden=ok;
    $('.kc-retry').disabled=$('.kc-file').disabled=false;
    msg.textContent=again?t('Could not verify the original Glimpse trace.','无法校验原版 Glimpse 数据。'):
      t('The trace host did not respond. Retry or open the original file locally.','未能连接数据源，请重试或在本地打开原文件。');
  }
  function retry(data){
    msg.textContent=t('Checking Glimpse…','校验数据中…');
    $('.kc-retry').disabled=$('.kc-file').disabled=true;check(data);
  }
  $('.kc-retry').onclick=()=>retry(null);
  $('.kc-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    if(file.size!==5369)return recoverView(false,true);
    try{retry(await file.arrayBuffer())}catch{recoverView(false,true)}
  };
  function paint(e,c){
    if(!e){prior=0;return}
    const {f,state}=book.get(e),cap=c.slots;
    const name=c.rule==='blend'?'Blend':'Decay',hot=c.rule==='blend'?13:10;
    prior=e.cycle;
    $('.kc-count').textContent=int(prior)+' / 6,015';
    reads.replaceChildren();
    for(let i=Math.max(1,prior-5);i<=prior;i++){
      const tile=document.createElement('span');tile.textContent=unsigned(book.steps[i].x);reads.append(tile);
    }
    const hit=e.pos>=3?f.hit:undefined,eviction=e.pos>=6?f.evicted:-1;
    const misses=f.misses+Number(!!e.cycleEnd&&!f.hit);
    left.paint(name,state.subarray(0,cap),e.pos<2||(!f.hit&&eviction<0&&!e.cycleEnd)?-1:f.slot,hit,eviction,e.cycleEnd,misses,new Set(state.subarray(cap)));
    right.paint('ARC',state.subarray(cap),f.a.slot,f.a.hit,f.a.evicted,true,f.a.misses,new Set(state.subarray(0,cap)));
    if(e.pos<3){
      info.textContent=t('One request goes to both caches.','同一个请求交给两边的缓存。');
    }else if(e.pos===6){
      info.textContent=t('Free the slot with the lowest score.','淘汰优先级最低的块。');
    }else if(e.pos===5){
      info.textContent=t('The data left, but its history survived.','数据已被淘汰，仍有历史可用。');
    }else if(e.pos>=hot){
      info.textContent=t('Heat ','热度 ')+fixed(f.base)+' + '+fixed(f.credit)+' → '+fixed(f.heat);
    }else{
      info.textContent=f.seen?t('Last read ','上次读取 ')+int(f.seen):t('No history for this block.','这个块没有历史记录。');
    }
    heat.textContent=c.rule==='blend'&&e.pos>=14?t('Decay share ','衰减项 ')+pct(f.w):
      e.pos>hot?t('Rank ','优先级 ')+fixed(f.rank):e.pos>=2?t('Old heat ','旧热度 ')+fixed(f.before):'';
    const diff=f.a.misses-(e.cycleEnd?misses:f.misses+Number(!f.a.hit));
    delta.textContent=!e.cycleEnd?t('Comparing…','计算中…'):diff===0?t('Tied','持平'):
      t(int(Math.abs(diff))+(diff>0?' fewer':' more')+(Math.abs(diff)===1?' miss':' misses'),
        (diff>0?'少 ':'多 ')+int(Math.abs(diff))+' 次未命中');
    delta.dataset.sign=Math.sign(diff);
    next.disabled=gap.disabled=!!e.last;
  }
  return {
    files(data){return files=data.raw},
    ready(data){recoverView(data.available);return data.available?config():null},
    report(ok){recoverView(ok,true);if(ok)start(config())},
    program(c){
      book=ledger(c.slots);
      listing=guide(t,c.rule==='blend',files);
      return {...listing,size:c.rule==='blend'?'Blend':'Decay'};
    },
    value:e=>e.pos===3?(e.hit?t('Hit','命中'):t('Miss','未命中')):e.value,
    statement:i=>listing.source[i-1],sourceLine:i=>listing.linenos[i-1],
    received:e=>book.add(e),paint
  };
}
export function mount(context){
  const t=context.tr;
  view(context,{id:'kori-cache',link:project+'v2.hpp',style:new URL('style.css',import.meta.url),
    worker:new URL('worker.js',import.meta.url),cycles:true,followFiles:true,cyclesPerFrame:12,delay:34,chunk:3500,seekChunk:800,showInitial:true,
    top:'<span class="kc-pick"></span><select class="kc-rulepick" disabled aria-label="'+t('Rule','规则')+'"><option value="decay">Decay</option><option value="blend">Blend</option></select>'+
      '<select class="kc-slots" disabled aria-label="'+t('Cache slots','缓存槽位数')+'">'+limits.map(n=>'<option value="'+n+'">'+int(n)+t(' slots',' 槽')+'</option>').join('')+'</select>',
    html:layout(t),loading:t('Checking 6,015 Glimpse reads…','校验 Glimpse 的 6,015 次访问…'),
    note:t('A miss requires a fetch. Each square holds one block. Bright green marks blocks only this cache kept. The ring follows the current request.',
      '未命中就要从外部存储读取。每格能放一个数据块，亮绿色代表仅这边保留的块，圆圈标记本次访问。'),
    traceNote:t('The browser runs JavaScript. Source lines refer to the original C++ rule. We run ARC first on the same request and show its result on the right.',
      '浏览器运行 JavaScript，行号指向原始 C++。同一请求先交给 ARC 计算，结果显示在右侧卡片。'),bind});
}
