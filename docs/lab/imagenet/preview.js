// The canvas and its detail panel only read completed work from the current
// inference. Never sample a future batch or send the truth label to the worker.
function surface(width,height,rgba){
  const img=document.createElement('canvas');
  img.width=width;img.height=height;
  if(rgba)img.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
  return img;
}
const fmt=n=>n.toLocaleString('en-US');
export function display(canvas,readout,t,onPattern){
  const ctx=canvas.getContext('2d');
  let crop,mode='photo',pointer,edge,firstEdge,map,inProgress,firstMap,point;
  function showPhoto(mirror=false){
    ctx.save();
    if(mirror){ctx.translate(crop.width,0);ctx.scale(-1,1)}
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(crop,0,0);
    ctx.restore();
  }
  function render(){
    if(!crop)return;
    const {width:w,height:h}=crop;
    ctx.clearRect(0,0,w,h);
    if(mode==='edge'&&edge){
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(edge,0,0,w,h);
      readout.textContent=t('Edges','边缘')+' · '+edge.width+' × '+edge.height;
      return;
    }
    if(mode!=='map'||!map||!map.stop){
      showPhoto();
      readout.textContent='RGB · '+w+' × '+h;
      return;
    }
    const {width:cols,height:rows,step,stop,side,overlay}=map;
    const ox=(w-step*(cols+3))/2,oy=(h-step*(rows+3))/2;
    ctx.save();
    // Mirroring acts on each descriptor. Keep the source coordinates fixed,
    // and show the horizontal reversal inside the actual descriptor inset.
    showPhoto();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(overlay,ox+1.5*step,oy+1.5*step,step*cols,step*rows);
    const done=stop===cols*rows;
    if(!done){
      const y=oy+(Math.floor(stop/cols)+1.5)*step;
      ctx.fillStyle='#09121069';ctx.fillRect(0,y,w,h-y);
      ctx.strokeStyle=side?'#96e5cf':'#ffc386';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
    }
    const k=pointer==null?point:Math.min(pointer,stop-1);
    const c=k%cols,r=Math.floor(k/cols);
    const x=ox+c*step,y=oy+r*step;
    ctx.lineWidth=5;ctx.strokeStyle='#102424';ctx.strokeRect(x,y,4*step,4*step);
    ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.strokeRect(x,y,4*step,4*step);
    ctx.restore();
    onPattern(map.id[2*k+1]);
    readout.textContent=t('Pattern ','模式 ')+map.id[2*k+1]+' · '+
      (100*map.conf[2*k]).toFixed(1)+'%'+(pointer==null?'':' · ('+c+','+r+')');
  }
  function probe(e){
    if(!map||mode!=='map'||canvas.tabIndex!==0)return;
    const {width:w,height:h}=crop;
    const b=canvas.getBoundingClientRect();
    const f=Math.min(b.width/w,b.height/h);
    const inside=(z,max)=>Math.min(max-1,Math.max(0,Math.floor(z+max/2)));
    const c=inside((e.clientX-b.left-b.width/2)/f/map.step,map.width);
    const r=inside((e.clientY-b.top-b.height/2)/f/map.step,map.height);
    pointer=r*map.width+c;
    render();
  }
  canvas.onpointermove=probe;canvas.onpointerdown=probe;
  canvas.onkeydown=e=>{
    if(!map||mode!=='map')return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!delta)return;
    e.preventDefault();
    const {width:w,height:h}=map;
    const k=pointer??point;
    pointer=Math.max(0,Math.min(h-1,Math.floor(k/w)+delta[1]))*w+
      Math.max(0,Math.min(w-1,k%w+delta[0]));
    render();
  };
  return {
    clear(){
      crop=edge=firstEdge=map=inProgress=firstMap=pointer=point=null;
      mode='photo';canvas.tabIndex=-1;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      readout.textContent='';
    },
    setImage({width,height,data}){
      canvas.width=width;canvas.height=height;
      const rgba=new Uint8ClampedArray(width*height*4);
      for(let i=0,k=0;i<data.length;i+=3){
        rgba[k++]=data[i];rgba[k++]=data[i+1];rgba[k++]=data[i+2];rgba[k++]=255;
      }
      crop=surface(width,height,rgba);render();
    },
    input(){return crop},
    setEdges({width,height,rgba}){
      edge=surface(width,height,rgba);
      firstEdge??=edge;
      return edge;
    },
    accumulate({batch,n,side}){
      const {width,height,start,stop,data}=batch;
      if(!start){
        const buf=new ArrayBuffer(width*height*8);
        inProgress={width,height,side,step:1440/n,id:new Int32Array(buf),conf:new Float32Array(buf),
          overlay:surface(width,height),data:new Uint8Array(buf)};
        firstMap??=inProgress;
      }
      map=inProgress;
      map.data.set(data,8*start);map.stop=stop;
      const row=Math.floor(start/width),end=Math.ceil(stop/width);
      const c=map.overlay.getContext('2d'),tile=c.getImageData(0,row,width,end-row);
      const pixels=tile.data;
      for(let i=start;i<stop;i++){
        const j=(i-row*width)*4;
        pixels[j]=side?58:255;pixels[j+1]=side?213:138;pixels[j+2]=side?197:48;
        pixels[j+3]=205*Math.sqrt(map.conf[2*i]);
      }
      c.putImageData(tile,0,row);
      // Pick the actual middle descriptor of this completed batch, near
      // the central column when the batch includes one or more full rows.
      const mid=Math.floor((start+stop-1)/2);
      const center=(Math.floor(mid/width)*width)+Math.floor(width/2);
      point=center>=start&&center<stop?center:mid;
      pointer=null;
      const step=map.step;
      return {col:point%width,row:Math.floor(point/width),step,
        word:map.id[point*2+1],conf:map.conf[point*2],
        x:(crop.width-(width+3)*step)/2+(point%width)*step,
        y:(crop.height-(height+3)*step)/2+Math.floor(point/width)*step};
    },
    show(which,auto=false){
      mode=which;
      if(!auto){
        if(mode==='edge'&&firstEdge)edge=firstEdge;
        if(mode==='map'&&firstMap){
          map=firstMap;pointer=null;
          point=Math.min(map.stop-1,Math.floor(map.height/2)*map.width+Math.floor(map.width/2));
        }
      }
      canvas.tabIndex=which==='map'&&!auto?0:-1;
      render();
    }
  };
}

