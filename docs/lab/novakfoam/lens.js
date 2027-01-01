// Only camera pixels and policy outputs enter these canvases. No object truth.
const palette=[[31,47,47],[64,144,236],[248,199,51],[249,98,73]];
const colors=new Map([['J','#67b3ff'],['E','#ff8a76'],['P','#ff8a76'],['A','#f5d060']]);
function bitmap(w,h,data,mask){
  const pic=document.createElement('canvas');pic.width=w;pic.height=h;
  const g=pic.getContext('2d'),img=g.createImageData(w,h);
  if(mask){
    for(let i=0,p=0;i<data.length;i++){
      const c=palette[data[i]];
      img.data[p++]=c[0];img.data[p++]=c[1];img.data[p++]=c[2];img.data[p++]=255;
    }
  }else{
    for(let i=0,p=0;i<data.length;){
      img.data[p++]=data[i++];img.data[p++]=data[i++];img.data[p++]=data[i++];img.data[p++]=255;
    }
  }
  g.putImageData(img,0,0);
  return pic;
}

function fitView(g,event,w,h){
  const n=event.width,d=event.pixels,at=i=>(d[i>>3]>>(7-(i&7)))&1;
  const patches=['#172622','#ff8e50','#52c7ad','#fffdf4'];
  const span=Math.min(w,h)*1.22/n;
  g.fillStyle=patches[0];g.fillRect(0,0,w,h);
  for(let i=0;i<n*n;i++){
    const label=at(i)+2*at(i+n*n);
    if(!label)continue;
    g.fillStyle=patches[label];g.fillRect((i%n-n/2)*span+w/2,(Math.floor(i/n)-n/2)*span+h/2,span+.1,span+.1);
  }
  g.fillStyle='#dcecdf';g.font='bold 32px system-ui';g.fillText(event.letter,16,42);
  g.textAlign='right';g.font='24px system-ui';g.fillText('IoU '+event.overlap.toFixed(3),w-14,h-16);
}
function draw(canvas,view,state,goals,t,detail){
  const g=canvas.getContext('2d');
  const image=view==='rgb'?state?.photo:state?.mask;
  const lm=Object.keys(goals),pa=lm.length===2;
  const rect=view!=='rgb',w=rect?(pa?490:440):384,h=rect?(pa?330:300):216;
  const cx=w/2,cy=pa?360:340,radius=pa?25:15;
  const ratio=detail?2:1;
  canvas.width=w*ratio;canvas.height=h*ratio;
  g.scale(ratio,ratio);
  g.fillStyle='#14201e';g.fillRect(0,0,w,h);
  if(rect&&state?.e.kind==='fit'){fitView(g,state.e,w,h);return}
  if(!image){
    g.fillStyle='#cfdfd9';g.textAlign='center';g.font='22px system-ui';
    g.fillText(t('Awaiting exposure','等待相机拍照'),w/2,h/2+7);return;
  }
  g.drawImage(bitmap(w,h,image,rect),0,0);
  if(!rect)return;
  if(detail){
    g.setLineDash([3,4]);g.strokeStyle='#b3ccc8';g.lineWidth=1.4;
    for(const l of lm){
      const [x,y]=goals[l];
      g.beginPath();g.arc(cx-y,cy-x,radius,0,Math.PI*2);g.stroke();
    }
    g.setLineDash([]);
  }
  const p=state.plan;
  if(p&&state.e.mode==='before'){
    const [a,b]=p.src_pose||p.src,[x,y]=p.dst_pose||p.dst;
    g.save();g.translate(cx-b,cy-a);
    g.rotate(Math.atan2(a-x,b-y));
    const len=Math.hypot(a-x,b-y);
    if(len>4){
      g.beginPath();g.moveTo(0,0);g.lineTo(len,0);
      g.lineTo(len-8,-6);g.moveTo(len,0);g.lineTo(len-8,6);
      g.strokeStyle='#0c201f';g.lineWidth=6;g.lineCap='round';g.stroke();
      g.strokeStyle='#fcfffa';g.lineWidth=2.3;g.stroke();
    }
    g.restore();
  }
  if(!state.found)return;
  for(const [l,d] of Object.entries(state.found)){
    const x=cx-d.y,y=cy-d.x;
    g.fillStyle='#101716';g.beginPath();g.arc(x,y,4.5,0,Math.PI*2);g.fill();
    g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke();
    if(!detail)continue;
    const theta=-d.yaw*Math.PI/180;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.sin(theta)*23,y-Math.cos(theta)*23);g.stroke();
    const xx=Math.max(14,Math.min(w-14,x)),yy=y<39?y+34:y-34;
    g.fillStyle='#060e0f';g.beginPath();g.arc(xx,yy,11,0,Math.PI*2);g.fill();
    g.fillStyle=colors.get(l);g.textAlign='center';g.textBaseline='middle';g.font='bold 15px system-ui';
    g.fillText(l,xx,yy+.5);
  }
}

export function lens(api,calib){
  const {$,t}=api;
  const small=$('.nf-preview canvas'),large=$('.nf-photo');
  const goals=calib.goal_poses_mm_deg;
  let prior=null;
  return function update(s,choice){
    const auto=choice==='colors'?'rgb':s?.mask?'colors':'rgb';
    const detail=choice==='rgb'||choice==='colors';
    const which=detail?choice:auto;
    const parts=[s?.photo,s?.mask,s?.found,s?.plan,s?.e.kind==='fit'?s.e:null,which,detail];
    if(prior&&parts.every((v,i)=>prior[i]===v))return;
    prior=parts;
    draw(small,auto,s,goals,t,false);
    if(detail)draw(large,which,s,goals,t,true);
    const matching=s?.e.kind==='fit';
    $('.nf-shot').textContent=matching&&auto==='colors'?t('Template · ','模板 · ')+s.e.letter:(auto==='rgb'?t('Camera','相机'):t('Color masks','颜色掩膜'))+(s?.e.frame?' #'+s.e.frame:'');
    $('.nf-image-text').textContent=which==='rgb'?t('Input 1,280 × 720 · preview 384 × 216','输入 1,280 × 720 · 预览 384 × 216'):
      matching?t('White overlap · orange pixels · teal template','白色重合 · 橙色实测 · 青色模板'):
      t('1 mm / px · dots mark detections · circles mark goals','1 毫米 / 像素 · 点为检测中心，圆圈为目标');
  };
}
