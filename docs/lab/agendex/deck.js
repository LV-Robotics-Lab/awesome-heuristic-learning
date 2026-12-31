import * as T from '../vendor/three.module.min.js';
import {alignmentValue} from './controls.js';

// The visual mesh comes directly from dynamic_grasping.scene.deck(). The
// material shows displacement of the sliding joint, not a clock animation.
function belt(mesh,g){
  const geo=mesh.geometry;
  const v=geo.attributes.position;
  geo.computeBoundingBox();
  const left=geo.boundingBox.min.x;
  const pitch=.075;
  const uv=[];
  for(let i=0;i<v.count;i++)uv.push((v.getX(i)-left)/g.width,v.getY(i)/pitch);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const tile=document.createElement('canvas');
  tile.width=1024;tile.height=160;
  const ctx=tile.getContext('2d');
  ctx.fillStyle='#326566';ctx.fillRect(0,0,1024,160);
  ctx.fillStyle='#274E51';ctx.fillRect(0,0,1024,4);
  ctx.fillStyle='#45787A';ctx.fillRect(0,4,1024,2);
  for(const edge of [0,1]){
    ctx.save();
    if(edge){ctx.translate(1024,0);ctx.scale(-1,1)}
    ctx.fillStyle='#203C42';ctx.fillRect(0,0,36,160);
    ctx.fillStyle='#90B8AE';ctx.fillRect(36,0,3,160);
    ctx.fillStyle='#A0C8B9';
    ctx.beginPath();ctx.moveTo(52,94);ctx.lineTo(72,62);ctx.lineTo(92,94);
    ctx.lineTo(72,77);ctx.fill();
    ctx.restore();
  }
  const map=new T.CanvasTexture(tile);
  map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  Object.assign(mesh.material,{map,flatShading:true,roughness:.91,metalness:.04});
  mesh.material.color.set(0xffffff);
  return travel=>{map.offset.y=travel/pitch};
}

function bowl(mesh){
  Object.assign(mesh.material,{metalness:.14,roughness:.27});
  const geo=mesh.geometry;
  geo.computeBoundingBox();
  const center=geo.boundingBox.getCenter(new T.Vector3());
  const p=geo.attributes.position,rim=[];
  for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-geo.boundingBox.max.z)<1e-6){
    rim.push(new T.Vector3().fromBufferAttribute(p,i));
  }
  const theta=v=>Math.atan2(v.y-center.y,v.x-center.x);
  rim.sort((a,b)=>theta(a)-theta(b));
  // Highlight the actual polygonal rim. No extra collision or visual lid.
  mesh.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(rim),
    new T.LineBasicMaterial({color:0x9ccfc2})));
  return ()=>{};
}

export function movingSupports(scene,view,initial,t,surface,dots){
  const entries=Object.entries(initial.decks).map(([id,{shape,environment,layout}])=>{
    const mesh=surface(shape),cloud=dots(environment,0x88c9bd,.0035);
    const update=initial.kind==='belt'?belt(mesh,layout):bowl(mesh);
    scene.add(mesh,cloud);
    return {id:+id,mesh,cloud,update};
  });
  const status=document.createElement('div');
  const title=document.createElement('span'),number=document.createElement('b');
  status.className='ag-sensing';
  status.append(title,number);view.append(status);
  function paint(frame,showCloud){
    const g=frame.grasp,c=g.control;
    for(const item of entries){
      item.mesh.visible=item.id===g.index&&!showCloud;
      item.cloud.visible=item.id===g.index&&showCloud;
      if(item.mesh.visible)item.update(g.travel);
    }
    let label,value;
    if(g.timeout){label=t('Time limit','超时');value='10 s'}
    else if(g.t<0){
      label=g.ready?t('Ready','已就绪'):t('Scan','扫描');
      value=g.checks?'#'+g.checks+' · 30 Hz':'30 Hz';
    }else if(initial.kind==='belt'&&c?.speed!=null){
      label=t('Estimate','估计杯速');value=(c.speed*1000).toFixed(1)+' mm/s';
    }else if(c?.stop==='register'){
      label=t('Alignment','对齐位移');value=alignmentValue(c,initial.zh);
    }else if(c?.offset){
      label=t('Correction','位置修正');
      value=(Math.hypot(...c.offset)*1000).toFixed(2)+' mm';
    }else{
      label=t('Observe','观测');value='t '+g.t+' · 120 Hz';
    }
    if(title.textContent!==label)title.textContent=label;
    if(number.textContent!==value)number.textContent=value;
  }
  return {paint,remove:()=>status.remove()};
}

export function motionInspector(view,initial,t){
  const [a,b]=initial.raw.split('# cloud_grasp/policy.py\n');
  const src=a.split('\n'),inner=['',...b.split('\n')];
  const rows={};
  function mount(index){
    const row=view.closest('.bench')?.querySelectorAll('.listing .comment')[index];
    if(!row)return null;
    const info=document.createElement('div');
    info.className='ag-grip-data';
    const values=document.createElement('code');
    const box=document.createElement('details'),title=document.createElement('summary');
    const sequence=document.createElement('pre');
    title.textContent=index===1?t('Python visits in ready()','ready() 执行行序'):
      t('Python visits in step()','step() 执行行序');
    box.append(title,sequence);info.append(values,box);row.append(info);
    box.addEventListener('toggle',()=>{if(box.open)reveal(rows[index])});
    return {info,box,values,sequence};
  }
  function reveal(row){
    row.sequence.textContent=(row.control?.lines||[]).map(n=>n<0?
      'policy.py L'+(-n)+'  '+inner[-n].trim():'L'+n+'  '+src[n].trim()).join('\n');
  }
  return frame=>{
    const g=frame.grasp,c=g.control;
    for(const index of [1,5]){
      const node=rows[index]??(rows[index]=mount(index));
      if(!node)continue;
      const show=c&&(index===1?g.t<0:g.t>=0);
      node.info.hidden=!show;
      if(!show){node.control=null;continue}
      if(node.control===c)continue;
      node.control=c;
      const mm=a=>'['+a.map(x=>(Math.abs(x)<5e-7?0:x*1000).toFixed(3)).join(', ')+'] mm';
      const record=[];
      if(index===1){
        record.push(t('Readiness check ','停稳检查 ')+g.checks);
        if(!c.flowing)record.push(t('Scans retained ','保留扫描 ')+c.scans+' / 10');
        record.push(g.ready?t('Begin control','开始控制'):t('Wait','等待'));
      }else{
        if(c.speed!=null&&c.belt){
          record.push(t('Estimate  ','估计杯速  ')+(1000*c.speed).toFixed(3)+' mm/s');
          record.push(t('Drive setting  ','传送带设定  ')+(1000*initial.decks[g.index].layout.speed).toFixed(1)+' mm/s');
        }
        if(c.stop==='register')record.push(t('Alignment  ','对齐位移  ')+alignmentValue(c,initial.zh));
        record.push(t('Mug centre  ','杯子中心  ')+mm(c.center));
        if(c.plan!=null)record.push(t('Plan at tick ','规划时刻 ')+c.plan+t(' · close at ',' · 闭合时刻 ')+c.close);
        if(c.offset)record.push(t('Correction  ','位置修正  ')+mm(c.offset));
        if(c.gain!=null)record.push(t('Wrap gain  ','包握增益  ')+c.gain.toFixed(4));
      }
      node.values.textContent=record.join('\n');
      if(node.box.open)reveal(node);
    }
  };
}
