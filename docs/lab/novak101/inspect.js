import {fmt,vec,stage,verdict} from './guide.js';

const width=960,height=540,size=width*height*3;
function drawRGB(ctx,pixels,start){
  const img=ctx.createImageData(width,height),a=img.data;
  for(let i=0,j=start;i<a.length;i+=4,j+=3){
    a[i]=pixels[j];a[i+1]=pixels[j+1];a[i+2]=pixels[j+2];a[i+3]=255;
  }
  ctx.putImageData(img,0,0);
}
function mark(ctx,uv,color){
  const [x,y]=uv;
  ctx.beginPath();ctx.moveTo(x-10,y);ctx.lineTo(x+10,y);ctx.moveTo(x,y-10);ctx.lineTo(x,y+10);
  ctx.lineWidth=6;ctx.strokeStyle='#122022';ctx.stroke();
  ctx.lineWidth=3;ctx.strokeStyle=color;ctx.stroke();
}
function inverse(m,[x,y]){
  const [a,b,c]=m[0],[d,e,f]=m[1];
  const det=a*e-b*d;
  return [(e*(x-c)-b*(y-f))/det,(-d*(x-c)+a*(y-f))/det];
}

export function sensor(api,t,calibration){
  const {$,all,pause}=api,canvas=$('.nv-photo canvas'),ctx=canvas.getContext('2d');
  const readout=$('.nv-pixel'),tabs=all('[data-nv-input]'),overlay=$('.nv-mark');
  const select=$('.nv-photo span'),info=$('.nv-frame');
  let key='top',show=true,s=null,x=340,y=290,cache;
  const [a,b,r,h]=calibration.roi;
  const w=r-a;
  function value(){
    if(!s?.pixels||canvas.hidden)return;
    const i=(key==='front'?0:size)+3*(y*width+x),v=Array.from(s.pixels.subarray(i,i+3));
    const f=s.filtered?.mask?.[(y-b)*w+x-a];
    readout.querySelector('i').style.background='rgb('+v.join(',')+')';
    readout.querySelector('output').textContent='('+x+', '+y+')  RGB '+v.join(' ')+
      (key==='mask'&&x>=a&&x<r&&y>=b&&y<h?' · M '+f:'');
    const hash=s.digests[key==='front'?0:1];
    readout.title=hash;
    readout.querySelector('small').textContent='SHA '+hash.slice(0,9);
  }
  function paint(state,force=false){
    s=state;
    for(const b of tabs)b.setAttribute('aria-pressed',String(key===b.dataset.nvInput));
    overlay.hidden=key==='front';overlay.setAttribute('aria-pressed',String(show));
    const ready=!!s?.pixels&&(key!=='mask'||!!s?.filtered?.mask);
    readout.hidden=canvas.hidden=!ready;select.hidden=ready;
    if(!ready){
      select.textContent=s?.pixels?t('Advance to a threshold operation.','继续运行到阈值处理。'):
        t('Advance to the two camera reads.','继续运行，读取双路相机。');
      info.textContent=t('Captured once after the 0.30 s reset.','在静置 0.30 秒后采样一次。');cache=null;return;
    }
    const next=[s.pixels,key,show,s.filtered,s.boxes,s.pick,s.place];
    if(!force&&cache&&cache.every((v,i)=>v===next[i]))return;
    cache=next;
    drawRGB(ctx,s.pixels,key==='front'?0:size);
    if(key==='mask'){
      ctx.fillStyle='rgba(6,15,17,.76)';ctx.fillRect(0,0,width,height);
      const img=ctx.createImageData(w,h-b);
      for(let i=0;i<s.filtered.mask.length;i++){
        const v=s.filtered.mask[i]?255:0;
        img.data.set([v,v,v,255],i*4);
      }
      ctx.putImageData(img,a,b);
    }
    if(show&&key!=='front'){
      ctx.lineWidth=2;ctx.strokeStyle='#ffbe75';ctx.strokeRect(a,b,w,h-b);
      for(const v of Object.values(s.boxes||{})){
        ctx.strokeStyle=v.target==='part_area'?'#00c198':'#168bff';
        ctx.beginPath();for(const [u,y] of v.contour)ctx.lineTo(u,y);
        ctx.closePath();ctx.stroke();
      }
      if(s.pick)mark(ctx,inverse(calibration.uv_to_mm,s.pick),'#ffa053');
      if(s.place)mark(ctx,inverse(calibration.uv_to_mm,s.place),'#ff9654');
    }
    info.textContent=key==='front'?t('Front · frame check only','正面 · 仅验图')+' · σ '+fmt(s.std,2):
      key==='mask'?s.filtered.value+' · '+t('Inside the calibrated crop','标定区域内'):
      t('Reset RGB · 0.30 s · amber marks show the planned grip and drop.','初始 RGB · 0.30 秒 · 橙色十字表示规划的抓点和放置点。');
    value();
  }
  canvas.onpointerdown=e=>{
    pause();
    const m=canvas.getBoundingClientRect();
    x=Math.max(0,Math.min(width-1,Math.floor((e.clientX-m.left)*width/m.width)));
    y=Math.max(0,Math.min(height-1,Math.floor((e.clientY-m.top)*height/m.height)));
    value();
  };
  for(const el of tabs)el.onclick=()=>{key=el.dataset.nvInput;paint(s,true)};
  overlay.onclick=()=>{show=!show;paint(s,true)};
  return paint;
}

