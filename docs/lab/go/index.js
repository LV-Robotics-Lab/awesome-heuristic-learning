import {referenceFile} from '../reference.js';
import {limit,lines,start,step,vertex} from './engine.js?v=weights';

const source='https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/6.2/start/solution.h';
const css=`
.hp-go {display:flex;flex-direction:column;gap:8px;width:100%;height:100%;padding:8px 12px 12px;box-sizing:border-box;background:#171917;color:#f0f1ed}
.hp-go canvas {flex:1 1 0;min-height:0;display:block;width:100%}
.hp-go .go-controls {display:flex;align-items:center;justify-content:center;gap:6px;font:500 13px Geist,system-ui,sans-serif;color:#c4cac5}
.hp-go .go-controls span{margin-right:4px}
.hp-go .go-controls button {min-width:32px;height:28px;color:#eee;border:1px solid #555954;background:#262a26;border-radius:6px;cursor:pointer}
.hp-go .go-controls button[aria-pressed=true]{color:#161717;border-color:#ff6035;background:#ff6035}
.hp-go .go-controls button:hover{border-color:#ff8156}
`;

function render(canvas,s,tr){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<120||h<100)return;
  const dpr=Math.min(3,Math.max(2,devicePixelRatio));
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const c=canvas.getContext('2d');c.scale(dpr,dpr);
  const side=w>=460&&w-h>80;
  const ww=side?w-132:w;
  const size=Math.min(h-25,ww-24);
  const sideX=ww+10, left=(ww-size)/2+7,top=(h-size)/2-7;
  const cell=size/20;
  const color='#ff6035', pale='#eff2ec', dim='#bcc2bd';
  const X=x=>left+cell*(x+1),Y=y=>top+cell*(y+1);
  const label=(s,x,y,ink=dim,align='left',fs=13)=>{
    c.fillStyle=ink;c.font='500 '+fs+'px ui-monospace,Menlo,monospace';c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
  };
  const dot=(x,y,r,fill)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
  };
  const wood=c.createLinearGradient(left,top,left+size,top+size);
  wood.addColorStop(0,'#ecc18b');wood.addColorStop(1,'#c88f58');
  c.fillStyle=wood;c.beginPath();c.roundRect(left,top,size,size,5);c.fill();
  c.strokeStyle='#54341d';c.lineWidth=cell > 15 ? .82 : .65;
  c.beginPath();
  for(let i=0;i<19;i++){
    c.moveTo(X(i),Y(0));c.lineTo(X(i),Y(18));
    c.moveTo(X(0),Y(i));c.lineTo(X(18),Y(i));
    if(cell>=13||i%2===0){
      label(vertex(i)[0],X(i),top+size+9,dim,'center',11);
      label(19-i,left-5,Y(i),dim,'right',11);
    }
  }
  c.stroke();
  for(const i of [3,9,15])for(const j of [3,9,15])dot(X(i),Y(j),cell*.13,'#422916');
  const peak=Math.max(1,...s.rank.map(p=>s.counts[p]));
  if(!s.played){
    for(const p of s.rank){
      const x=X(p%19),y=Y(Math.floor(p/19));
      dot(x,y,cell*.41*s.counts[p]/peak,'#ff5812aa');
      if(p===s.choice){
        c.lineWidth=1.6;c.strokeStyle='#fff';c.stroke();
      }
    }
  }
  const last=s.moves.at(-1);
  s.board.forEach((v,p)=>{
    if(!v)return;
    const x=X(p%19),y=Y(Math.floor(p/19)),r=.475*cell;
    const g=c.createRadialGradient(x-r*.34,y-r*.39,.03*r,x,y,r);
    if(v===1){g.addColorStop(0,'#535959');g.addColorStop(.6,'#1c1e20');g.addColorStop(1,'#0c0e10')}
    else{g.addColorStop(0,'#fff');g.addColorStop(.65,'#fbf8f2');g.addColorStop(1,'#b8b8b5')}
    dot(x+1,y+1.3,r,'#23140755');dot(x,y,r,g);
    if(p===last)dot(x,y,r*.39,color);
  });
  if(!side)return;
  label(tr('Moves','落子'),sideX,top+14,pale);
  const sy=top+Math.max(size*.45,Math.min(size*.58,size-116));
  const rows=Math.min(6,Math.floor((sy-top-39)/23));
  for(let i=0;i<rows;i++){
    const n=s.moves.length-1-i, y=top+41+i*23;
    if(n<0)break;
    label(String(n+1),sideX+18,y,dim,'right',12);
    dot(sideX+36,y,7,n%2?pale:'#050606');c.strokeStyle='#7f8580';c.lineWidth=.8;c.stroke();
    label(vertex(s.moves[n]),sideX+54,y,i===0?color:pale);
  }
  c.fillStyle='#3f4741';c.fillRect(sideX,sy-14,w-sideX-5,1);
  label(tr('Top weights','落点权重'),sideX,sy+7,pale);
  const topMoves=s.rank.slice().sort((a,b)=>s.counts[b]-s.counts[a]).slice(0,Math.min(4,Math.max(0,Math.floor((size+top-sy-16)/24))));
  if(!topMoves.length)label('…',sideX,sy+34,dim);
  for(let i=0;i<topMoves.length;i++){
    const p=topMoves[i], y=sy+34+i*24;
    label(vertex(p),sideX,y,i===0?color:dim);
    label(s.counts[p],w-8,y,i===0?color:pale,'right');
  }
}

