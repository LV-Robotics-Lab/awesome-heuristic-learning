import {nameOf} from './game.js';

const P=60,margin=70,size=P*14+margin*2;
const xy=i=>[margin+(i%15)*P,margin+Math.floor(i/15)*P];
const font=' system-ui, sans-serif';
function disc(g,x,y,r,fill,stroke,width=2){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}
function line(g,a,b,stroke,width=2){
  g.beginPath();g.moveTo(...a);g.lineTo(...b);
  g.lineWidth=width;g.strokeStyle=stroke;g.stroke();
}
function wood(){
  const layer=document.createElement('canvas');layer.width=layer.height=size;
  const g=layer.getContext('2d'),tone=g.createLinearGradient(0,0,size,size);
  tone.addColorStop(0,'#f1ca91');tone.addColorStop(.52,'#dfb174');tone.addColorStop(1,'#c79254');
  g.fillStyle=tone;g.fillRect(0,0,size,size);
  for(let i=0;i<size;i+=4){
    g.beginPath();g.moveTo(i,0);
    g.bezierCurveTo(i+Math.sin(i/47)*33,200,i+Math.cos(i/31)*37,670,i+21,size);
    g.strokeStyle=i%12?'#643e1512':'#fff3c32b';g.lineWidth=1.6;g.stroke();
  }
  g.textBaseline='middle';g.textAlign='center';g.fillStyle='#593a20';g.font='600 30px'+font;
  for(let i=0;i<15;i++){
    const u=margin+i*P,w=size-margin;
    line(g,[u,margin],[u,w],'#583716',i%14?2.3:3.8);
    line(g,[margin,u],[w,u],'#583716',i%14?2.3:3.8);
    g.fillText(String.fromCharCode(65+i),u,size-25);
    g.fillText(String(15-i),25,u);
  }
  for(const i of [48,56,112,168,176])disc(g,...xy(i),7,'#492908');
  return layer;
}
function stone(g,i,white){
  const [x,y]=xy(i),grad=g.createRadialGradient(x-9,y-12,1,x,y,32);
  grad.addColorStop(0,white?'#fff':'#686862');
  grad.addColorStop(.52,white?'#fbfbf6':'#222321');
  grad.addColorStop(1,white?'#abab9f':'#040604');
  disc(g,x+2,y+4,29,'#3c210963');disc(g,x,y,28,grad,white?'#cbcbbf':'#10110f',1.2);
}

export function board(canvas,submit,t){
  const g=canvas.getContext('2d'),base=wood();
  canvas.width=canvas.height=size;
  let moves=[],marks=[],active=-1,winning=[],enabled=false,hover=-1;
  function draw(){
    g.drawImage(base,0,0);
    marks.forEach(({cell,lost},index)=>{
      if(moves.includes(cell))return;
      const [x,y]=xy(cell);
      disc(g,x,y,21,lost?'#9e4234':index?'#24403e':'#006a55','#fff5d0',2.3);
      g.font='bold 30px'+font;g.textAlign='center';g.textBaseline='middle';
      g.fillStyle='white';g.fillText(String(index+1),x,y+1);
    });
    if(active>=0&&!moves.includes(active)){
      disc(g,...xy(active),27,'','#fff7d7',9);disc(g,...xy(active),27,'','#c33e0b',5);
    }
    moves.forEach((cell,i)=>stone(g,cell,i%2));
    if(winning.length)line(g,xy(winning[0]),xy(winning.at(-1)),'#f66426',7);
    if(moves.length)disc(g,...xy(moves.at(-1)),9,'#ed5921','#ffeecb',2.5);
    if(enabled&&hover>=0&&!moves.includes(hover)){
      g.globalAlpha=.65;stone(g,hover,moves.length%2);g.globalAlpha=1;
    }
  }
  function cellFor(e){
    const rect=canvas.getBoundingClientRect();
    const x=Math.round(((e.clientX-rect.left)*size/rect.width-margin)/P);
    const y=Math.round(((e.clientY-rect.top)*size/rect.height-margin)/P);
    return x>=0&&y>=0&&x<15&&y<15?y*15+x:-1;
  }
  function play(i){if(enabled&&i>=0&&!moves.includes(i)){hover=-1;submit(i)}}
  canvas.onpointermove=e=>{if(enabled&&e.pointerType==='mouse'){hover=cellFor(e);draw()}};
  canvas.onpointerleave=()=>{hover=-1;draw()};
  canvas.onclick=e=>play(cellFor(e));
  canvas.onkeydown=e=>{
    if(!enabled)return;
    if(hover<0)hover=112;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-15,ArrowDown:15}[e.key];
    if(delta){
      e.preventDefault();
      if(Math.abs(delta)===1&&(hover%15+delta<0||hover%15+delta>=15))return;
      hover=Math.max(0,Math.min(224,hover+delta));
      canvas.setAttribute('aria-label',nameOf(hover)+(moves.includes(hover)?t(' occupied',' 已有棋子'):t(' empty',' 空位')));draw();
    }else if(e.key===' '||e.key==='Enter'){e.preventDefault();play(hover)}
  };
  return (stones,rows,focus,won,canMove)=>{
    moves=stones;marks=rows;active=focus??-1;winning=won||[];enabled=canMove;
    canvas.tabIndex=enabled?0:-1;canvas.classList.toggle('om-play',enabled);
    canvas.setAttribute('aria-label',enabled?t('Your move. Use arrows and Enter, or tap an intersection.','请落子。用方向键和回车，或轻触交叉点。'):t('Gomoku · move ','五子棋 · 手数 ')+moves.length);
    draw();
  };
}