export function instruments(api,t){
  const {$}=api;
  const names=[t('Pan','底座'),t('Shoulder','肩部'),t('Elbow','肘部'),t('Pitch','腕俯仰'),t('Roll','腕转'),t('Jaw','夹爪')];
  const rows=names.map((name,i)=>{
    const r=$('.nv-axes tbody').insertRow();
    r.insertCell().textContent=(i+1)+' · '+name;
    return [r.insertCell(),r.insertCell(),r.insertCell()];
  });
  return s=>{
    if(!s)return;
    rows.forEach((cells,i)=>{
      cells[0].textContent=fmt(s.ctrl[i]*180/Math.PI,2)+'°';
      cells[1].textContent=fmt(s.pose.q[i]*180/Math.PI,2)+'°';
      cells[2].textContent=fmt(s.pose.speed[i],4);
    });
    $('.nv-rate').textContent=t('Maximum command speed ','最大指令速度 ')+fmt(s.speed,2)+' ticks/s'+
      (s.e.kind==='command'?t(' · before integration',' · 尚未积分'):'');
    $('.nv-location').textContent=t('Vision XY ','视觉 XY ')+vec(s.estimate?.slice(0,2),2)+
      ' mm · '+t('yaw ','偏航 ')+fmt(s.estimate?.[2])+'° · '+t('pad ','垫面 ')+vec(s.estimate?.slice(3),2)+' mm';
    $('.nv-width').textContent=s.widths?t('End widths (+ / −) ','两端宽度（正 / 负） ')+
      vec([s.widths[1],s.widths[-1]],2)+' mm':'';
    $('.nv-planned').textContent=s.e.kind==='split'?stage(s.e.stage,t)+' · '+t('IK sample XYZ ','逆解采样 XYZ ')+
      vec(s.e.xyz,2)+' mm · '+t('goal ','目标 ')+vec(s.e.end,2)+' mm':
      t('Target XY · grip ','目标 XY · 抓点 ')+vec(s.pick,2)+' mm · '+t('drop ','放置点 ')+vec(s.place,2)+' mm';
    $('.nv-manifold').textContent=t('Object contact pairs','工件接触配对')+' · '+
      ([...new Set(s.contacts.map(([g,b])=>g+' ↔ '+(b||t('unnamed','无名称'))))].join(' / ')||'—');
  };
}

