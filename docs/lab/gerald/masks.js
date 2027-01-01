// View the RGB and masks produced live by this worker. The dialog does not
// run the policy a second time and never supplies an input to the controller.
const colors=[[82,163,255],[72,204,148],[252,113,88],[255,209,71]];
function node(tag,text,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  if(tag==='button')el.type='button';
  return el;
}
export function lookViewer({panel,options,t,send},camera,look){
  if(!document.getElementById('gerald-masks')){
    const css=node('link');css.id='gerald-masks';css.rel='stylesheet';
    css.href=new URL('./masks.css',import.meta.url);document.head.append(css);
  }
  const adapt=options.revision==='adapt',enabled=adapt||options.revision==='masked';
  const letters=options.task.startsWith('jepa');
  const tools=node('div','','ger-masks'),swatch=node('div','','ger-lamps');
  const next=node('button',t('Next mask','下一帧掩码'),'ger-next');
  const jump=node('button',t('To wrist A','到黄 A 腕图'),'ger-jump');
  const inspect=node('button','','ger-see');
  const source=node('span'),number=node('strong');
  inspect.append(source,number);inspect.hidden=true;
  inspect.setAttribute('aria-haspopup','dialog');
  inspect.title=t('Compare the measured color masks with RGB','对照真实掩码和 RGB');
  next.onclick=()=>{next.disabled=true;send('sample')};
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  if(look)tools.append(swatch);
  if(enabled)tools.append(inspect,next);
  if(enabled&&letters)tools.append(jump);
  const dialog=node('dialog','','grip-detail ger-dialog');
  const row=node('div'),heading=node('strong',t('Color selection','颜色筛选'));
  const close=node('button','×');
  close.setAttribute('aria-label',t('Close','关闭'));close.onclick=()=>dialog.close();
  const history=node('select');
  history.setAttribute('aria-label',t('From this trial','本局实际读图'));
  history.onchange=()=>render(history.value);
  row.append(heading,history,close);
  dialog.setAttribute('aria-label',heading.textContent);
  const images=node('div');
  const newPane=()=>{
    const image=node('canvas'),box=node('figure'),label=node('figcaption');
    image.width=320;image.height=240;box.append(image,label);images.append(box);
    return [image.getContext('2d'),label];
  };
  const [raw,left]=newPane(),[masks,right]=newPane();
  const filters=node('div','','ger-options');
  const description=node('p'),method=node('p'),caption=node('p');
  const room=node('details','','ger-setting'),surface=node('div');
  room.append(node('summary',t('Scene colors and light','场景配色与光照')),surface);
  const choices=[[-1,t('4 colors','四色')],...[...'JEPA'].map((s,i)=>[i,s])];
  if(adapt)choices.push([4,t('Foreground','前景')]);
  const buttons=choices.map(([key,label])=>{
    const b=node('button',label);
    if(key>=0&&key<4)b.style.setProperty('--ger-color','rgb('+colors[key]+')');
    filters.append(b);
    b.onclick=()=>render(history.value,key);
    return {key,label,b};
  });
  dialog.append(row,images,filters,method,description);
  if(look)dialog.append(room);
  dialog.append(caption);
  const frames=new Map(),focus=emptySelection(t);
  let current=null,lastSeed='';
  const fmt=p=>camera[p.which]+' · '+(p.at*.002).toFixed(3)+' s';
  const pretty=v=>v.join(' → ')+' px';
  function render(seq,k){
    const p=frames.get(Number(seq));if(!p)return;
    k=k??p.target??-1;
    for(const {b,key,label} of buttons){
      const count=key===4?p.fg:p.counts[key];
      b.textContent=label+(count!=null?' '+count:'');
      b.setAttribute('aria-pressed',String(key===k));
    }
    const one=raw.createImageData(320,240),two=masks.createImageData(320,240);
    const d=one.data,out=two.data;
    for(let i=0,j=0,v=0;i<p.bits.length;i++,j+=3,v+=4){
      const flags=p.bits[i],inside=!!(flags&64);
      const r=p.rgb[j],g=p.rgb[j+1],b=p.rgb[j+2];
      d[v]=r;d[v+1]=g;d[v+2]=b;d[v+3]=255;
      let ink;
      if(k===4){if(flags&1)ink=[r,g,b]}
      else if(inside){
        if(k===-1){
          for(let bit=0;bit<4;bit++)if(flags&(2<<bit)){ink=colors[bit];break}
        }else if(flags&(2<<k))ink=colors[k];
      }
      const dim=(r+g+b)*((inside||k===4)?.073:.024);
      out[v]=ink?ink[0]:dim+4;out[v+1]=ink?ink[1]:dim+8;
      out[v+2]=ink?ink[2]:dim+11;out[v+3]=255;
    }
    raw.putImageData(one,0,0);masks.putImageData(two,0,0);
    left.textContent='RGB · '+fmt(p)+' · 320 × 240';
    right.textContent=p.fn+'() · L'+p.line+' → L'+p.route+' · '+(k===4?t('Full frame','全图'):
      p.head?t('Center crop','桌面区域'):t('Wrist crop','腕部遮角'));
    method.textContent=t('Median RGB ','RGB 中位数 ')+p.median.join(' / ')+(adapt?
      t(' · Foreground if max channel difference > ',' · 最大通道差大于此值视作前景 ')+p.threshold.toFixed(1):
      p.red!=null?t(' · r > 3 in ',' · 归一化 r > 3 的像素 ')+p.red+' px':'');
    const focus=k>=0&&k<4?k:p.target;
    if(k===4){
      description.textContent=t('Original foreground mask before color tests and cropping. The bright pixels keep their input RGB values.',
        '颜色分类和裁剪前的前景掩码。前景保留输入的 RGB 值。');
      caption.textContent=t('Foreground ','前景 ')+p.fg+' / 76,800 px';
    }else if(focus!=null){
      description.textContent=(adapt?t('Color threshold → remove background → clean with na twice → crop.',
        '颜色阈值 → 去背景 → 两次 na 运算清理杂点 → 裁剪。'):t('Color threshold → crop.','颜色阈值 → 裁剪。'))+
        (focus===p.target&&!p.counts[focus]?t(' No points remain for the wrist angle estimate.',' 选区内没有可用来估算腕部角度的点。'):'');
      caption.textContent='JEPA'[focus]+' · '+pretty(p.steps[focus]);
    }else{
      description.textContent=t('The four tests can overlap. Counts use the crop shown here. Select a color for the pixel counts before and after each filter.',
        '同一像素可满足多种颜色条件。计数只含图示裁剪区。选择单色可查各次筛选前后的像素数。');
      caption.textContent=t('Current input ','当前输入 ')+lastSeed+' · '+options.layout;
    }
  }
  inspect.onclick=()=>{
    if(!current)return;
    send('pause');
    history.value=String(current.number);render(current.number);
    if(!dialog.open)dialog.showModal();
  };
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  function lamp(look){
    if(!look||swatch.childElementCount)return;
    const names=[['t',t('Desk','桌面')],['arm',t('Arms','双臂')],['q',t('Walls','墙面')]];
    for(const [id,label] of names){
      surface.append(node('div',label+' · '+(look[id]?'RGB '+look[id].join(' / '):t('Stock','原色'))));
      if(!look[id])continue;
      const icon=node('i');
      icon.style.backgroundColor='rgb('+look[id].map(x=>Math.round(x*255))+')';
      icon.title=label+' RGB '+look[id].join(' / ');
      icon.setAttribute('aria-label',icon.title);icon.setAttribute('role','img');swatch.append(icon);
    }
    swatch.append(node('span',!look.t&&!look.arm?t('Stock','原色'):look.arm?
      t('Light ×','光 ×')+look.m.toFixed(2):t('Desk','桌面')));
    surface.append(node('div',t('Both lights ×','两盏灯 ×')+look.m.toFixed(2)));
    surface.append(node('div',t('The inset shows the actual sensor gain. The orbit view uses separate studio lighting.',
      '小窗使用实际相机的光照倍率，自由视角有独立照明。')));
    swatch.title=[...swatch.querySelectorAll('i')].map(v=>v.title).join(' · ');
  }
  return {
    mount(){
      panel.querySelector('.viewport').append(tools,dialog);
      panel.querySelector('.stage').append(focus.card);
    },
    paint(p,s){
      lastSeed=p.seed;lamp(p.look);
      if(s.reset||p.at==null){
        if(dialog.open)dialog.close();
        focus.card.hidden=true;frames.clear();current=null;history.replaceChildren();inspect.hidden=true;
      }
      for(const item of p.masks||[]){
        if(frames.has(item.number))continue;
        frames.set(item.number,item);
        history.append(new Option('#'+item.number+' · '+fmt(item),item.number));
        current=item;
        const k=item.target;
        if(adapt&&k!=null&&item.counts[k]===0){
          focus.draw(item);
          // The mask is a real CPython return. Pause normal play only here.
          if(!s.checkpoint&&!s.done&&p.stage==='mask'&&panel.querySelector('.bench.playing'))send('pause');
        }
        inspect.hidden=false;inspect.classList.toggle('empty',k!=null&&item.counts[k]===0);
        source.textContent=t('Masks · ','掩码 · ')+camera[item.which];
        number.textContent=k!=null?'JEPA'[k]+' · '+item.counts[k]+' px':
          t('Inspect ›','查看 ›');
      }
      if(s.checkpoint||s.done||s.reset){
        next.disabled=!!s.done;jump.disabled=false;
      }
    }
  };
}

