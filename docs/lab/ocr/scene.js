// Snapshots refer only to values the worker has already produced.
const rust='#ffab79',sea='#83dfc6',dim='#98b4ae';
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const floats=a=>new Float32Array(bytes(a.at(-1)).buffer);
const white='#f6f7f4';

export function snapshot(prior,e){
  const d=e.data, s={...prior};
  if(d.gray)return {gray:d.gray,rows:[],regions:[],seen:0};
  if(d.mask){s.mask=d.mask;s.bands=null}
  if(d.bands)s.bands=d.bands;
  if(d.regions){s.regions=d.regions;s.mask=null;s.bands=null}
  if(d.bank)s.bank=d.bank;
  if(d.box!==undefined)s.box=d.box;
  if(d.ink!==undefined){
    s.ink=d.ink;s.parts=d.parts;s.tile=s.orient=s.density=s.feature=null;
    s.ranks=null;s.path=null;s.edge=null;s.text=null;s.model=null;s.batchSpan=null;
  }
  if(d.plane)s[e.tag]=d.plane;
  if(d.feature)s.feature=d.feature;
  if(d.span){s.batchSpan=d.span;if(d.span[0]||d.span[1]!==1)s.tile=null}
  if(d.compact)s.ink=s.tile=s.feature=s.edge=s.path=s.ranks=null;
  if(d.ranks||d.picks){
    s.ranks=d.ranks||d.picks;
    s.model=d.bank||s.bank;
    if(e.tag==='trial'||e.tag==='extend'||d.picks)s.model=d.large||s.partsLarge?'han':'latin';
  }
  if(e.tag==='parts')s.partsLarge=d.large;
  if(e.tag==='trial'){s.edge=d;s.seen++;s.update=false}
  if(e.tag==='update')s.update=true;
  if(d.path){s.path=d.path;s.edge=s.ranks=s.feature=s.orient=s.density=s.tile=null}
  if(e.tag==='labels')s.text=d.text;
  if(d.row){s.rows=[...s.rows,d.row];s.box=d.row.box}
  if(e.tag==="line"){s.bands=s.mask=null;if(d.box===null)s.regions=[]}
  if(d.rows){s.rows=d.rows;s.box=s.mask=s.bands=null;s.regions=[]}
  return s;
}

const cached=new WeakMap();
function pixels(data,packed=false){
  if(cached.has(data))return cached.get(data);
  const canvas=document.createElement('canvas');
  const w=canvas.width=data[packed?0:1], h=canvas.height=data[packed?1:0];
  const ctx=canvas.getContext('2d'),a=bytes(data[2]),img=ctx.createImageData(w,h);
  for(let i=0;i<w*h;i++){
    const p=packed?(a[i>>3]>>(7-(i&7)))&1:a[i];
    img.data[i*4]=packed?(p?221:21):p;
    img.data[i*4+1]=packed?(p?244:31):p;
    img.data[i*4+2]=packed?(p?236:31):p;
    img.data[i*4+3]=255;
  }
  ctx.putImageData(img,0,0);cached.set(data,canvas);
  return canvas;
}
function setup(canvas){
  const {width:w,height:h}=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==pw)canvas.width=pw;
  if(canvas.height!==ph)canvas.height=ph;
  const g=canvas.getContext('2d');
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
  return {g,w,h};
}
function fit(g,b,x,y,w,h,sharp=false){
  const scale=Math.min(w/b.width,h/b.height),a=scale*b.width,l=scale*b.height;
  x+=(w-a)/2;y+=(h-l)/2;
  g.imageSmoothingEnabled=!sharp||scale<1;g.imageSmoothingQuality='high';
  g.drawImage(b,x,y,a,l);
  return [x,y,scale];
}