// Keep the author's C++ text separate from the executable browser module.
async function reference(signal) {
  const url=source.replace('github.com','raw.githubusercontent.com').replace('/blob/','/');
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,3000);
  try {
    const response=await referenceFile(url,{signal:controller.signal,credentials:'omit'});
    if(!response.ok)return null;
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==7119)return null;
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    return hex==='eb70e2a2ac2599a58f9c10673f3f24351460935428ea19ce958f71651979ebca'
      ? new TextDecoder().decode(bytes) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort',abort);
  }
}

export async function load({view,zh,signal,restart,seekTo}) {
  const raw=await reference(signal);
  signal?.throwIfAborted();
  const tr=(a,b)=>zh?b:a;
  const root=document.createElement('section');
  root.className='hp-go';
  root.innerHTML='<style>'+css+'</style><canvas role="img"></canvas><div class="go-controls"><span>'+tr('Seed','种子')+'</span>'+
    [1,2,3,4].map(seed=>'<button type="button" data-seed="'+seed+'">'+seed+'</button>').join('')+'</div>';
  view.replaceChildren(root);
  let s=start(), revision=-1;
  const canvas=root.querySelector('canvas');
  function reset(seed=s.seed){s=start(seed);revision=-1}
  function draw(){
    if(s.revision===revision)return;
    revision=s.revision;
    canvas.setAttribute('aria-label',tr('Go opening','围棋开局')+' · '+s.moves.map(vertex).join(' '));
    for(const b of root.querySelectorAll('button'))b.setAttribute('aria-pressed',String(s.seed===Number(b.dataset.seed)));
    render(canvas,s,tr);
  }
  for(const button of root.querySelectorAll('button'))button.onclick=()=>{reset(Number(button.dataset.seed));restart()};
  const observer=new ResizeObserver(()=>{revision=-1;draw()});
  observer.observe(canvas);draw();
  return {
    lines,raw,source,dt:.94,draw,reset,
    get decision(){return s.decision},
    seek(move){
      if(!Number.isInteger(move)||move<1||move>limit)return;
      reset();
      seekTo(()=>move<limit&&s.moves.length===move);
    },
    *tick(){return yield* step(s)},
    readout:()=>{
      const p=s.moves.at(-1);
      return [
        [tr('Last move','上一手'),p==null?'—':vertex(p)],
        [tr('Shortlist','入选点'),s.rank.length?String(s.rank.length):'—'],
      ];
    },
    time:()=>tr('Move ','手数 ')+s.moves.length+' / '+limit,
    destroy(){observer.disconnect();root.remove()},
  };
}
