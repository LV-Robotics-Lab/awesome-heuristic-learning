import {num,label,sci} from './guide.js';

const mint=[123,221,185],orange=[255,126,80],pale=[247,244,225];
const canvas=document.createElement('canvas');
canvas.width=canvas.height=28;
const tmp=canvas.getContext('2d');
const clamp=a=>Math.max(0,Math.min(1,a));
function tile(ctx,values,x,y,size,peak=0,color=mint){
  const buffer=tmp.createImageData(28,28);
  if(!peak)for(const v of values)peak=Math.max(peak,Math.abs(v));
  for(let i=0;i<784;i++){
    const v=values[i],scale=clamp(Math.abs(v)/(peak||1)),light=v<0?orange:color;
    for(let j=0;j<3;j++)buffer.data[4*i+j]=[15,21,19][j]+scale*(light[j]-12);
    buffer.data[4*i+3]=255;
  }
  tmp.putImageData(buffer,0,0);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(canvas,x,y,size,size);
}
export function input(node,pixels,e){
  const c=node.getContext('2d'),w=node.width,k=e?.slant;
  c.clearRect(0,0,w,w);
  if(!pixels)return;
  tile(c,pixels,0,0,w,255,pale);
  c.save();c.scale(w/28,w/28);c.lineWidth=.06;
  c.strokeStyle='#e5f7f316';c.beginPath();
  for(let i=0;i<29;i++){c.moveTo(i,0);c.lineTo(i,28);c.moveTo(0,i);c.lineTo(28,i)}
  c.stroke();
  if(e?.axis){
    c.setLineDash([.5,.45]);c.lineWidth=.12;c.strokeStyle='#88dabd99';
    c.beginPath();c.moveTo(14.5,0);c.lineTo(14.5,28);c.moveTo(0,14.5);c.lineTo(28,14.5);c.stroke();
  }
  if(k!=null){
    c.setLineDash([]);c.beginPath();c.moveTo(14.5*(1-k),0);
    c.lineTo(14.5+13.5*k,28);c.lineWidth=.24;c.strokeStyle='#ff7943';c.stroke();
    c.beginPath();c.arc(14.5,14.5,.4,0,2*Math.PI);c.fillStyle='#ff7943';c.fill();
  }
  c.restore();
}
function bands(input,cols){
  return Array.from({length:4},(_,i)=>cols?input.slice(i*784,(i+1)*784):
    Array.from({length:784},(_,j)=>input[i*28+(j/28|0)]));
}
function tileGroup(c,planes,labels){
  const four=planes.length===4;
  const n=four?174:planes.length===2?182:386;
  const gap=24,start=(420-(four||planes.length===2?2*n+gap:n))/2;
  let peak=0;
  for(const plane of planes)for(const v of plane)peak=Math.max(peak,Math.abs(v));
  c.font='500 19px ui-monospace,monospace';c.textAlign='center';c.fillStyle='#c0d1c8';
  planes.forEach((a,i)=>{
    const x=start+i%2*(n+gap),y=four?Math.floor(i/2)*212:planes.length===2?92:0;
    tile(c,a,x,y,n,peak);
    c.fillText(labels[i],x+n/2,y+n+25);
  });
}
export function diagnostics(node,e,pixels,t){
  const c=node.getContext('2d');
  c.clearRect(0,0,420,420);
  const p=e?.pos;
  if(!pixels)return '';
  let planes,names,text;
  if(!e||p<=7&&p!==3||p===3&&e.visit<=2){
    const visit=e?.visit||0;
    const map=(p===3&&visit===2||p===5)?1:p===6||p===7?2:p==null||p===2?3:0;
    const forms=[(r,x)=>r*x,r=>r*r,(r,x)=>x-r*e.slant,()=>1];
    planes=[Array.from(pixels,(v,i)=>v*forms[map]((i/28|0)-14,i%28-14))];
    names=['X · '+['i · iᵀ','i²','(iᵀ − ki)','1'][map]];
    text=map===3?t('Input intensity','输入亮度'):t('Ink contribution','笔迹加权值');
  }else if(p===9||p===10){
    planes=p===9?[e.gy,e.gx]:[e.yr,e.xi];
    names=p===9?['y','x']:['y + kx','−x'];
    text=p===9?t('Row and column edges','行列方向的边缘'):t('Corrected edges','修正后的边缘');
  }else if(p===3){
    const row=e.visit===3;
    planes=[Array.from(pixels,(v,i)=>v*(row?(i/28|0)-14:(i%28-14)-e.slant*((i/28|0)-14)))];
    names=[row?'X · i':'X · (iᵀ − ki)'];text=t('Locate the bands','定位窗口');
  }else if(p===8||p===15||p===16){
    const cols=!!e.col;
    planes=bands(cols?e.col:e.row,cols);names=['0','1','2','3'];
    text=cols?t('Slanted windows','斜列窗口'):t('Row windows','行窗口');
  }else if(e.directions){
    planes=bands(e.directions,true);names=['t = 0','t = 1','t = 2','t = 3'];
    text=t('Four edge maps','四张方向图');
  }else if(e.codes){
    const w=p===11?8:64,h=41;
    for(let r=0;r<h;r++)for(let j=0;j<w;j++){
      const i=p===11?8*r+j:8*r+(j>>3);
      const col=p===11?mint:(signed(e.codes[i],12+j%8)>=0n?mint:orange);
      const v=p===11?e.codes[i]/230:Math.abs(Number(signed(e.codes[i],12+j%8)))/2**63;
      c.fillStyle='rgba('+col.join(',')+','+(.14+.84*clamp(v))+')';
      c.fillRect(18+384*j/w,10+9*r,384/w-1,8);
    }
    c.fillStyle='#bdd1c6';c.textAlign='center';c.font='20px ui-monospace, monospace';
    c.fillText(p===11?'41 × 8':'41 × 64',210,407);
    return p===11?t('Character codes','字符码点'):t('Signed weights','有符号权重');
  }
  if(planes)tileGroup(c,planes,names);
  return text;
}

