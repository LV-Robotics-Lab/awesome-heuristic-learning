// Initial conditions only. The actual (including user-edited) layout must
// pass letters.valid in the worker before Sim is constructed.
const label='JEPA';
export function editor(host,t,submit){
  const popup=document.createElement('div');
  popup.className='pj-edit';popup.hidden=true;
  popup.setAttribute('role','dialog');popup.setAttribute('aria-label',t('Initial layout','手摆开局'));
  popup.innerHTML='<header><b>'+t('Drag letters, then start','拖动字母，摆好再开始')+'</b>'+
    '<button class="pj-cancel">'+t('Cancel','取消')+'</button></header>'+
    '<canvas width="1040" height="840" tabindex="0" aria-label="'+t('Drag letters. Q or E rotates the selection.','拖动字母，用 Q 或 E 旋转选中项。')+'"></canvas>'+
    '<div><button class="pj-left">−5°</button><button class="pj-right">+5°</button>'+
      '<button class="pj-goals">'+t('Align','对齐')+'</button><button class="pj-original">'+t('Restore','复位')+'</button>'+
      '<button class="pj-apply">'+t('Run layout','运行')+' ↗</button></div><output></output>';
  host.append(popup);
  const $=s=>popup.querySelector(s);
  const canvas=$('canvas'),c=canvas.getContext('2d');
  let model,active=0,initial,draft,drag=null,items=[];
  function polygon(k,pose){
    const [x,y,a]=pose,path=new Path2D(),co=Math.cos(a),si=Math.sin(a);
    for(const ring of model.loops[k]){
      ring.forEach(([p,q],i)=>{
        const X=520+2*(x+p*co-q*si),Y=420-2*(y+p*si+q*co);
        if(i)path.lineTo(X,Y);else path.moveTo(X,Y);
      });
      path.closePath();
    }
    return path;
  }
  function paint(){
    c.fillStyle='#1c3441';c.fillRect(0,0,1040,840);
    c.strokeStyle='#355361';c.lineWidth=1;c.beginPath();
    for(let x=20;x<1040;x+=50){c.moveTo(x,0);c.lineTo(x,840)}
    for(let y=20;y<840;y+=50){c.moveTo(0,y);c.lineTo(1040,y)}
    c.stroke();
    c.lineWidth=3;c.strokeStyle='#6bccb5';
    model.goals.forEach((pose,i)=>c.stroke(polygon(i,pose)));
    items=draft.map((pose,i)=>polygon(i,pose));
    for(const i of [0,1,2,3,active]){
      c.fillStyle=i===active?'#ffba6e':'#f4fafb';
      c.fill(items[i],'evenodd');
    }
    const [x,y,a]=draft[active];
    $('output').textContent=label[active]+'   ('+x.toFixed(1)+', '+y.toFixed(1)+') mm   '+(a*180/Math.PI).toFixed(1)+'°';
  }
  function rot(dir){
    const a=draft[active][2]+dir*Math.PI/36;
    draft[active][2]=Math.atan2(Math.sin(a),Math.cos(a));paint();
  }
  function board(e){
    const b=canvas.getBoundingClientRect(),k=Math.min(b.width/1040,b.height/840);
    return [(e.clientX-b.left-b.width/2)/k+520,(e.clientY-b.top-b.height/2)/k+420];
  }
  canvas.onpointerdown=e=>{
    const [x,y]=board(e);
    if(x<0||x>1040||y<0||y>840)return;
    let k=items.findIndex(p=>c.isPointInPath(p,x,y,'evenodd'));
    if(k<0){
      const d=draft.map(([u,v])=>Math.hypot(520+u*2-x,420-v*2-y));
      if(Math.min(...d)>70)return;
      k=d.indexOf(Math.min(...d));
    }
    active=k;drag=[e.pointerId,x,y,...draft[k]];
    canvas.setPointerCapture(e.pointerId);paint();
  };
  canvas.onpointermove=e=>{
    if(!drag||e.pointerId!==drag[0])return;
    const [x,y]=board(e);
    draft[active][0]=Math.max(-260,Math.min(260,drag[3]+(x-drag[1])/2));
    draft[active][1]=Math.max(-210,Math.min(210,drag[4]-(y-drag[2])/2));
    paint();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null};
  canvas.onwheel=e=>{e.preventDefault();rot(Math.sign(-e.deltaY))};
  canvas.onkeydown=e=>{
    const key=e.key.toLowerCase();
    if(key==='q'||key==='e')rot(key==='q'?-1:1);
    if(/^[1-4]$/.test(key)){active=Number(key)-1;paint()}
  };
  $('.pj-left').onclick=()=>rot(-1);$('.pj-right').onclick=()=>rot(1);
  $('.pj-original').onclick=()=>{draft=structuredClone(initial);paint()};
  $('.pj-goals').onclick=()=>{draft=structuredClone(model.goals);paint()};
  $('.pj-apply').onclick=()=>submit(structuredClone(draft));
  function close(){
    popup.hidden=true;host.closest('.bench').classList.remove('editing');
  }
  $('.pj-cancel').onclick=close;
  return {
    close,
    open(m,layout,original){
      model=m;initial=original;active=0;draft=structuredClone(layout);
      popup.hidden=false;host.closest('.bench').classList.add('editing');
      paint();canvas.focus({preventScroll:true});
    },
    get visible(){return !popup.hidden},
    invalid(why){
      $('output').textContent=(label.includes(why[0])?why[0]+' · ':'')+
        t('Keep every piece inside the board without overlap','字块要在桌面内，彼此不可重叠');
    }
  };
}
