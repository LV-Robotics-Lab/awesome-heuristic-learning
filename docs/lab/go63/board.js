import {columns,vertex,pass} from './engine.js?v=pachi';

// Board and labels share one coordinate system on every screen size.
const gap=32, margin=43, span=gap*18, size=span+2*margin;
const xy=i=>[margin+(i%19)*gap,margin+Math.floor(i/19)*gap];
export function goBoard(canvas,signal,move,preview,tr,viewOnly=false){
  const g=canvas.getContext('2d');
  let base, state, human=1, active=false, hover=-1, pending=-1, focus=180, hint=-1, hintSide, proposed=null, key=false;
  const desc=viewOnly?tr('Self-play board','自弈棋盘'):tr('Go board. Use arrow keys and Enter to play.','围棋盘，方向键选点，回车落子。');
  let dpr=0,overlay=null;
  function surface(){
    const pixels=Math.ceil(canvas.clientWidth*Math.min(devicePixelRatio,3));
    if(!pixels||pixels===canvas.width&&base)return;
    canvas.width=canvas.height=pixels;
    dpr=pixels/size;
    base=document.createElement('canvas');
    base.width=base.height=pixels;
    const c=base.getContext('2d');
    c.scale(dpr,dpr);
    const wood=c.createLinearGradient(0,0,size,size);
    wood.addColorStop(0,'#f5d092');wood.addColorStop(.55,'#e4b375');wood.addColorStop(1,'#d09a5d');
    c.fillStyle=wood;c.fillRect(0,0,size,size);
    for(let i=0;i<464;i++){
      const x=i*1.47+Math.sin(i*18)*2;
      c.lineWidth=1.3+.7*Math.cos(i*15);
      c.strokeStyle=i%5===0?'#fff8df22':'#a9672e0c';
      c.beginPath();c.moveTo(x,0);
      c.bezierCurveTo(x+3*Math.cos(i/90),size/3,x-2+Math.cos(i*.2),size*.67,x+1,size);c.stroke();
    }
    c.strokeStyle='#52341ce0';c.lineWidth=1.13;c.beginPath();
    for(let j=0;j<19;j++){
      const pos=margin+gap*j;
      c.moveTo(margin,pos);c.lineTo(margin+span,pos);
      c.moveTo(pos,margin);c.lineTo(pos,margin+span);
    }
    c.stroke();c.lineWidth=1.7;c.strokeRect(margin,margin,span,span);
    c.fillStyle='#4b301a';c.textAlign='center';c.textBaseline='middle';c.font='500 17px Geist, sans-serif';
    for(let j=0;j<19;j++){
      const p=margin+gap*j;
      for(const side of [19,size-19]){
        c.fillText(columns[j],p,side+1);
        c.fillText(19-j,side,p+1);
      }
    }
    for(const x of [3,9,15])for(const y of [3,9,15]){
      c.beginPath();c.arc(margin+gap*x,margin+gap*y,3.65,0,2*Math.PI);c.fill();
    }
    g.setTransform(dpr,0,0,dpr,0,0);
  }
  function circle(x,y,r){g.beginPath();g.arc(x,y,r,0,2*Math.PI)}
  function stone(p,s,alpha=1){
    const [x,y]=xy(p);
    g.save();g.globalAlpha=alpha;
    circle(x+1.7,y+2.2,15.5);g.fillStyle='rgba(67,36,16,.26)';g.fill();
    const light=g.createRadialGradient(x-5.9,y-7.8,0,x-2.9,y-3.5,19);
    light.addColorStop(0,s===1?'#66696a':'#fff');
    light.addColorStop(.35,s===1?'#2d3032':'#fffefb');
    light.addColorStop(.8,s===1?'#141414':'#e0ddd6');
    light.addColorStop(1,s===1?'#030404':'#aba99d');
    g.fillStyle=light;circle(x,y,15.45);g.fill();
    g.restore();
  }
  function draw(){
    if(!base)return;
    g.drawImage(base,0,0,size,size);
    if(state){
      for(let i=0;i<361;i++)if(state.board[i])stone(i,state.board[i]);
      const last=state.moves.at(-1);
      if(last<pass){
        const [x,y]=xy(last);
        g.strokeStyle=state.board[last]===1?'#ff8a56':'#db3902';g.lineWidth=3.2;
        circle(x,y,6);g.stroke();
      }
      if(overlay){
        // The markers come from one actual root snapshot. A thin outer ring
        // marks the other version's final choice, never a search input.
        const {top,other,tint,focus}=overlay;
        g.save();
        for(const [i,strength,k] of top){
          if(i===pass||state.board[i])continue;
          const [x,y]=xy(i);
          g.fillStyle=tint;
          g.globalAlpha=k<3?1:.24+.66*Math.sqrt(strength);
          circle(x,y,k===0?14:k<3?12:5+7*Math.sqrt(strength));g.fill();
          if(k<3){
            g.globalAlpha=1;g.strokeStyle='#30251d';g.lineWidth=1.75;g.stroke();
            g.fillStyle='#14211c';g.font='bold 16px system-ui';g.textAlign='center';
            g.textBaseline='middle';g.fillText(k+1,x,y+.5);
          }
        }
        if(other>=0&&other<pass&&!state.board[other]){
          const [x,y]=xy(other);
          g.globalAlpha=1;circle(x,y,16);g.strokeStyle='#352610';g.lineWidth=6;g.stroke();
          g.strokeStyle=overlay.peer;g.lineWidth=3.2;g.stroke();
        }
        if(focus>=0&&focus<pass&&!state.board[focus]){
          const [x,y]=xy(focus);
          g.globalAlpha=1;g.strokeStyle='#402411';g.lineWidth=2;g.strokeRect(x-14,y-14,28,28);
        }
        g.restore();
      }
      const p=hint>=0?hint:proposed?.choice;
      if(p>=0&&p<pass){
        const [x,y]=xy(p);
        if(!state.board[p])stone(p,hint>=0?hintSide:proposed.side,.46);
        circle(x,y,17);g.strokeStyle=hint>=0?'#047061':'#b83c09';g.lineWidth=4;g.stroke();
      }else if(active){
        const cur=key?focus:pending>=0?pending:hover;
        if(cur>=0&&state.legal[cur])stone(cur,human,.55);
        if(cur>=0&&(key||pending>=0)){
          const [x,y]=xy(cur);
          g.strokeStyle='#c8390c';g.lineWidth=3.5;g.strokeRect(x-16,y-16,32,32);
        }
      }
    }
    canvas.dataset.ply=String(state?.ply??0);
    canvas.dataset.last=state?.moves.length?vertex(state.moves.at(-1)):'';
    canvas.dataset.proposed=proposed?vertex(proposed.choice):'';
    canvas.ariaLabel=desc+(state?.ply?' · '+state.ply+' · '+canvas.dataset.last:'')+
      (proposed?tr(' · Proposed ',' · 待落子 ')+canvas.dataset.proposed:'')+(key&&state?' '+vertex(focus)+' '+(state.board[focus]===1?tr('Black','黑'):state.board[focus]===2?tr('White','白'):tr('empty','空')):'');
    canvas.style.cursor=active&&state?.legal[hover]?'pointer':'default';
  }
  const resize=()=>{surface();draw()};
  const watch=new ResizeObserver(resize);watch.observe(canvas);
  signal.addEventListener('abort',()=>watch.disconnect(),{once:true});
  function index(e){
    const box=canvas.getBoundingClientRect();
    const x=Math.round(((e.clientX-box.left)*size/box.width-margin)/gap);
    const y=Math.round(((e.clientY-box.top)*size/box.height-margin)/gap);
    return x<0||y<0||x>18||y>18?-1:y*19+x;
  }
  function cancel(){if(pending>=0){pending=-1;preview(-1)}draw()}
  canvas.onpointermove=e=>{
    if(!active||e.pointerType==='touch')return;
    const now=index(e);
    if(hover===now&&!key)return;
    hover=now;key=false;draw();
  };
  canvas.onpointerleave=()=>{hover=-1;draw()};
  let touch=false;
  canvas.onpointerdown=e=>{touch=e.pointerType==='touch';key=false};
  canvas.onclick=e=>{
    if(!active||!state)return;
    const p=index(e);
    if(p<0)return cancel();
    key=false;focus=p;
    if(touch&&p!==pending&&state.legal[p]){pending=p;preview(p);draw();return}
    cancel();move(p);
  };
  canvas.onfocus=()=>{if(canvas.matches(':focus-visible')){key=true;draw()}};
  canvas.onblur=()=>{key=false;draw()};
  canvas.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||!active)return;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-19,ArrowDown:19}[e.key];
    if(delta){
      e.preventDefault();key=true;
      if((delta!==1||focus%19<18)&&(delta!==-1||focus%19>0))focus=Math.min(360,Math.max(0,focus+delta));
      cancel();
    }else if(e.key==='Enter'||e.key===' '){
      e.preventDefault();cancel();move(focus);
    }else if(e.key==='Escape'){cancel()}
  };
  resize();
  return {
    sync(s,side,canMove,proposal=null,marks=null){
      overlay=marks;
      if(state!==s||proposed!==proposal)hint=-1;
      proposed=proposal;
      if(s?.ply===0||s?.ply===1&&side===2)focus=180;
      state=s;human=side;active=canMove;
      if(!active){pending=-1;hover=-1;hint=-1}
      draw();
    },
    hint(i,side){hint=i;hintSide=side;draw()},
    cancel
  };
}
