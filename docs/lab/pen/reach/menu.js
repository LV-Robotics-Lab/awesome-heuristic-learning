import {plan} from './options.js?v=reach22';

const fixed=(x,n=3)=>x==null?'—':x.toFixed(n);
const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const sequence=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const posesAt=(poses,j,p)=>.014*((poses.charCodeAt(8*j+p)+26)%226-127);

export function reachControls(search,t,svg){
  const grip=search.get('grip');
  if(!/^reach(-wide)?(-base)?$/.test(grip))return null;
  if(!document.querySelector('link[data-reach]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.dataset.reach='';link.href=new URL('./reach.css',import.meta.url);
    document.head.append(link);
  }
  const cfg=plan(grip),isNew=cfg.name==='1000b',menu=grip.replace(/-base$/,'');
  const requested=Number(search.get('seed'));
  const seed=Number.isInteger(requested)&&requested>=cfg.first&&requested<cfg.first+cfg.n?requested:cfg.sample;
  const examples=cfg.wide?[1,9,0,2]:[0,21,1,113];
  const option=i=>'<option'+(cfg.first+i===seed?' selected':'')+'>'+(cfg.first+i)+'</option>';
  const group=(name,content)=>'<optgroup label="'+name+'">'+content.join('')+'</optgroup>';
  const head='<label class="seed reach-seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+t('Paired release','同一开局')+'">'+
    group(t('Four examples','四组对照'),examples.map(option))+
    group(t('Other releases','其余开局'),sequence(cfg.n,i=>examples.includes(i)?'':option(i)))+
    '</select>'+svg('down')+'</label><div class="start-method reach-method" role="group" aria-label="'+
    t('Run the same release with each policy','保持开局不变，切换程序')+'">'+
    '<button type="button" data-policy="365" aria-pressed="'+!isNew+'" title="Jiayi Weng · 365b.py">365 B</button>'+
    '<button type="button" data-policy="1000" aria-pressed="'+isNew+'" title="bingj1e · 1000b.py">1,000 B</button></div>';
  const jump='<button type="button" class="load-decision reach-touch" title="'+t('Run from release to first contact','从松笔运行至首次接触')+'">'+
    svg('step')+'<span>'+t('First touch','首次接触')+'</span></button>'+
    '<div class="reach-gauge" hidden><div>'+sequence(22,()=>'<i></i>').join('')+'</div>'+
    '<span><em>'+t('Target','目标')+'</em> · <em>'+t('Actual','实测')+'</em> · <output></output></span></div>';

  let rawParts,rawScroller,focused=null;
  function originals(raw,scroller,task){
    const text=document.createElement('span');
    text.className='reach-raw';
    rawParts=task.raw.split('\n').map((line,i)=>{
      if(i)text.append('\n');
      const part=document.createElement('span');
      part.textContent=line;part.dataset.ln=i+1;
      text.append(part);return part;
    });
    raw.firstChild.replaceWith(text);rawScroller=scroller;focused=null;
  }
  function mount(q,change,firstTouch){
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seed));
    url.searchParams.delete('phase');
    if(url.href!==location.href)history.replaceState(null,'',url);
    const selector=q('.seed select'),variant=q('.pen-grip select');
    const contact=q('.reach-touch'),label=contact.querySelector('span');
    const plots=q('.reach-gauge'),bars=[...plots.querySelectorAll('i')],legend=plots.querySelector('output');
    set(q('.stage-head strong'),isNew?'bingj1e':'Jiayi Weng');
    set(q('.program-size'),isNew?'1,000 B':'365 B');
    q('.original-link').href=cfg.source;
    const evidence=q('.phase-link');
    evidence.href=cfg.source.slice(0,-cfg.file.length)+'1000b.csv';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    set(evidence,t('Paired releases ↗','逐局对照 ↗'));
    const description=isNew?
      t('One reading sets the reach and the timing. The fingers ease back as the pen arrives. Switch to 365 B for the same drop.',
        '松笔时读取一次位置和方向，算出伸指幅度及起拍。笔快到手时，补偿逐渐归零。切换 365 B 可对照同一开局。'):
      t('Height and heading set the opening pose. The hand repeats the original eight poses, even at 17.6 mm. Try 1,000 B with this same release.',
        '高度和方向决定起拍，手指循环执行原始八个手势，17.6 毫米笔也沿用这套抓握。切换 1,000 B 可对照同一开局。');
    set(q('.blurb'),description);
    const base=q('[data-policy="365"]'),advanced=q('[data-policy="1000"]');
    base.onclick=()=>{if(isNew)change(menu+'-base',null,selector.value)};
    advanced.onclick=()=>{if(!isNew)change(menu,null,selector.value)};
    selector.onchange=()=>change(grip,null,selector.value);
    variant.value=menu;
    variant.onchange=()=>change(variant.value.startsWith('reach')&&!isNew?variant.value+'-base':variant.value);
    contact.onclick=firstTouch;
    plots.title=t('22 joints in actuator order. Orange is the target. Blue is the measured angle. Both share a ±2 rad scale.',
      '按电机顺序排列的 22 个关节。橙色为目标角，蓝色为实测角。量程均为 ±2 弧度。');

    return ({reach:r})=>{
      if(!r)return;
      const touched=r.touch!=null;
      contact.classList.toggle('chosen',touched);
      set(label,touched?t('Touch ','接触 ')+fixed(r.touch*.005)+' s':r.ground?t('No touch','未接触'):t('First touch','首次接触'));
      plots.hidden=!r.row;
      if(r.row){
        let peak=0;
        for(let j=0;j<bars.length;j++){
          const position=x=>50-24*Math.max(-2,Math.min(2,x))+'%';
          bars[j].style.setProperty('--goal',position(r.row[j]));
          bars[j].style.setProperty('--q',position(r.actual[j]));
          peak=Math.max(peak,Math.abs(r.row[j]-r.base[j]));
        }
        set(legend,isNew?t('Reach ','补偿 ')+fixed(peak)+' rad':'22');
      }
      if(rawParts&&!q('.compact').hidden){
        const next=r.line?rawParts[r.line-1]:null;
        if(next!==focused){
          focused?.classList.remove('reach-current');
          focused=next;
          if(next){
            next.classList.add('reach-current');
            const row=next.getBoundingClientRect(),box=rawScroller.getBoundingClientRect();
            if(row.top<box.top||row.bottom>box.bottom)rawScroller.scrollTop+=row.top-box.top-16;
          }
        }
        set(q('.watch output'),r.line?'Python · L'+r.line:t('Evaluator','评测器'));
      }
    };
  }
  function inspect(task,intro,annotate){
    const {poses,coefficients}=task.guide;
    const box=document.createElement('section');
    box.className='reach-explain';
    box.innerHTML='<div class="reach-release"></div><label>'+t('Inspect','检查')+
      '<select aria-label="'+t('Joint or shift','关节或相位偏移')+'">'+
      sequence(isNew?24:22,j=>'<option value="'+j+'">'+(j<22?t('Joint ','关节 ')+j:j===22?'b':'c')+'</option>').join('')+
      '</select><output></output></label><div class="reach-poses">'+sequence(8,()=>'<span></span>').join('')+'</div>'+
      '<div class="reach-reading"></div>'+
      (isNew?'<details><summary>'+t('15 products · 360 packed coefficients','15 项乘积 · 360 个压缩系数')+'</summary>'+
        '<table><thead><tr><th>i</th><th>'+t('Feature','特征')+'</th><th>ord − 79</th><th>'+t('Product','乘积')+'</th></tr></thead>'+
        '<tbody>'+sequence(15,i=>'<tr><td>'+i+'</td><td></td><td></td><td></td></tr>').join('')+'</tbody></table></details>':'');
    intro.append(box);
    const read=box.querySelector('.reach-reading'),release=box.querySelector('.reach-release');
    const strip=box.querySelector('.reach-poses'),select=box.querySelector('select'),sum=box.querySelector('output');
    const products=[...box.querySelectorAll('tbody tr')];
    let scene={},lastFeatures=null,lastJoint=null;
    function render(){
      const r=scene.reach||{},j=Number(select.value),joint=j<22;
      const numbers=xs=>xs?.map(x=>fixed(x)).join(' ')||'—';
      set(release,'e = '+numbers(scene.observation)+(r.point?'\nxyz · mm   '+numbers(r.point.map(x=>x*1000)):'')+
        (r.w==null?'':'\nw = '+fixed(r.w)+t(' ticks',' 拍')));
      strip.hidden=!joint;
      if(joint){
        for(let p=0;p<8;p++){
          const cell=strip.children[p];
          const code=poses.charCodeAt(8*j+p),value=posesAt(poses,j,p);
          set(cell,fixed(value,2));
          cell.title='k['+(8*j+p)+'] = '+code+' → '+fixed(value)+' rad';
          cell.classList.toggle('applied',p===r.appliedPose);
        }
        set(read,t('Eight poses in radians. Orange marks the command in use.','八个原始手势的角度，以弧度计。橙色标出当前采用的手势。')+
          '\n'+t('Base ','原值 ')+fixed(r.base?.[j])+'   '+t('Target ','目标 ')+fixed(r.row?.[j])+'   '+t('Actual ','实测 ')+fixed(r.actual?.[j]));
      }else set(read,j===22?t('Shift b applies from the first tick.','b 从第一拍起生效。'):
        t('Shift c applies once the tick index exceeds w.','拍号超过 w 时叠加 c。'));
      if(isNew){
        set(sum,(j<22?'d['+j+']':j===22?'b':'c')+' = '+fixed(r.deltas?.[j],5));
        if(lastFeatures!==!!r.features||lastJoint!==j){
          for(let i=0;i<15;i++){
            const row=products[i].cells,f=r.features?.[i],index=24*i+j;
            const coefficient=coefficients.charCodeAt(index)-79;
            set(row[1],fixed(f,6));set(row[2],String(coefficient));
            set(row[3],f==null?'—':fixed(f*coefficient,6));
            row[2].title='C['+index+'] = '+String(coefficients.charCodeAt(index));
          }
          lastFeatures=!!r.features;lastJoint=j;
        }
      }
    }
    select.onchange=render;
    return (state,all,...args)=>{
      annotate(state,all,...args);
      if(all){scene=state;render()}
    };
  }
  return {grip,menu,head,jump,mount,inspect,originals};
}