export function score(api,t,reference,change){
  const {$,bench}=api;
  let last;
  const grid=$('.nv-refs'),rules=$('.nv-rules');
  const names={v2:t('Final','末版'),v1:t('Initial','初版')};
  const shape={v2:t('Two lugs','双耳'),v1:t('Solid','单块')};
  const ruleLabels=[t('Lift ≥ 45 mm','峰高 ≥ 45 mm'),t('Pad contact','接触垫面'),
    t('Both margins > 0','双向余量 > 0'),t('Rzz > 0.99','竖直度 > 0.99'),t('‖v‖ < 0.05','速度范数 < 0.05')];
  const rows=ruleLabels.map(name=>{
    const row=document.createElement('div'),label=document.createElement('span'),text=document.createElement('output');
    label.textContent=name;row.append(label,text);rules.append(row);return text;
  });
  const state=(node,pass)=>{node.dataset.result=pass==null?'':pass?'pass':'fail'};
  $('.nv-bound').textContent=t('Changing the collision model changes both the gap and inertia. For each policy, all 45 paired starts gave identical motor commands across the two models on the reference system. The final policy also changes vision and the route. Both reported hardware trials failed. The intermediate policy’s source was absent from these releases.',
    '切换碰撞模型会同时改变空槽和惯量。实测每版策略的 45 对开局在两种模型上发出的指令逐位相同。末版策略还改变了视觉和路径。作者公开的两次真机尝试均失败，这两次发布均未包含中间策略的源码。');
  return (s,c,info)=>{
    if(!s)return;
    const key=c.seed+(c.flip?'r':'');
    if(last!==c){
      last=c;grid.replaceChildren();
      for(const g of ['v1','v2'])for(const p of ['v1','v2']){
        const v=reference[key][g+'-'+p],item=document.createElement('button');
        item.type='button';
        item.setAttribute('aria-pressed',String(c.geometry===g&&c.program===p));
        const title=document.createElement('span'),desc=document.createElement('output');
        title.textContent=names[p]+' · '+shape[g];
        desc.textContent=verdict(v.pass,t)+' · '+fmt(v.height,2)+' mm';
        state(desc,v.pass);item.append(title,desc);
        item.onclick=()=>change({...c,geometry:g,program:p},'end');
        grid.append(item);
      }
      const ref=reference[key][c.geometry+'-'+c.program];
      $('.nv-legend').textContent=(ref.published?t('This pairing has a published per-seed result.','此组合有作者逐局记录。'):
        t('Extra independent run for this pairing and orientation.','这一组合和朝向为独立补测。'))+
        t(' Paired jaw samples ',' 双爪同时接触采样 ')+ref.contactFrames+t(' · native.',' 次（原生）。');
      $('.nv-environment').textContent='CPython '+info.versions[0]+' · NumPy '+info.versions[1]+
        ' · OpenCV '+info.versions[2]+' · MuJoCo 3.15.0 · '+(info.live?'JSPI':t('computed review','计算后回看'));
    }
    const v=s.judge,margin=s.margin?.margin,hit=s.touch?.touch;
    const values=[fmt(s.peak,2)+' mm',hit==null?'—':hit?t('Yes','是'):t('No','否'),
      margin?vec(margin,3)+' mm':'—',fmt(v?.upright,5),fmt(v?.velocity,5)];
    const ok=[s.peak>=45,hit,margin?.every(d=>d>0),v?.upright>.99,v?.velocity<.05];
    rows.forEach((node,i)=>{
      node.textContent=values[i];
      state(node,v?ok[i]:null);
    });
    const now=$('.nv-here');
    now.textContent=t('This simulation','本次仿真')+' · '+(v?verdict(v.passed,t):t('in progress','尚未结束'));
    state(now,v?.passed);
    $('.nv-why').textContent=t('Both jaws on the part ','双爪同时触件 ')+s.both+
      t(' samples · one sample every 20 ms.',' 次，每 20 毫秒采样一次。');
    bench.dataset.nvVerdict=v?String(v.passed):'';
  };
}
