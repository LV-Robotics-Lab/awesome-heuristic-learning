import {rules,stream,capacity,start,seek,step} from './engine.js';

const style = `
.hp-pack {display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;height:100%;box-sizing:border-box;padding:15px 15px 12px;background:#171917;color:#f3f2ef}
.hp-pack canvas {display:block;flex:1 1 0;min-height:0;width:100%}
.hp-pack .pack-bar {display:flex;align-items:center;gap:11px}
.hp-pack input {flex:1 1 40px;min-width:20px;accent-color:#ff6035;cursor:pointer;margin:0}
.hp-pack button {padding:7px 10px;border-radius:6px;color:#f5f4f1;background:#262a27;border:1px solid #555954;font:500 13px/1.2 Geist,system-ui,sans-serif;white-space:nowrap;cursor:pointer}
.hp-pack button:hover {background:#3a3d39}
.hp-pack a {font:500 12px/1.2 Geist,system-ui,sans-serif;color:#bbc1bc;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#666b65}
.hp-pack a:hover {color:#fff}
`;

const warm='#ff6035', pale='#f1f3ef', muted='#b0b5af', grid='#41453f';
function paint(canvas,s,tr) {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if (w<60||h<120) return;
  const scale=Math.min(3,Math.max(2,devicePixelRatio));
  canvas.width=Math.round(w*scale);
  canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const compact=w<425;
  const fs=compact?11:13;
  const label=(text,x,y,color=muted,align='left',size=fs,mono=false)=>{
    ctx.font='500 '+size+'px '+(mono?'ui-monospace,Menlo,monospace':'Geist,system-ui,sans-serif');
    ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(text,x,y);
  };
  const rect=(x,y,width,height,fill,r=0,border=null)=>{
    ctx.beginPath();ctx.roundRect(x,y,width,height,r);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(border){ctx.strokeStyle=border;ctx.stroke()}
  };
  const x=stream[s.input], j=s.selected;
  const show=j??Math.max(0,s.bins-1);
  const gap=compact?6:10;
  const visible=Math.max(4,Math.min(9,Math.floor((w-30)/(compact?46:55))));
  const cell=(w-36)/visible, bw=cell-gap;
  const left=Math.max(0,Math.min(show-Math.floor(visible/2),s.bins+1-visible));
  const cardY=compact?25:29;
  const cardH=compact?30:36;
  label(s.placed?tr('Placed','已放入'):tr('Incoming','当前物品'),0,9,pale);
  label(tr('Bin capacity ','箱子容量 ')+capacity,w-1,9,muted,'right');
  const cards=Math.max(4,Math.floor(w/(compact?48:58)));
  const cardWidth=(w-(cards-1)*gap)/cards;
  for(let k=0;k<cards;k++){
    const i=s.input+k,left=k*(cardWidth+gap);
    if(i>=stream.length)break;
    rect(left,cardY,cardWidth,cardH,k?'#30332f':warm,5);
    label(stream[i],left+cardWidth/2,cardY+cardH/2,k?muted:'#191b18','center',compact?14:17,true);
  }
  const top=cardY+cardH+34;
  const floor=h-50;
  const y=units=>floor-(floor-top)*units/capacity;
  for(const tick of [0,75,150]){
    label(tick,25,y(tick),muted,'right',fs-1,true);
    rect(31,y(tick),w-31,1,grid);
  }
  for(let k=0;k<visible;k++){
    const n=left+k, x0=36+k*cell+gap*.5, xc=x0+bw*.5;
    const chosen=n===j, eligible= s.ranked?.[n]!=null;
    const stroke=chosen?warm:eligible?'#7c847c':'#535852';
    label('#'+n,xc,top-15,chosen?warm:muted,'center',fs,true);
    rect(x0,top,bw,floor-top,'#202420',3,stroke);
    let used=0;
    const stack=s.items[n];
    for(let a=0;a<stack.length;a++){
      const size=stack[a],upper=y(used+size),lower=y(used);
      const active=chosen&&s.placed&&a===stack.length-1;
      rect(x0+1.5,upper+1,bw-3,Math.max(1,lower-upper-2),active?warm:(a%2?'#a8b6b2':'#e2e6e1'),2);
      if(lower-upper>fs+1)label(size,xc,(upper+lower)/2,'#151714','center',fs,true);
      used+=size;
    }
    if(chosen&&!s.placed){
      const upper=y(used+x),lower=y(used);
      ctx.setLineDash([3,2]);
      rect(x0+2,upper+1,bw-4,Math.max(1,lower-upper-2),'#482a1f',2,warm);
      ctx.setLineDash([]);
      if(lower-upper>fs)label(x,xc,(upper+lower)/2,warm,'center',fs,true);
    }
    const value=s.ranked?.[n];
    label(value==null?'—':value.toFixed(value>=10?1:2),xc,floor+17,chosen?warm:eligible?pale:'#737970','center',fs-1,true);
  }
  label(tr('Score','分数'),0,floor+17,muted,'left',fs-1);
  // The miniature strip shows every used bin, even at the end of the run.
  const span=Math.max(visible,s.bins+1),pitch=(w-2)/span;
  rect(0,h-17,w,16,'#242723',2);
  for(let i=0;i<s.bins;i++){
    const rh=13*(1-s.free[i]/capacity);
    rect(1+i*pitch,h-2-rh,Math.max(.8,pitch-Math.min(2,pitch*.15)),rh,i===j?warm:'#8c9990');
  }
  rect(1+left*pitch,h-17,visible*pitch,16,'#ff603513',1,'#ff8358');
}

export async function load({view,zh,signal,restart,id}) {
  signal?.throwIfAborted();
  const tr=(en,cn)=>zh?cn:en;
  const root=document.createElement('section');
  root.className='hp-pack';
  root.innerHTML='<style>'+style+'</style><canvas role="img"></canvas>'+
    '<div class="pack-bar"><a rel="noopener" target="_blank" href="'+rules.funsearch.source+'">OR3 · u500_00</a>'+
    '<input type="range" min="0" max="'+stream.length+'" value="0" aria-label="'+tr('Seek to item','跳转至物品')+'">'+
    '<button type="button">'+tr('Run to end','算至末尾')+'</button></div>';
  view.replaceChildren(root);
  const canvas=root.querySelector('canvas'),slider=root.querySelector('input');
  let s=start(id),drawn=-1;
  const time=()=>tr('Item ','物品 ')+(s.input+1)+' / '+stream.length;
  const readout=()=>[
    [tr('Bins used','已用箱数'),String(s.bins)],
    [tr('Fill','装填率'),s.bins?(100*s.total/(s.bins*capacity)).toFixed(1)+'%':'—'],
  ];
  function draw(){
    if(s.revision===drawn)return;
    drawn=s.revision;
    slider.value=s.count;
    const state=readout();
    canvas.setAttribute('aria-label',[time(),...state.map(x=>x.join(' '))].join(', '));
    paint(canvas,s,tr);
  }
  function jump(n){
    s=seek(id,n);
    drawn=-1;
    restart();
    draw();
  }
  slider.oninput=()=>jump(Number(slider.value));
  root.querySelector('button').onclick=()=>jump(stream.length);
  const observer=new ResizeObserver(()=>{drawn=-1;draw()});
  observer.observe(canvas);
  draw();
  return {
    ...rules[id],dt:.72,draw,readout,time,
    reset(){s=start(id);drawn=-1},
    *tick(){return yield* step(s)},
    destroy(){observer.disconnect();root.remove()},
  };
}
