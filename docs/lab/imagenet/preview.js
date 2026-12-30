// Draw the pixels consumed by the classifier, the gradient measurements, or
// the probability assigned to the strongest dictionary entry in each patch.
function bitmap(width,height,rgba){
  const img=document.createElement('canvas');
  img.width=width;img.height=height;
  img.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
  return img;
}
export function display(canvas,readout,t,onPattern){
  const ctx=canvas.getContext('2d');
  let crop,edge,map,mode='photo',pointer,overlay;
  function render(){
    if(!crop)return;
    const {width:w,height:h}=crop;
    ctx.clearRect(0,0,w,h);
    if(mode==='edge'&&edge){
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(edge,0,0,w,h);
      readout.textContent=t('Edge direction','主梯度方向')+' · '+edge.width+' × '+edge.height;
      return;
    }
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(crop,0,0);
    if(mode!=='map'||!map){
      readout.textContent=t('RGB crop','输入裁剪')+' · '+w+' × '+h;
      return;
    }
    // The first 480-pixel scale has a 3-pixel cell. Patch centers start
    // two cells into the image, including the sub-cell crop on the long axis.
    const ox=(w-3*(map.width+3))/2,oy=(h-3*(map.height+3))/2;
    ctx.drawImage(overlay,ox+4.5,oy+4.5,3*map.width,3*map.height);
    let [c,r]=pointer||[Math.floor(map.width/2),Math.floor(map.height/2)];
    const x=ox+c*3,y=oy+r*3;
    const k=r*map.width+c;
    ctx.lineWidth=5;ctx.strokeStyle='#102424';ctx.strokeRect(x,y,12,12);
    ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.strokeRect(x,y,12,12);
    onPattern(map.id[2*k+1]);
    readout.textContent=t('Pattern ','模式 ')+map.id[2*k+1]+' · '+
      (100*map.conf[2*k]).toFixed(1)+'% · ( '+c+', '+r+' )';
  }
  function probe(e){
    if(!map||mode!=='map')return;
    const {width:w,height:h}=crop;
    const b=canvas.getBoundingClientRect();
    const f=Math.min(b.width/w,b.height/h);
    const inside=(z,max)=>Math.min(max-1,Math.max(0,Math.floor(z+max/2)));
    pointer=[inside((e.clientX-b.left-b.width/2)/f/3,map.width),
             inside((e.clientY-b.top-b.height/2)/f/3,map.height)];
    render();
  }
  canvas.onpointermove=probe;canvas.onpointerdown=probe;
  canvas.onkeydown=e=>{
    if(!map||mode!=='map')return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!delta)return;
    e.preventDefault();
    const [x,y]=pointer||[Math.floor(map.width/2),Math.floor(map.height/2)];
    pointer=[Math.max(0,Math.min(map.width-1,x+delta[0])),
             Math.max(0,Math.min(map.height-1,y+delta[1]))];
    render();
  };
  return {
    clear(){
      crop=edge=map=overlay=pointer=null;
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
      crop=bitmap(width,height,rgba);render();
    },
    setEdges({width,height,rgba}){
      edge=bitmap(width,height,rgba);
      if(mode==='edge')render();
    },
    setMatches({width,height,data}){
      const conf=new Float32Array(data.buffer),id=new Int32Array(data.buffer);
      map={width,height,conf,id};
      const rgba=new Uint8ClampedArray(width*height*4);
      for(let i=0;i<width*height;i++){
        rgba[4*i]=255;rgba[4*i+1]=143;rgba[4*i+2]=52;
        rgba[4*i+3]=184*conf[2*i];
      }
      overlay=bitmap(width,height,rgba);
      if(mode==='map')render();
    },
    show(which){
      mode=which;canvas.tabIndex=which==='map'?0:-1;
      render();
    }
  };
}