function page(canvas,s,hover){
  const {g,w,h}=setup(canvas);
  if(!s?.gray||w<15||h<15)return;
  const mask=s.mask;
  const [x,y,k]=fit(g,pixels(mask||s.gray,!!mask),6,6,w-12,h-12,!!mask);
  const box=([a,b,c,d],stroke,fill,bold)=>{
    if(fill){g.fillStyle=fill;g.fillRect(x+a*k,y+b*k,(c-a)*k,(d-b)*k)}
    g.strokeStyle=stroke;g.lineWidth=bold?2:1;
    g.strokeRect(x+a*k,y+b*k,(c-a)*k,(d-b)*k);
  };
  if(s.bands)for(const [a,b] of s.bands)box([0,a,s.gray[1],b],rust,'#ffab791f');
  if(!mask){
    for(const r of s.regions)box(r,'#318a928f','#4bc0c115');
    for(const r of s.rows)box(r.box,'#008468','#0084680f');
    const active=s.rows[hover]?.box||s.box;
    if(active)box(active,'#d95216','#ea571c18',true);
  }
  canvas.dataset.mask=String(!!mask);
}
function caption(g,title,x,y,w,color=dim){
  g.font='11px ui-monospace,monospace';g.textBaseline='top';g.fillStyle=color;
  g.textAlign='center';g.fillText(title,x+w/2,y,w);
}
function heat(g,data,n,x,y,size,k=1){
  const a=Math.max(.000001,Math.max(...data)),u=size/n;
  for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    const index=(row*n+col)*k;
    let v=0,dir=0;
    for(let j=0;j<k;j++)if(data[index+j]>v){v=data[index+j];dir=j}
    v=Math.sqrt(v/a);
    g.fillStyle='rgb('+(26+v*105)+','+(41+v*171)+','+(41+v*147)+')';
    g.fillRect(x+col*u,y+row*u,u-(u>4?.6:0),u-(u>4?.6:0));
    if(k===8&&u>=6&&v>.12){
      const ang=[0,Math.PI,Math.PI/2,-Math.PI/2,Math.PI/4,Math.PI*1.25,-Math.PI/4,Math.PI*.75][dir];
      const hx=x+(col+.5)*u,hy=y+(row+.5)*u,r=u*.36*v;
      g.lineWidth=1.5;g.strokeStyle='#eefcf1';
      g.beginPath();g.moveTo(hx,hy);g.lineTo(hx+Math.cos(ang)*r,hy+Math.sin(ang)*r);g.stroke();
    }
  }
}
function span(canvas,s,t){
  const {g,w,h}=setup(canvas);
  if(!s||w<8||h<12)return;
  if(!s.ink){
    if(s.mask||s.gray){
      const b=pixels(s.mask||s.gray,!!s.mask);
      fit(g,b,0,1,w,h-2,!!s.mask);
    }
    return;
  }
  const [,mh]=s.ink,labels=s.text&&s.path;
  const [x,y,k]=fit(g,pixels(s.ink,true),1,labels?14:5,w-2,h-(labels?19:10),true);
  if(!s.parts)return;
  const left=i=>x+k*s.parts[i][0],right=j=>x+k*s.parts[j-1][1];
  for(const [a,b] of s.parts){
    g.fillStyle=dim;g.fillRect(x+a*k,y+mh*k+2,Math.max(1,k*(b-a)-1),1.3);
  }
  const highlight=(i,j,color)=>{
    const a=left(i),b=right(j);
    g.fillStyle=color+'20';g.fillRect(a,y,b-a,mh*k);
    g.strokeStyle=color;g.lineWidth=1.4;g.strokeRect(a,y-1,b-a,mh*k+2);
  };
  if(s.path){
    s.path.forEach(([i,j],n)=>{
      highlight(i,j,sea);
      if(labels)caption(g,s.text[n]||'',left(i),y-14,right(j)-left(i),white);
    });
  }else if(s.edge)highlight(s.edge.i,s.edge.j,s.update?sea:rust);
  else if(s.batchSpan)highlight(...s.batchSpan,rust);
  else if(s.parts.length&&s.tile)highlight(0,1,rust);
}

function planes(canvas,s,t){
  const {g,w,h}=setup(canvas);
  if(!s||w<20||h<20)return;
  const n=s.partsLarge?8:6;
  const feat=s.feature&&floats(s.feature);
  const e=feat?feat.subarray(0,8*n*n):s.orient&&floats(s.orient);
  const density=feat?feat.subarray(8*n*n):s.density&&floats(s.density);
  const tile=s.tile&&floats(s.tile);
  if(!tile&&!e&&!density)return;
  const items=[
    ...(tile&&!s.edge&&!s.path?[[tile,s.tile[0],1,t('Tile','字形')]]:[]),
    ...(e?[[e,n,8,t('Directions','方向')]]:[]),
    ...(density?[[density,n+4,1,t('Ink','密度')]]:[])
  ];
  const slot=w/items.length,size=Math.min(h-18,slot-5);
  items.forEach(([a,m,c,title],i)=>{
    heat(g,a,m,i*slot+(slot-size)/2,(h-size-15)/2,size,c);
    caption(g,title,slot*i,h-13,slot);
  });
}