// The inset is intentionally separate from the input canvas. A map of
// descriptor indices or coefficients is not a class activation map.
export function pipeline(root,t,photo,layer){
  const $=s=>root.querySelector(s);
  const live=$('.im-live'),caption=$('.im-summary'),ranks=$('.im-ranks'),truth=$('.im-truth');
  const title=$('.im-live-title'),number=$('.im-live-number'),text=$('.im-live-detail');
  const plot=$('.im-live canvas'),ctx=plot.getContext('2d');
  const steps=[...root.querySelectorAll('.im-stages span')];
  const w=plot.width,h=plot.height;
  let fields=[],colors;
  const brief=(headline,value,note,summary)=>{
    title.textContent=headline;number.textContent=value;text.textContent=note;
    caption.textContent=summary;
  };
  function phase(index,done=0){
    steps.forEach((el,i)=>{
      const v=i<index?1:i===index?done:0;
      el.style.setProperty('--done',100*v+'%');
      el.classList.toggle('current',i===index);
    });
  }
  function clear(){
    fields=[];colors=null;live.hidden=false;ranks.hidden=truth.hidden=true;
    title.textContent=number.textContent=text.textContent=caption.textContent='';
    ctx.clearRect(0,0,w,h);phase(-1);delete root.dataset.stage;delete root.dataset.pending;
  }
  function channels(){
    if(colors)return;
    const crop=photo.input();
    const tw=Math.floor((w-8)/3);
    const temp=surface(tw,h),c=temp.getContext('2d');
    const s=Math.min(tw/crop.width,h/crop.height);
    const hh=crop.height*s,ww=crop.width*s;
    c.drawImage(crop,(tw-ww)/2,(h-hh)/2,ww,hh);
    ctx.clearRect(0,0,w,h);
    for(let k=0;k<3;k++){
      const d=c.getImageData(0,0,tw,h);
      for(let i=0;i<d.data.length;i+=4){
        d.data[i+(k+1)%3]*=.18;d.data[i+(k+2)%3]*=.18;
      }
      ctx.putImageData(d,k*(tw+4),0);
    }
    colors=true;
  }
  function matrix(values,signed){
    const max=Math.max(1e-9,...values.map(Math.abs));
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<values.length;i++){
      const a=Math.sqrt(Math.abs(values[i])/max);
      const x=i%32*w/32,y=Math.floor(i/32)*h/31;
      ctx.fillStyle=values[i]<0?'rgba(94,205,195,'+a+')':'rgba(255,143,78,'+a+')';
      ctx.fillRect(x,y,w/32-.55,h/31-.55);
    }
    brief(signed?t('Centered features','特征去中心'):t('Pooled signature','合并特征'),
      signed?'q[0:992]':'992 × 241',
      signed?t('Orange +    Teal −','橙色正值 · 青色负值'):t('Energy by pattern','各模式的响应强度'),
      signed?t('Subtract the training mean and normalize the vector.','减去训练均值，把向量归一化。'):
        t('Both views contribute to 239,072 features.','两种视角合并为 239,072 个特征。'));
  }
  function edgeTiles(k){
    const tw=w/3,th=h/3;
    ctx.clearRect(0,0,w,h);
    ctx.imageSmoothingEnabled=false;
    for(let i=0;i<9;i++){
      const x=i%3*tw,y=Math.floor(i/3)*th;
      ctx.fillStyle='#2b322f';ctx.fillRect(x+3,y+3,tw-6,th-6);
      if(fields[i])ctx.drawImage(fields[i],x+4,y+4,tw-8,th-8);
      if(k===i){
        ctx.strokeStyle='#ff975e';ctx.lineWidth=3;ctx.strokeRect(x+2,y+2,tw-4,th-4);
      }
    }
  }
  function patch(p,side){
    ctx.clearRect(0,0,w,h);
    const size=h-6;
    ctx.save();ctx.translate(w/2,h/2);
    if(side)ctx.scale(-1,1);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(photo.input(),p.x,p.y,4*p.step,4*p.step,-size/2,-size/2,size,size);
    ctx.strokeStyle='rgba(255,255,255,.68)';ctx.lineWidth=1;
    for(let i=0;i<=4;i++){
      const k=-size/2+size*i/4;
      ctx.beginPath();ctx.moveTo(k,-size/2);ctx.lineTo(k,size/2);
      ctx.moveTo(-size/2,k);ctx.lineTo(size/2,k);ctx.stroke();
    }
    ctx.restore();
  }
  function input(){
    channels();
    brief(t('Input channels','输入通道'),'R · G · B',
      photo.input().width+' × '+photo.input().height,
      t('One photograph enters the classifier.','分类器只读取当前这张照片。'));
  }
  function loading(line,count,total){
    if(!photo.input())return;
    const dict=line===4;
    // Keep the last measured edge grids or pooled field on screen while
    // the next operation awaits its own checkpoint bytes.
    root.dataset.pending=line;
    const status=count===total?t('Checking','校验中'):Math.floor(100*count/total)+'%';
    caption.textContent=dict?
      t('Nine edge grids ready. Pattern dictionary ','九个尺度已提取。模式字典 ')+status:
      t('Pooled features ready. Class weights ','图像特征已汇总。分类权重 ')+status;
  }
  function unavailable(){
    delete root.dataset.pending;
    if(!photo.input())return;
    brief(t('Weights unavailable','参数未就绪'),'—',t('Retry or load data.pt','重试或载入 data.pt'),
      t('The program stopped before producing a prediction.','程序已停止，尚未给出预测。'));
  }
  function draw(e){
    delete root.dataset.pending;
    root.dataset.stage=e.line;
    live.hidden=e.line>=8;
    if(e.line<8)ranks.hidden=truth.hidden=true;
    switch(e.line){
      case 0:phase(0,.15);input();break;
      case 1:
        phase(0,1);
        brief(e.cached?t('Weights in memory','已载入参数'):t('Reading weights','读取权重'),
          'RGB',t('9 image scales','9 个图像尺度'),
          t('The next step reads only the photo.','下一步只需使用当前照片。'));break;
      case 2:
        phase(1,e.k/9);edgeTiles(e.k);
        brief(t('Resize','选择尺度'),e.n+' px',t('Short side','短边'),
          t('Scale ','尺度 ')+(e.k+1)+' / 9');break;
      case 3:
        fields[e.k]=photo.setEdges(e.edge);layer('edge',true);
        edgeTiles(e.k);phase(1,(e.k+1)/9);
        brief(t('Edge directions','边缘方向'),(e.k+1)+' / 9',fmt(e.count)+t(' patches',' 个图块'),
          t('Hue shows direction. Brightness shows edge strength.','颜色表示方向，亮度表示边缘强度。'));break;
      case 4:
        layer('photo',true);phase(2,e.side*.5);
        ctx.clearRect(0,0,w,h);
        ctx.save();if(e.side){ctx.translate(w,0);ctx.scale(-1,1)}
        ctx.drawImage(photo.input(),0,0,w,h);ctx.restore();
        brief(e.side?t('Mirror pass','镜像匹配'):t('Original pass','原图匹配'),
          e.side?'2 / 2':'1 / 2',fmt(e.total)+t(' patches',' 个图块'),
          t('Each patch votes across 992 learned patterns.','每个图块给 992 个已学习模式分配权重。'));break;
      case 5:{
        const p=photo.accumulate(e);
        patch(p,e.side);layer('map',true);phase(2,(e.side+e.done/e.total)/2);
        brief(e.side?t('Mirrored patch','镜像图块'):t('Original patch','原始图块'),
          fmt(e.done),'/ '+fmt(e.total)+' · '+e.n+' px',
          t('The inset enlarges the outlined 4 × 4 cells.','小图放大了白框里的 4 × 4 个格子。'));break;
      }
      case 6:phase(3,.5);layer('photo',true);matrix(e.field,false);break;
      case 7:layer('photo',true);phase(3,1);matrix(e.field,true);break;
      case 8:phase(4,.8*e.done/1000);break;
      case 9:phase(4,.86);break;
      case 10:phase(4,1);break;
      case 11:phase(5,1);layer('photo',true);break;
    }
  }
  return {clear,draw,input,loading,unavailable};
}