// Show the exact intermediates for a missing wrist target, including the
// filtered pixels in the corners that are outside the final valid region.
function emptySelection(t){
  const card=node('section','','ger-focus'),top=node('div'),title=node('strong');
  const close=node('button','×'),samples=node('div','','ger-crops'),note=node('p');
  close.setAttribute('aria-label',t('Hide masks','收起掩码'));
  close.onclick=()=>{card.hidden=true};
  card.hidden=true;card.setAttribute('aria-live','polite');
  top.append(title,close);card.append(top,samples,note);
  const views=[t('Foreground','去背景后'),t('Cleaned','清杂点后'),t('Wrist crop','遮角后')].map(label=>{
    const fig=node('figure'),caption=node('figcaption'),n=node('b'),canvas=node('canvas');
    canvas.width=320;canvas.height=240;
    caption.append(node('span',label),n);fig.append(canvas,caption);samples.append(fig);
    return {n,ctx:canvas.getContext('2d')};
  });
  function draw(p){
    const k=p.target,[raw,fg,clean,crop]=p.steps[k];
    const name=t(['Blue J','Green E','Red P','Yellow A'][k],['蓝 J','绿 E','红 P','黄 A'][k]);
    const reason=!raw?t('No matching color','颜色阈值未命中'):!fg?t('Matched the background','与背景太接近'):
      !clean?t('Removed by cleanup','清杂点后消失'):t('Outside the wrist crop','都在腕部遮角区');
    title.textContent=name+' · '+reason;
    const amount=[fg,clean,crop];
    views.forEach(({ctx,n},j)=>{
      const image=ctx.createImageData(320,240),out=image.data;
      let total=0;
      for(let i=0;i<p.bits.length;i++){
        const flags=p.bits[i],selected=!!(flags&(2<<k)),inside=!!(flags&64);
        const keep=j===0?(flags&129)===129:j===1?selected:selected&&inside;
        const dim=(p.rgb[i*3]+p.rgb[i*3+1]+p.rgb[i*3+2])*.079;
        const excluded=j===2&&!inside;
        let ink;
        if(keep){ink=colors[k];total++}
        else if(excluded&&selected)ink=[110,73,58];
        else if(excluded)ink=[24,20,21];
        else ink=[dim+3,dim+9,dim+13];
        out[4*i]=ink[0];out[4*i+1]=ink[1];out[4*i+2]=ink[2];out[4*i+3]=255;
      }
      if(total!==amount[j])throw Error('The mask does not match the Python count');
      n.textContent=total;
      ctx.putImageData(image,0,0);
      if(j===2){
        ctx.strokeStyle='#ffd0a7';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.beginPath();
        ctx.moveTo(0,179);ctx.lineTo(90,179);ctx.lineTo(90,240);
        ctx.moveTo(320,179);ctx.lineTo(230,179);ctx.lineTo(230,240);ctx.stroke();
      }
    });
    note.textContent=(clean?t('L215 · All remaining pixels fell in the lower corners.',
      'L215 · 剩余像素全在两个下角。'):fg?t('L47 · No patch survived the two na passes.',
        'L47 · 两次 na 运算后没有色块留下。'):t('L46 · No foreground pixels passed the color test.',
          'L46 · 没有前景像素通过颜色筛选。'))+
      t(' No points for orientation.',' 无法估算朝向。');
    card.hidden=false;
  }
  return {card,draw};
}