export function scene(root,t,signal,inspect,pick){
  const at=sel=>root.querySelector(sel);
  const original=at('.oc-image'),ribbon=at('.oc-span'),detail=at('.oc-planes');
  const results=at('.oc-results'),scores=at('.oc-scores'),note=at('.oc-note');
  let current,hover=-1,prior,priorRanks;
  const redraw=()=>{
    page(original,current,hover);span(ribbon,current,t);planes(detail,current,t);
  };
  const observer=new ResizeObserver(redraw);
  for(const canvas of [original,ribbon,detail])observer.observe(canvas);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function drawRows(s){
    if(s?.rows===prior)return;
    prior=s?.rows;hover=-1;results.replaceChildren();
    s?.rows.forEach((row,i)=>{
      const b=document.createElement('button');
      const word=document.createElement('span'),score=document.createElement('small');
      word.textContent=row.text??('#'+(i+1));score.textContent=row.similarity?.toFixed(3)??row.box.join(' ');
      b.title=(row.text??'')+'  ['+row.box.join(', ')+']'+(row.similarity!=null?' · '+row.similarity:'');
      b.append(word,score);
      b.onpointerenter=b.onfocus=()=>{hover=i;page(original,current,hover)};
      b.onpointerleave=b.onblur=()=>{hover=-1;page(original,current,hover)};
      b.onclick=()=>pick(i);
      results.append(b);
    });
    if(s?.rows?.length)results.scrollTop=results.scrollHeight;
  }
  function ranks(s){
    if(priorRanks===s?.ranks)return;
    priorRanks=s?.ranks;scores.replaceChildren();
    if(!priorRanks?.length)return;
    const max=Math.max(...s.ranks.map(r=>Math.abs(r[1])),.000001);
    for(const [c,v,j] of s.ranks.slice(0,4)){
      const b=document.createElement('button');
      const name=document.createElement('b'),bar=document.createElement('i'),num=document.createElement('code');
      name.textContent=c;num.textContent=v.toFixed(4);
      bar.style.setProperty('--p',(100*Math.abs(v)/max)+'%');bar.dataset.negative=String(v<0);
      b.title=t('Inspect the fitted values for ','检查此类的拟合参数 ')+c+' · '+v;
      b.append(name,bar,num);
      const bank=s.model==='latin'&&j>=78?'extra':s.model;
      b.onclick=()=>inspect(bank,bank!==s.model?j-78:j);
      scores.append(b);
    }
  }
  return e=>{
    const s=current=e?.snap;
    drawRows(s);ranks(s);redraw();
    at('.oc-readout').textContent=e?.tag==='detected'?t('Boxes','区域框'):t('Reading','读数');
    at('.oc-dims').textContent=s?.gray?s.gray[1]+' × '+s.gray[0]:'';
    at('.oc-count').textContent=s?.rows.length?String(s.rows.length):'';
    const final=e&&(e.tag==='done'||e.tag==='detected');
    const edge=s?.edge, costs=at('.oc-cost');
    at('.viewport').dataset.phase=s?.ink?'read':'locate';
    costs.hidden=!edge;
    if(edge){
      const f=x=>x==null?'−∞':x.toFixed(4);
      const lines=[
        [t('Prefix + score','前缀 + 类别分'), f(edge.prefix)+' + '+f(edge.ranks[0][1])],
        [t('Char + cut costs','单字 + 切分成本'), f(edge.penalty)+' + '+f(edge.cost)],
        [t('Trial / past best','试算 / 之前最优'), f(edge.proposal)+' / '+f(edge.best)]
      ];
      if(!costs.children.length)for(const _ of lines){
        const row=document.createElement('div');
        row.append(document.createElement('span'),document.createElement('code'));costs.append(row);
      }
      for(const [i,[title,value]] of lines.entries()){
        const row=costs.children[i];row.firstChild.textContent=title;row.lastChild.textContent=value;
      }
      costs.dataset.update=String(s.update);
    }
    at('.oc-wait').hidden=!!s?.rows.length||!!edge;
    at('.oc-wait').textContent=final?t('No regions returned','没有输出区域'):
      !s?.ink&&e?.note?e.note:
      s?.regions?.length?s.regions.length+t(' regions under review',' 个候选区域'):t('Waiting for the reader','等待识别');
    at('.oc-edges').textContent=(e?.data.compact?'≥ ':'')+(s?.seen??0)+t(s?.seen===1?' span':' spans',' 条候选边');
    note.hidden=!!s?.ranks?.length;
    note.textContent=e?.tag==='path'?t('Selected spans','选定切分')+' · '+e.data.path.length:
      s?.parts?.length?s.parts.length+t(' stroke pieces',' 个片段'):
      e?.value||'';
    at('.oc-features').dataset.only=String(!s?.tile&&!s?.feature);
    at('.oc-readout').title=e?.value||'';
    at('.oc-latest').textContent=e?.tag==='trial'||e?.tag==='update'?
      (s.update?t('Updated','已更新'):t('Testing','试算'))+'   '+s.edge.i+' → '+s.edge.j:
      e?.tag==='labels'?s.text:e?.tag==='done'&&s?.ranks?t('Last pass · first span','末轮首个区域'):e?.value||'';
    at('.oc-latest').title=at('.oc-latest').textContent;
  };
}
