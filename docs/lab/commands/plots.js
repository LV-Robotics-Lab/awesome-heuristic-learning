// Display only arrays already produced by the classifier. The input recording is
// available before the first step. Inspecting an old phase never reruns the FFT.
export function plot(root,t,name){
  const pick=root.querySelector('select'),canvas=root.querySelector('canvas'),output=root.querySelector('output');
  const labels=[t('Audio','波形'),t('Bands','频带'),t('Energy','能量'),t('Pooled','时间池化'),
    t('Features','特征'),t('Key','字节'),t('Weights','权重'),t('Scores','得分')];
  pick.add(new Option(t('Follow trace','跟随计算'),'-1'));
  labels.forEach((x,i)=>pick.add(new Option(x,i)));
  const g=canvas.getContext('2d'),clip=(i,n)=>Math.max(0,Math.min(n-1,i));
  let state,phase,pcm,id,cols,rows,col,row,values,w,h;
  const live=()=>state.active===false?0:clip((state.phase??0)-3,8);
  function info(){
    if(!values.length)return t('Empty input','空白输入');
    if(id===0){
      if(state.active===false)return t('Flat signal · skip FFT and scores','恒定信号 · 跳过频谱和评分');
      if(state.phase===1)return t('Default class 10 · silence','初始类别 10 · 静音');
      if(state.phase===2)return t('Variable signal · run FFT','信号有变化 · 进入频谱计算');
      if(state.phase===3)return t('Padded frames','补齐后分帧')+' · 50 × 320';
      return (state.signal?'x':'PCM')+'['+col+'] = '+(state.signal?values[col].toFixed(5):values[col]);
    }
    if(id===1||id===3)return (id===1?'a':'h')+'['+col+', '+(17-row)+'] = '+values[col*18+17-row].toFixed(4);
    if(id===2||id===4)return (id===2?'e':'f')+'['+col+'] = '+values[col].toFixed(4);
    if(id===5)return 'key['+col+'] = 0x'+values[col].toString(16).padStart(2,'0')+' · '+values[col];
    if(id===6)return 'W['+row+','+col+'] = '+values[row][col];
    return col+' · '+name(col)+' · '+values[col].toExponential(4);
  }
  function draw(){
    if(!state||!canvas.clientWidth||!canvas.clientHeight)return;
    w=canvas.clientWidth;h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,3);
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    const dx=w/cols,dy=h/rows;
    const fill=(color,x,y,a,b)=>{g.fillStyle=color;g.fillRect(x,y,a,b)};
    const border=(x,y,a,b)=>{g.lineWidth=1;g.strokeStyle='#fff';g.strokeRect(x,y,a,b)};
    if(id===0){
      const mid=h/2,scale=(mid-1)/Math.max(.00001,maxAbs(values));
      fill('#47524c',0,mid,w,1);
      for(let x=0;x<w;x++){
        let lo=0,hi=0;
        for(let j=Math.floor(x/dx);j<Math.ceil((x+1)/dx)&&j<cols;j++){
          lo=Math.min(lo,values[j]);hi=Math.max(hi,values[j]);
        }
        fill('#79d7ae',x,mid-hi*scale,1,Math.max(1,(hi-lo)*scale));
      }
      if(state.phase===3)for(let j=1;j<50;j++)fill('#b1d2c444',j*w/50,0,1,h);
      fill('#fb8950',col*dx,0,1,h);
    }else if(id===7||id===2){
      const scores=id===7,mid=scores?(h-16)/2:h,scale=(mid-2)/Math.max(1,maxAbs(values));
      fill('#515852',0,mid-1,w,1);
      g.font='11px system-ui';g.textAlign='center';
      for(let j=0;j<cols;j++){
        const best=scores&&state.phase>=11&&state.guess===j;
        const color=best?'#ff8959':values[j]<0?'#91b9ed':'#81dcb2';
        fill(color,j*dx+1,mid,dx-2,-values[j]*scale);
        if(scores){
          g.fillStyle=best?'#ffb18e':'#d6ddd9';
          g.fillText(dx>=37?name(j):j,(j+.5)*dx,h-3,dx-2);
        }
      }
      border(col*dx+.5,.5,dx-1,h-1);
    }else{
      const max=Math.max(.0001,id===6?Math.pow(2,63):maxAbs(values));
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        const v=id===6?Number(values[y][x]):rows===18?values[x*18+17-y]:values[x];
        g.globalAlpha=.08+.92*Math.sqrt(Math.abs(v)/max);
        fill(v<0?'#91b9ed':'#81dcb2',x*dx,y*dy,dx,dy);
      }
      g.globalAlpha=1;
      border(col*dx+.5,row*dy+.5,Math.max(1,dx-1),Math.max(1,dy-1));
      fill('#ff8959',col*dx,0,1,h);
    }
    output.textContent=info();canvas.ariaLabel=labels[id]+' · '+output.textContent;
    canvas.title=canvas.ariaLabel+' · '+t('Click or use arrows to inspect','点击或用方向键查看数值');
    if(id===6)canvas.title+=' · '+state.key[col]+'^'+(row+11)+' (int64)';
    root.dataset.plot=id;root.dataset.line=phase??-1;
  }
  function maxAbs(a){
    let m=0;for(const v of a)m=Math.max(m,Math.abs(v));return m;
  }
  function setup(){
    id=+pick.value<0?live():+pick.value;
    const list=[state.signal||pcm,state.bands,state.energy,state.pooled,state.features,state.key,state.weights,state.scores];
    for(let i=1;i<=list.length;i++)pick.options[i].disabled=!list[i-1];
    pick.options[0].textContent=t('Live','当前')+' · '+labels[live()];
    values=list[id];
    cols=[values.length,50,50,10,183,183,183,12][id]||1;
    rows=[1,18,1,18,1,1,12,1][id];
    col=id===7&&state.phase>=11?state.guess:0;
    row=rows===18?17:0;
    draw();
  }
  function move(x,y){col=clip(x,cols);row=clip(y,rows);draw()}
  pick.onchange=setup;
  canvas.onclick=event=>move(Math.floor(event.offsetX*cols/w),Math.floor(event.offsetY*rows/h));
  canvas.onkeydown=event=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if(!d)return;
    event.preventDefault();move(col+d[0]*(event.shiftKey?10:1),row+d[1]);
  };
  const resize=new ResizeObserver(draw);resize.observe(canvas);
  return {
    update(s,x){
      if(s===state&&phase===s.phase)return;
      if(s!==state)pick.value='-1';
      state=s;phase=s.phase;pcm=x;setup();
    },
    close(){resize.disconnect()}
  };
}
