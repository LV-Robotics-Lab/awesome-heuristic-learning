import {tag} from '../program-view/view.js';

const warm='#ff8955',mint='#8ce9ca';
export function bitmap(input){
  const c=document.createElement('canvas');c.width=c.height=28;
  const g=c.getContext('2d'),image=g.createImageData(28,28);
  input.forEach((v,i)=>image.data.set([v,v,v,255],i*4));
  g.putImageData(image,0,0);return c;
}

function spoke(g,x,y,k,r,color,width){
  const angle=Math.PI*k/4;
  const u=x+r*Math.cos(angle),v=y+r*Math.sin(angle);
  g.lineWidth=width;g.lineCap='round';g.strokeStyle=color;
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  g.fillStyle=color;g.beginPath();g.arc(u,v,width*.7,0,2*Math.PI);g.fill();
}

export function display({$,t,pause}){
  const photo=$('.sk-x'),chart=$('.sk-grid'),pairs=$('.sk-products');
  const result=$('.sk-result'),legend=$('.sk-legend'),caption=$('.sk-equation');
  const scores=Array.from({length:10},(_,i)=>{
    const row=tag($('.sk-scores'),'div');
    tag(row,'b','',i);const bar=tag(tag(row,'span'),'i'),val=tag(row,'output');
    return {row,bar,val};
  });
  let grid,part,z,bins,s,index,tile,active,locked,here;
  const dir=['→','↘','↓','↙','←','↖','↑','↗'];
  function selected(){
    if(!here?.pairs)return null;
    const i=(locked!=null&&locked<here.pairs)?locked:here.peak;
    return [i,index[2*i],index[2*i+1]];
  }
  function drawInput(){
    const g=photo.getContext('2d');
    g.imageSmoothingEnabled=false;g.drawImage(tile,0,0,560,560);
    if(here?.pos===132||here?.pos===136){
      const y=20*(here.i*2+1);
      g.fillStyle='#fa753630';g.fillRect(60,y,440,80);
      g.strokeStyle=warm;g.lineWidth=5;g.strokeRect(60,y,440,80);
    }
    const pair=selected();
    if(!pair)return;
    for(const [c,p] of [[warm,pair[1]],[mint,pair[2]]]){
      const j=p>>3,x=20*(6+4*(j%4)),y=20*(2+4*Math.floor(j/4));
      const cx=x+40,cy=y+40;
      g.fillStyle=c+'2e';g.fillRect(x,y,80,80);
      g.strokeStyle=c;g.lineWidth=5;g.strokeRect(x,y,80,80);
      spoke(g,cx,cy,p%8,38,'#152018',18);spoke(g,cx,cy,p%8,38,c,10);
    }
  }
  function drawGrid(){
    const g=chart.getContext('2d'),pos=here?.pos||0;
    const scanning=pos===132||pos===136,pooled=pos===141;
    const data=scanning?grid:pooled?bins:z;
    const ny=scanning?12:6,nx=scanning?10:4;
    const count=scanning||pooled?(here.i+1)*nx:here?.known||0;
    const peak=scanning?510:pooled?32640:127;
    const step=Math.min(320/nx,420/ny);
    g.clearRect(0,0,320,420);
    for(let j=0;j<nx*ny;j++){
      const x=(320-step*nx)/2+(j%nx+.5)*step,y=(420-step*ny)/2+(Math.floor(j/nx)+.5)*step;
      g.fillStyle='#28342d';g.beginPath();g.arc(x,y,step*.38,0,2*Math.PI);g.fill();
      if(j>=count)continue;
      for(let d=0;d<8;d++){
        const v=data[j*8+d];
        if(!v)continue;
        const r=step*.42*Math.pow(v/peak,.6);
        spoke(g,x,y,d,r,(scanning||pooled)?'#a5e5db':mint,step*.065);
      }
    }
    if(scanning&&pos===136){
      const top=(here.i+.5)*step;
      g.fillStyle='#18221eef';g.fillRect(0,top-step*.5,320,step);
      for(let j=0;j<4;j++)for(let k=0;k<8;k++){
        const v=part[(here.i*4+j)*8+k];
        if(v)spoke(g,(j+.5)*80,top,k,16*Math.sqrt(v/4080),warm,3);
      }
    }
    if(pos===60){
      const i=here.i,x=20+(i%4)*70,y=Math.floor(i/4)*70;
      g.strokeStyle=warm;g.lineWidth=4;g.strokeRect(x+1,y+1,68,68);
    }
    const pair=selected();
    if(pair)for(const [c,p] of [[warm,pair[1]],[mint,pair[2]]]){
      const j=p>>3,x=55+j%4*70,y=(Math.floor(j/4)+.5)*70;
      g.strokeStyle=c;g.lineWidth=3;g.beginPath();g.arc(x,y,30,0,2*Math.PI);g.stroke();
      spoke(g,x,y,p%8,26,c,5);
    }
    legend.textContent=scanning?t('Edge votes','方向票'):pooled?t('Pooled','区域统计'):t('Features','特征')+' '+(here?.known||0);
  }

  function drawPairs(){
    const g=pairs.getContext('2d'),n=here?.pairs||0,pair=selected();
    pairs.tabIndex=n?0:-1;
    g.clearRect(0,0,pairs.width,pairs.height);
    for(let i=0;i<160;i++){
      const x=(i%32)*20,y=Math.floor(i/32)*20;
      const f=i<n?Math.min(1,Math.sqrt(z[192+i])/85):0;
      g.fillStyle=i>=n?'#28302b':'rgb('+Math.round(48+207*f)+','+Math.round(60+78*f)+','+Math.round(58+33*f)+')';
      g.fillRect(x+1,y+1,18,18);
    }
    if(pair){
      const [i,u,v]=pair;
      g.strokeStyle='#fff';g.lineWidth=3;g.strokeRect(i%32*20+1,Math.floor(i/32)*20+1,18,18);
      caption.textContent='#'+i+'   z['+u+']'+dir[u%8]+' × z['+v+']'+dir[v%8]+'   '+z[u]+' × '+z[v]+' = '+z[192+i];
    }else caption.textContent=t('160 products · Select a tile to inspect its two edges','160 组乘积 · 选格查看参与计算的两条边缘');
  }
  function refresh(){
    if(!tile)return;
    drawInput();drawGrid();drawPairs();
  }
  function select(i){
    if(i<0||i>=here?.pairs||!here?.pairs)return;
    pause();locked=i;refresh();
  }
  pairs.onclick=e=>{
    const b=pairs.getBoundingClientRect();
    select(Math.floor((e.clientY-b.top)*5/b.height)*32+Math.floor((e.clientX-b.left)*32/b.width));
  };
  pairs.onkeydown=e=>{
    const delta={ArrowRight:1,ArrowLeft:-1,ArrowUp:-32,ArrowDown:32}[e.key];
    if(!delta)return;
    e.preventDefault();select((selected()?.[0]??0)+delta);
  };
  return {
    reset(input,params){
      grid=new Int32Array(960);part=new Int32Array(384);bins=new Int32Array(192);
      z=new Int16Array(352);s=new Int32Array(10);
      index=params.index;tile=bitmap(input);active={known:0,pairs:0,peak:0,classCount:0};
      locked=here=null;
    },
    receive(e){
      const {pos,i,data}=e;
      if(pos===132)grid.set(data,80*i);
      if(pos===136)part.set(data,32*i);
      if(pos===141)bins.set(data,32*i);
      if(pos===60){z.set(data,i*8);active.known=i+1}
      if(pos===75){
        z.set(data,192+i);active.pairs=i+16;
        active.peak=i;
        for(let k=i+1;k<i+16;k++)if(z[k+192]>z[active.peak+192])active.peak=k;
      }
      if(pos===81){
        s[i]=e.score;active.classCount=i+1;
        active.peak=z.subarray(192).indexOf(Math.max(...z.subarray(192)));
      }
      Object.assign(e,active);
    },
    paint(e){
      here=e;
      if(!here?.pairs)locked=null;
      refresh();
      let max=1;const n=e?.classCount||0;
      for(let i=0;i<n;i++)max=Math.max(max,Math.abs(s[i]));
      scores.forEach(({row,bar,val},i)=>{
        const visible=i<n||(i===9&&n>0);
        row.classList.toggle('sk-win',e?.result===i);
        val.textContent=visible?s[i].toLocaleString('en-US'):'—';
        bar.style.width=(visible?50*Math.abs(s[i])/max:0)+'%';
        bar.style.left=(s[i]<0?50-50*Math.abs(s[i])/max:50)+'%';
        bar.style.background=s[i]<0?'#8d9e96':mint;
      });
      result.textContent=t('Prediction ','预测 ')+(e?.result??'—');
    }
  };
}
