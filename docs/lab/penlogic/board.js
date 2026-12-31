// Original geometric icons. No external art or benchmark inputs are embedded.
import {arrow} from './guide.js';

const icons={
  kite:'<path d="M53 69Q73 86 44 87T20 100" fill="none" stroke="#c8baa3" stroke-width="2"/>'+
    '<path d="M50 7 86 31 52 76 15 31Z" fill="#f8bd68"/><path d="M15 31 50 7 52 76Z" fill="#fe7453"/>'+
    '<path d="M50 7 86 31 50 34Z" fill="#ffe7b1"/><path d="M15 31 50 34 50 7Z" fill="#ff9c74"/>'+
    '<path d="m50 7 2 69m-37-45 35 3 36-3" fill="none" stroke="#231e1b" stroke-width="1.6"/>'+
    '<path d="M42 84 48 88 44 95 48 88 55 85 52 92 42 84" fill="#ff8465"/>',
  drum:'<path d="M16 38H84V72A34 12 0 0 1 16 72Z" fill="#428da8"/>'+
    '<path d="M16 38 23 69 36 47 50 76 64 47 77 69 84 38" stroke="#c0eee9" stroke-width="3" stroke-linejoin="round" fill="none"/>'+
    '<path d="M16 67Q48 83 84 67v6Q50 92 16 73Z" fill="#97cddd"/>'+
    '<ellipse cx="50" cy="39" rx="35" ry="13" fill="#9ad8df"/><ellipse cx="50" cy="36" rx="35" ry="12" fill="#fff1d9"/>'+
    '<g fill="#ecb467" stroke="#cc8e48" stroke-linecap="round" stroke-width="3.5"><path d="M43 34 12 7M61 31 87 4"/><circle cx="44" cy="35" r="3"/><circle cx="60" cy="32" r="3"/></g>',
  lamp:'<path d="M46 47H54V80H46Z" fill="#e3c67e"/><ellipse cx="50" cy="79" rx="22" ry="6" fill="#69ab90"/><ellipse cx="50" cy="77" rx="21" ry="5" fill="#a4dfbe"/>'+
    '<path d="M30 13H70L83 53H17Z" fill="#8cd6b0"/><path d="M30 13H50V53H17Z" fill="#afeac5"/><path d="M63 13H70L83 53H74Z" fill="#57a589"/>'+
    '<ellipse cx="50" cy="13" rx="20" ry="4" fill="#f7efd2"/><ellipse cx="50" cy="53" rx="33" ry="5" fill="#f5db94"/>'+
    '<path d="M69 53V67" stroke="#d7b479" stroke-width="2"/><circle cx="69" cy="68" r="3" fill="#e3cb8b"/>',
  fox:'<path d="M14 16 38 30 62 30 86 16 82 62 50 87 18 62Z" fill="#e88755"/>'+
    '<path d="M18 56 34 59 50 72 66 59 82 56 50 87Z" fill="#ffefcf"/><path d="M44 69H56L50 77Z" fill="#172321"/>'+
    '<g fill="#242022"><circle cx="34" cy="51" r="3.5"/><circle cx="66" cy="51" r="3.5"/></g>',
  cat:'<path d="M15 18 34 30 Q50 25 66 30L85 18 84 59C84 91 16 91 16 59Z" fill="#93c8dd"/>'+
    '<path d="M46 60H54L50 65Z" fill="#273739"/><g fill="#273739"><circle cx="34" cy="50" r="4"/><circle cx="66" cy="50" r="4"/></g>'+
    '<path d="M30 60 8 56M30 65 8 69M70 60 92 56M70 65 92 69" stroke="#cee7ef" stroke-width="2"/>',
  bird:'<path d="M8 54 27 60C44 51 46 19 66 19C91 19 86 70 63 77Q29 88 8 54Z" fill="#b4dfa9"/>'+
    '<path d="M23 48Q41 43 58 55Q40 89 23 48" fill="#579d82"/><path d="M80 33 94 39 82 42" fill="#ffc974"/><circle cx="68" cy="33" r="3.5" fill="#232c25"/>'
};
export function word(t,item){
  const labels={kite:'风筝',drum:'鼓',lamp:'台灯',fox:'狐狸',bird:'小鸟',cat:'小猫'};
  return t(item,labels[item]||item);
}
function art(key){
  return '<svg viewBox="0 0 100 100" aria-hidden="true">'+icons[key]+'</svg>';
}
const label=i=>'('+String.fromCharCode(65+i)+')';
function slots(el,t,c,update){
  const swapping=c.task==='swap';
  const slotNames=swapping?c.names:['1','2','3'];
  const items=swapping?c.items:['fox','cat','bird'];
  el.innerHTML='<div class="pl-rack"><div class="pl-slots"></div><div class="pl-icons"></div></div>';
  const boxes=el.querySelector('.pl-slots'),tokens=el.querySelector('.pl-icons');
  const bins=slotNames.map((name,j)=>{
    const target=document.createElement(swapping?'button':'div');
    target.className='pl-slot';target.textContent=name;
    if(swapping){
      target.setAttribute('aria-pressed',String(c.person===j));
      target.title=target.ariaLabel=t('Ask about ','选择提问对象 ')+name;
      target.onclick=()=>update(j);
    }
    boxes.append(target);return target;
  });
  const cards=items.map((item,k)=>{
    const token=document.createElement('div');
    token.className='pl-card '+item;token.style.setProperty('--j',k);
    token.innerHTML=art(item)+'<span></span>';
    token.lastChild.textContent=(swapping?label(k)+' ':'')+word(t,item);
    tokens.append(token);return token;
  });
  return e=>{
    el.classList.toggle('pl-unsorted',!swapping&&!e?.places);
    const pair=e?.kind==='pair'||e?.kind==='swap'?e.pair:[];
    const active=slotNames.map(name=>pair.includes(name)||(e?.kind==='assigned'&&name===e.name));
    bins.forEach((b,j)=>{
      b.classList.toggle('pl-lit',active[j]);b.classList.toggle('pl-focus',nameOf(e)===slotNames[j]);
      if(swapping&&e?.kind==='assigned'&&c.mode==='transfer')b.classList.toggle('pl-empty',!(slotNames[j] in e.table));
      else b.classList.remove('pl-empty');
    });
    const assigned=swapping?slotNames.map(person=>e?.table?.[person]||''):[];
    cards.forEach((card,k)=>{
      let at=swapping?assigned.findIndex(v=>v===label(k)||v.endsWith(' '+items[k])):e?.places?.[k];
      if(at==null||at<0)at=k;
      card.style.setProperty('--j',at);
      const moving=!!active[at];
      card.classList.toggle('pl-moving',moving);
      card.classList.toggle('pl-faint',bins[at].classList.contains('pl-empty'));
      card.classList.toggle('pl-picked',e?.last&&e.result===label(k));
      card.classList.toggle('pl-match',e?.kind==='option'&&e.option===label(k));
      card.dataset.holder=slotNames[at];
    });
  };
}
function nameOf(e){return e?.kind==='query'||e?.kind==='option'||e?.last?e.who:null}
function walk(el){
  el.innerHTML='<svg class="pl-map" viewBox="0 0 360 192" aria-hidden="true">'+
    '<defs><pattern id="plmesh" width="32" height="32" x="20" y="17" patternUnits="userSpaceOnUse">'+
    '<path d="M32 0H0V32" fill="none" stroke="#45524d" stroke-width="1.3"/></pattern></defs>'+
    '<rect x="4" y="1" width="352" height="187" rx="12" fill="url(#plmesh)"/>'+
    '<path d="M5 145H356M116 2V188" stroke="#63746b" stroke-width="1.1"/>'+
    '<circle cx="116" cy="145" r="9" fill="none" stroke="#edaf73" stroke-width="2"/>'+
    '<polyline fill="none" stroke="#8ce2be" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'+
    '<g class="pl-cursor"><path d="M-9-9 14 0-9 9-5 0Z" stroke-linejoin="round" fill="#ffb476" stroke="#16211d" stroke-width="2"/></g>'+
    '<g fill="#d4e0d8" font-family="monospace" font-size="11"><text x="68" y="164">(0,0)</text><text x="260" y="34" class="pl-xy"></text></g></svg>';
  const trail=el.querySelector('polyline'),marker=el.querySelector('.pl-cursor'),label=el.querySelector('.pl-xy');
  return e=>{
    const path=e?.path||[[0,0]],p=path.at(-1),dir=e?.heading||[1,0];
    const pos=([x,y])=>[116+32*x,145-y*32];
    trail.setAttribute('points',path.map(a=>pos(a).join(',')).join(' '));
    marker.style.transform='translate('+pos(p).join('px,')+'px) rotate('+(-90*dir[1]+(dir[0]===-1?180:0))+'deg)';
    label.textContent=arrow(dir)+' '+p.join(', ');
  };
}
function stack(el,c,t){
  const stream=c.text.split('Input: ')[1].split(' ');
  el.innerHTML='<div class="pl-stacks"><div></div><small></small><div></div></div>';
  const [src,dst]=el.querySelectorAll('.pl-stacks div');
  el.querySelector('small').textContent=t('Closing stack · top on the right','等待补齐的括号 · 栈顶在右');
  const cards=stream.map(token=>{
    const cell=document.createElement('code');cell.textContent=token;src.append(cell);return cell;
  });
  return e=>{
    cards.forEach((v,i)=>v.className=i===e?.index?'pl-current':i<e?.index?'pl-past':'');
    dst.replaceChildren();
    for(const token of e?.stack||[]){
      const cell=document.createElement('code');cell.textContent=token;dst.append(cell);
    }
  };
}
function words(el,c,t){
  el.innerHTML='<div class="pl-words"></div>';
  const root=el.firstChild;
  const rows=['(A)','(B)'].map((letter,i)=>{
    const row=document.createElement('div');root.append(row);
    row.innerHTML='<b>'+letter+'</b><span><i></i><small></small></span><span><i></i><small></small></span><em>suitcase</em><b>·</b>';
    c.items[i].split(' ').slice(0,2).forEach((key,j)=>row.querySelectorAll('i')[j].textContent=key);
    return row;
  });
  return e=>{
    rows.forEach((row,i)=>{
      const reached=(e?.groups?.length||0)>i;
      row.className=e?.last&&e.result===label(i)?'pl-prefer':'';
      row.querySelectorAll('small').forEach((node,j)=>{
        const idx=e?.word_tags?.[i]?.[j];
        node.textContent=!reached?'·':idx!=null?
          (idx===4?t('4 · color','4 · 颜色'):t('1 · size','1 · 大小')):t('skipped','未收录');
      });
      row.lastChild.textContent=e?.totals?.[i]??'·';
    });
  };
}
export function board(el,t,c,update){
  if(c.task==='walk')return walk(el);
  if(c.task==='stack')return stack(el,c,t);
  if(c.task==='words')return words(el,c,t);
  return slots(el,t,c,update);
}