export function features(canvas,e,chosen=-1){
  const ctx=canvas.getContext('2d'),v=e?.features||e?.grid;
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const peak=v?Math.max(...v):0;
  for(let j=0;j<64;j++){
    const group=j>>4,x=(j%4+group*4.35)*w/17.05,y=(j>>2)%4*h/4;
    const factor=peak?v[j]/peak:0;
    ctx.fillStyle=v?'rgba(133,222,190,'+(.09+.91*factor)+')':'#29332e';
    ctx.fillRect(x,y,w/17.05-3,h/4-3);
    if(chosen===j){
      ctx.lineWidth=3;ctx.strokeStyle='#fc875e';ctx.strokeRect(x+1.5,y+1.5,w/17.05-6,h/4-6);
    }
  }
}
export function rank(list,scores,winner){
  const top=Array.from(scores.keys()).sort((a,b)=>scores[b]-scores[a]).slice(0,5);
  const peak=Math.max(...top.map(i=>Math.abs(scores[i])))||1;
  for(const [r,i] of top.entries()){
    const row=list.children[r];
    row.dataset.row=i;row.classList.toggle('em-best',i===winner);
    row.children[0].textContent=winner==null?'#'+i:label(i)+' · '+i;
    const bar=row.querySelector('i');
    bar.style.width=(100*Math.abs(scores[i])/peak)+'%';
    row.children[2].textContent=sci(scores[i]);
    row.title='#'+i+'   '+scores[i];
  }
}
export const signed=(ord,n)=>BigInt.asIntN(64,BigInt(ord)**BigInt(n));
export function weights(el,key,idx,selected,features){
  const $=q=>el.querySelector(q);
  const k=idx*8+(selected>>3),base=key.codePointAt(k),power=12+selected%8;
  const v=signed(base,power);
  $('.em-key').replaceChildren();
  for(const [lo,hi,style] of [[0,idx*8,''],[idx*8,k,'row'],[k,k+1,'lit'],[k+1,(idx+1)*8,'row'],[(idx+1)*8,328,'']]){
    const seg=document.createElement('span');
    seg.textContent=key.slice(lo,hi);seg.className=style;$('.em-key').append(seg);
  }
  $('.em-ord').textContent='ord('+JSON.stringify(key[k])+') = '+base;
  $('.em-digits').textContent='int64('+base+' ** '+power+')';
  $('.em-power').textContent=String(v);
  $('.em-coef').textContent='W['+idx+', '+selected+']';
  $('.em-product').textContent=features?num(features[selected])+' × W = '+sci(Number(v)*features[selected]):'—';
  Array.from($('.em-weights').children).forEach((b,i)=>{
    const w=signed(key.codePointAt(idx*8+(i>>3)),12+i%8);
    b.style.backgroundColor='rgba('+(w<0n?'255,113,71,':'139,231,200,')+(.12+.88*Math.abs(Number(w))/2**63)+')';
    b.title='W['+idx+', '+i+'] = '+w;b.setAttribute('aria-pressed',String(i===selected));
  });
}
