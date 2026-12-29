import {archive as a} from './archive.js';
import {observation,trace,decide} from './policy.js';
import {program} from './trace.js';
import {verified,original} from '../upstream.js';
const repo='zpjbtdjm/pong-heuristic-learning';
const num=i=>String(i).padStart(3,'0');
const path=i=>'policy_archive/'+num(i)+'/pong_policy.py';
const edits=[...new Set(a.versions)];
const clamp=(i,lo,hi)=>Math.min(hi,Math.max(lo,Math.round(Number(i))||lo));
const col={ball:'#faf7ef',bat:'#88cebf',target:'#ff824f',grid:'#383f3b',grey:'#a8b2ad'};
const label=(g,msg,x,y,c=col.grey,align='left')=>{
  g.textAlign=align;g.fillStyle=c;g.fillText(msg,x,y);
};
function line(g,x,y,u,v,c,w=1){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.lineWidth=w;g.strokeStyle=c;g.stroke();
}
function dot(g,x,y,c){
  g.fillStyle=c;g.beginPath();g.arc(x,y,3.5,0,Math.PI*2);g.fill();
}
function chart(el){
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio);
  if(!w||!h)return;
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
    el.width=Math.round(w*d);el.height=Math.round(h*d);
  }
  const g=el.getContext('2d');
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  g.font='11px ui-monospace, monospace';g.lineJoin='round';g.lineCap='round';
  return {g,w,h};
}
export async function load({view,zh,signal,seekTo,restart,sourceChanged}){
  const t=(en,cn)=>zh?cn:en;
  const action=[t('Hold','保持'),t('Serve','发球'),t('Up','上移'),t('Down','下移')];
  const response=await fetch(new URL('observations.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Pong observations unavailable');
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const tape=new Uint8Array(await verified(bytes,a.digest));
  const params=new URL(location.href).searchParams;
  let game=a.games[clamp(params.get('game'),0,29)],id=clamp(params.get('round')||1,1,100);
  let version=a.versions[id-1],position=-1,output={},latest={},chosen={},complete=false,dirty=true;
  const root=document.createElement('div');root.className='decision-chart';
  const q=sel=>root.querySelector(sel);
  root.innerHTML=`
    <div class="archive-bar">
      <strong>${t('Archive','存档')} <b></b></strong>
      <button class="older" aria-label="${t('Previous code change','上一处代码变化')}">‹</button>
      <button class="newer" aria-label="${t('Next code change','下一处代码变化')}">›</button>
      <span class="same"></span><span class="margin"></span>
    </div>
    <div class="margin-track"><canvas aria-hidden="true"></canvas>
      <input type="range" min="1" max="100" aria-label="${t('Archive snapshot','存档编号')}">
    </div>
    <div class="plot-label"><span>${t('Ball','球')}</span><span>${t('Paddle','球拍')}</span>
      <span>${t('Target','目标')}</span><small>${t('Height ↓','高度 ↓')}</small></div>
    <div class="height-plot"><canvas aria-label="${t('Recorded heights across steps','逐步记录的高度')}"></canvas></div>
    <div class="frame-row">
      <select aria-label="${t('Recorded game','对局记录')}">${a.games.map(g=>'<option value="'+g.seed+'">'+t('Seed ','种子 ')+g.seed+'</option>').join('')}</select>
      <input type="range" min="0" aria-label="${t('Observation index','观测序号')}">
      <button class="diff">${t('Next difference','下一处分歧')}</button>
    </div>
  `;
  view.append(root);
  const round=q('.margin-track input'),frame=q('.frame-row input'),selector=q('select');
  const sourceCache=new Map();
  function fetchPolicy(){
    const key=version;
    controller.source='https://github.com/'+repo+'/blob/'+a.commit+'/'+path(id);
    controller.raw=sourceCache.get(key)||'';
    if(controller.raw)return;
    original({repo,sha:a.commit,path:path(key),file:'pong-'+num(key)+'.py.txt',digest:a.sources[key],signal}).then(buf=>{
      const raw=new TextDecoder().decode(buf);sourceCache.set(key,raw);
      if(key===version&&!signal.aborted){controller.raw=raw;sourceChanged()}
    }).catch(()=>{/* The pinned upstream link stays available. */});
  }
  const get=i=>observation(tape,game.start+i);
  function update(){
    frame.max=game.count-1;selector.value=game.seed;
    round.value=id;
    q('.archive-bar b').textContent=num(id);
    view.closest('.bench').querySelector('.program-size').textContent=t('19 rules','19 个程序');
    q('.older').disabled=version===1;q('.newer').disabled=version===edits.at(-1);
    q('.same').textContent=version===id?t('New rule','规则变化'):t('Same as ','同 ')+num(version);
    q('.margin').textContent=t('Margin ','净胜分 ')+(a.margins[id-1]>=0?'+':'')+a.margins[id-1].toFixed(2);
    round.setAttribute('aria-valuetext',q('.archive-bar').innerText);
    q('.diff').disabled=version===81;
    dirty=true;
  }
  function plotMargin(){
    const c=chart(q('.margin-track canvas'));if(!c)return;
    const {w,h,g}=c;
    const x=i=>9+i*(w-18)/99,y=m=>5+(6-m)*(h-11)/13;
    line(g,8,y(0),w-9,y(0),col.grid);
    const path=new Path2D();a.margins.forEach((m,i)=>{
      if(!i)path.moveTo(x(i),y(m));
      else{path.lineTo(x(i),y(a.margins[i-1]));path.lineTo(x(i),y(m))}
    });
    g.lineWidth=1.8;g.strokeStyle=col.bat;g.stroke(path);
    line(g,x(id-1),0,x(id-1),h,col.target);dot(g,x(id-1),y(a.margins[id-1]),col.target);
    label(g,'001',14,h-4);label(g,'100',w-8,h-4,col.grey,'right');
  }
  function plotHeight(i){
    const c=chart(q('.height-plot canvas'));if(!c)return;
    const {w,h,g}=c;
    const start=Math.max(0,Math.min(i-50,game.count-75)),end=Math.min(game.count-1,start+74);
    const x=k=>32+(w-46)*(k-start)/(end-start),y=v=>9+(h-33)*(v-38)/174;
    for(const v of [42,118,208]){
      line(g,32,y(v),w-9,y(v),col.grid);
      label(g,v,25,y(v)+4,col.grey,'right');
    }
    for(const k of [start,i,end]){
      if(k!==i&&Math.abs(x(i)-x(k))<34)continue;
      label(g,k,x(k),h-5,k===i?col.target:col.grey,'center');
    }
    const current=get(i);
    for(const [key,color] of [['py',col.bat],['y',col.ball]]){
      let prev;
      for(let k=start;k<=end;k++){
        const sample=get(k);
        if(sample.x&&prev?.x){
          g.globalAlpha=k<=i?1:.28;line(g,x(k-1),y(prev[key]),x(k),y(sample[key]),color,key==='y'?2:1.7);
        }
        prev=sample;
      }
      g.globalAlpha=1;
      if(current.x)dot(g,x(i),y(current[key]),color);
    }
    line(g,x(i),3,x(i),h-21,'#ff8555ae');
    if(current.x&&chosen.target!=null){
      const top=chosen.target<38,bot=chosen.target>212,yy=y(Math.max(38,Math.min(212,chosen.target)));
      g.setLineDash([4,4]);line(g,x(i)-22,yy,w-9,yy,col.target,1.4);g.setLineDash([]);
      dot(g,x(i),yy,col.target);
      label(g,(top?'↑ ':bot?'↓ ':'')+String(+chosen.target.toFixed(1)),w-9,Math.max(12,yy-6),col.target,'right');
    }else if(!current.x)label(g,t('Serve','发球'),x(i)+7,h/2,col.target);
  }
  function draw(){
    if(dirty){plotMargin();dirty=false}
    const i=Math.max(position,0);frame.value=i;
    plotHeight(i);
  }
  function reset(){position=-1;output={};latest={};chosen={};complete=false}
  function* tick(){
    const s=get(++position);
    complete=false;output={};latest=decide(s,81);chosen=decide(s,version);
    const it=trace(s,version,output);
    for(const e of it){
      if(output.action!=null)complete=true;
      yield e;
    }
    return position>=game.count-1;
  }
  function seek(i){
    const k=clamp(i,0,game.count-1);
    position=k-1;complete=false;
    seekTo(()=>position===k&&complete);
  }
  function url(){
    const loc=new URL(location.href);
    for(const [k,v] of Object.entries({round:id,game:game.seed,frame:Math.max(position,0)}))loc.searchParams.set(k,v);
    history.replaceState(null,'',loc);
  }
  function setRound(i){
    const where=Math.max(position,0);id=i;version=a.versions[id-1];
    Object.assign(controller,program(version,t));fetchPolicy();update();restart();seek(where);url();
  }
  // Small late edits can change only a few observations across the entire log.
  const diff=()=>{
    for(let j=1;j<=a.frames;j++){
      const k=(game.start+Math.max(position,0)+j)%a.frames,s=observation(tape,k);
      if(decide(s,version).action!==decide(s,81).action){
        game=a.games.find(g=>k>=g.start&&k<g.start+g.count);
        update();seek(k-game.start);url();return;
      }
    }
  };
  round.oninput=()=>setRound(+round.value);
  q('.older').onclick=()=>setRound(edits[edits.indexOf(version)-1]);
  q('.newer').onclick=()=>setRound(edits[edits.indexOf(version)+1]);
  selector.onchange=()=>{game=a.games[+selector.value];update();seek(game.points[0]);url()};
  frame.oninput=()=>{seek(+frame.value);url()};
  q('.diff').onclick=diff;
  q('.diff').title=t('Find the next different action across all 30 games','在 30 局中寻找下一次动作分歧');
  const controller={...program(version,t),dt:.09,draw,reset,tick,seek,
    time:()=>t('Step ','第 ')+Math.max(position,0)+t('',' 步'),
    readout:()=>[['#'+num(id),action[chosen.action]??'—'],[t('Final','终版'),action[latest.action]??'—'],
      [t('Point','回合'),game.points.filter(x=>x<=Math.max(0,position)).length+' / '+game.points.length]],
    destroy(){ro.disconnect();root.remove()}};
  const ro=new ResizeObserver(()=>{dirty=true;draw()});ro.observe(root);
  update();fetchPolicy();
  return controller;
}
