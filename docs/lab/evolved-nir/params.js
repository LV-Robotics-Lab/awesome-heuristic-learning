import {number} from './guide.js';

// This panel reads the actual Float32 arrays and high/low pairs on demand.
// The caller selects array paths by the index in the manifest, never by eval.
export function values(spec,buffer){
  const shape=spec.shape;
  const n=shape.reduce((a,b)=>a*b,1);
  const high=new Float32Array(buffer,spec.offset,n);
  if(spec.residual_offset==null)return high;
  const low=new Float32Array(buffer,spec.residual_offset,n);
  return Float64Array.from(high,(v,i)=>v+low[i]);
}
function list(path,obj,out){
  if(typeof obj==='number'||obj?.shape){out.push([path,obj]);return}
  for(const [k,v] of Object.entries(obj)){
    list(path+(Array.isArray(obj)?'['+k+']':path?'.'+k:k),v,out);
  }
}
export function params({$,t},info){
  const key=$('.nr-array'),jump=$('.nr-offset'),rows=$('.nr-rows'),readout=$('.nr-coef');
  const caption=$('.nr-pcaption'),note=$('.nr-pnote'),size=$('.nr-pcount');
  let current='',fields=[],spec,arr,selected=0;
  function show(){
    const cols=spec.shape?.[1]||1;
    const row=Math.floor(selected/cols),col=selected%cols;
    readout.textContent=(cols>1?'['+row+', '+col+']':'['+selected+']')+' = '+arr[selected];
    readout.title=readout.textContent;
    jump.value=selected;
    const start=Math.max(0,Math.min(Math.floor(selected/16)*16,arr.length-16));
    rows.replaceChildren();
    for(let i=start;i<Math.min(start+16,arr.length);i++){
      const b=document.createElement('button');
      b.type='button';b.textContent=arr[i]===0?'0':arr[i].toPrecision(4);
      b.title='['+i+'] '+arr[i];
      b.setAttribute('aria-pressed',String(i===selected));
      b.onclick=()=>{selected=i;show();rows.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
      rows.append(b);
    }
  }
  function choose(idx){
    spec=fields[idx][1];
    arr=typeof spec==='number'?[spec]:values(spec,info.bytes);
    selected=0;
    jump.max=arr.length-1;jump.disabled=arr.length===1;
    const detail=typeof spec==='number'?t('Scalar','标量'):
      spec.shape.join(' × ')+' · '+(spec.residual_offset==null?'Float32':'Float32 + Float32')+
      ' · '+spec.offset+' B';
    caption.textContent=detail;
    note.textContent=t('Select an array and a zero-based offset. The grid shows up to 16 values at a time.',
      '选择参数名与从 0 开始的下标，每次至多显示连续 16 个数值。');
    show();
  }
  key.onchange=()=>choose(+key.value);
  jump.oninput=()=>{
    if(jump.value!==''&&jump.validity.valid){selected=+jump.value;show()}
  };
  jump.onchange=show;
  for(const direction of [-1,1]){
    $(direction<0?'.nr-before':'.nr-after').onclick=()=>{
      selected=Math.max(0,Math.min(arr.length-1,selected+direction*16));show();
    };
  }
  return (cfg,channel)=>{
    const id=cfg.dataset+'.'+cfg.target;
    const model=info.weights_manifest.models[id];
    if(id!==current){
      current=id;fields=[];list('',model,fields);
      key.replaceChildren();
      fields.forEach(([label,node],i)=>key.add(new Option(label+(node.shape?' · '+node.shape.join('×'):''),i)));
      size.textContent=t('Browser weights','浏览器权重')+' · '+info.bytes.byteLength.toLocaleString('en-US')+' B';
      choose(0);
    }
    $('.nr-normal').textContent='my '+number(model.my)+' · sy '+number(model.sy)+' · '+t('shift ±','偏移 ±')+number(model.slip);
    $('.nr-local').textContent='m['+channel+'] '+number(values(model.m,info.bytes)[channel])+
      ' · '+t('spike cutoff ','尖峰阈值 ')+number(values(model.spike,info.bytes)[channel]);
  };
}
