// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {keyOf,number,signed} from './trace.js?v=mc1';
import {grid,square,label} from './board.js?v=mc1';
import {tableProbe} from './table-probe.js?v=mc1';

let lookup;
async function tables(){
  const digest='b6d2832cc875a2a64f62dcf8bf142c3a9682148ac219b0f358db998a01eaf741';
  const r=await fetch(new URL('./sense/table.bin?v='+digest.slice(0,12),import.meta.url));
  if(!r.ok)throw Error('table.bin · '+r.status);
  const buf=await r.arrayBuffer();
  if(globalThis.crypto?.subtle){
    const h=new Uint8Array(await crypto.subtle.digest('SHA-256',buf));
    if([...h].map(x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('table.bin · SHA-256');
  }
  return {probe:tableProbe(new Uint8Array(buf)),v:new DataView(buf)};
}
// Read the actual Rust arrays (the spelling of the names is checked).
const cache=new Map();
function pst(text){
  if(!cache.has(text)){
    const m=[...text.matchAll(/const ([A-Z_]+): \[i32; 64\] = \[([^\]]+)\]/g)];
    const arr=m.map(match=>[match[1],match[2].match(/-?\d+/g).map(Number)]);
    if(![6,7].includes(arr.length)||arr.some(([k,a])=>a.length!==64))throw Error('eval.rs · table');
    cache.set(text,Object.fromEntries(arr));
  }
  return cache.get(text);
}
const header=s=>'<div class="mc-holes">'+s+'</div>';
const option=(k,t)=>'<option value="'+k+'">'+t+'</option>';
export function makeTables({el,t,sense,source}){
  const body=el('weightsBody');
  const cells=body.closest('.mc').querySelectorAll('.mc-cell');
  let request=0;
  const clear=()=>{for(const c of cells)c.removeAttribute('data-probe')};
  function mark(a,b){
    clear();
    if(a!=null)cells[a%64].dataset.probe='1';
    if(b!=null)cells[b%64].dataset.probe='1';
  }
  function showMorue(fen,model,op,active){
    const pieces=grid(fen),src=source.src[keyOf(model)],arr=pst(src);
    const piecesByKind=Object.fromEntries(['pawn','knight','bishop','rook','queen','king'].map((name,i)=>[name,'PNBRQK'[i]]));
    const keys=Object.keys(arr),names=['兵','马','象','车','后','王'];
    const title=k=>{
      const name=k.split('_')[0].toLowerCase(),n='PNBRQK'.indexOf(piecesByKind[name]);
      return t(name[0].toUpperCase()+name.slice(1),names[n])+(k.endsWith('MIDDLEGAME')?t(' · middlegame',' · 中局'):k.endsWith('ENDGAME')?t(' · endgame',' · 残局'):'');
    };
    const keyOfPiece=k=>piecesByKind[k.split('_')[0].toLowerCase()];
    const focus=op.glow>=0?pieces[op.glow]:model===2&&pieces.includes('B')?'B':'K';
    const menu=keys.filter(k=>keyOfPiece(k)===focus.toUpperCase());
    const white=focus===focus.toUpperCase();
    const selected=active&&active.phase>=2400?menu[0]:menu.at(-1);
    body.innerHTML=header('<select aria-label="'+t('Piece table','位置表')+'">'+keys.map(k=>option(k,title(k))).join('')+'</select>'+
      '<select aria-label="'+t('Color','颜色')+'">'+option('w',t('White','白方'))+option('b',t('Black','黑方'))+'</select><output></output>')+
      '<div class="mc-pst"></div><p></p><p></p>';
    const [kind,side]=body.querySelectorAll('select'),[explain,bottom]=body.querySelectorAll('p');
    kind.value=selected;side.value=white?'w':'b';
    const panel=body.querySelector('.mc-pst'),value=body.querySelector('output');
    const render=()=>{
      clear();
      const k=kind.value,white=side.value==='w',a=arr[k],man=keyOfPiece(k);
      panel.replaceChildren();
      const s0=src.slice(0,src.indexOf('const '+k+':')).split('\n').length;
      bottom.textContent='eval.rs · L'+s0+' · '+k;
      const mask=(i)=>white?(i^56):i;
      const busy=[],buttons=new Map();
      function choose(s){
        for(const [i,e] of buttons)e.setAttribute('aria-pressed',String(s===i));
        const raw=a[mask(s)];
        value.textContent=square(s)+'  '+signed(raw)+' cp';
        mark(s);
        const name=white?man:man.toLowerCase();
        explain.textContent=label(name,t)+' · '+square(s)+' · '+t('cell ','索引 ')+mask(s)+t(' of 64. This score is added to the value of that piece.','（共 64 项）。此分值加到棋子的子力上。');
        if(k.startsWith('KING_')&&model!==0&&active&&active.fen===fen){
          const p=Math.min(active.phase,2400),mid=arr.KING_TABLE_MIDDLEGAME[mask(s)],end=arr.KING_TABLE_ENDGAME[mask(s)];
          explain.textContent+=t(' King blend ',' 王的位置分 ')+signed(mid)+' × '+p+'/2400 + '+signed(end)+' × '+(2400-p)+'/2400 = '+signed(Math.trunc((mid*p+end*(2400-p))/2400))+' cp';
        }
      }
      const flip=body.closest('.mc').querySelector('[data-mc=b]').getAttribute('aria-pressed')==='true';
      for(let j=0;j<64;j++){
        const i=flip?63-(j^56):j^56,x=a[mask(i)];
        const on=pieces[i]===(white?man:man.toLowerCase());
        const b=document.createElement('button');
        b.type='button';b.textContent=signed(x);b.dataset.at=square(i);
        if(on){b.dataset.on='1';busy.push(i)}
        b.style.backgroundColor='rgb('+(x<0?'218 109 58':'40 191 156')+' / '+Math.min(.62,.05+Math.abs(x)/96)+')';
        b.title=square(i)+' · '+signed(x)+' cp';b.setAttribute('aria-label',b.title);
        b.onclick=()=>choose(i);
        panel.append(b);buttons.set(i,b);
      }
      choose(busy.includes(op.glow)?op.glow:busy[0]??(white?4:60));
    };
    kind.onchange=side.onchange=render;render();
  }
  async function showSense(fen,s,id){
    body.textContent=t('Reading the table…','正在读取权重表…');
    const {probe,v}=await(lookup??=tables());
    if(id!==request)return;
    const details=probe(fen,true),a=details.cells;
    if(s&&s.fen===fen&&String(s.square)!==String(details.square))throw Error('Position · table sum');
    const labelOf=i=>label('PNBRQKpnbrqk'[Math.floor(i/64)],t)+' '+square(i%64);
    const piece=c=>labelOf(c.a)+(c.a!==c.b?' · '+labelOf(c.b):'');
    const ranges=[
      [0,a.length,t('Active squares & pairs','当前局面的位置与组合')],
      [0,384,t('Piece squares','位置表')],
      [384,135440,t('Pieces in pairs','组合表')],
      [135440,167036,t('Other terms','其余特征')],
      [0,167036,t('All weights','全部权重')]];
    const count=48;
    body.innerHTML=header('<select aria-label="'+t('Table','选择权重表')+'">'+ranges.map((r,i)=>option(i,r[2])).join('')+'</select>'+
      '<button type="button" aria-label="'+t('Previous block','上一组')+'">‹</button><input type="number" step="1" aria-label="'+t('Row or index','行号或索引')+'">'+
      '<button type="button" aria-label="'+t('Next block','下一组')+'">›</button><output></output>')+
      '<div class="mc-hex"><p></p><p></p></div><div class="mc-terms"></div>';
    const [prev,next]=body.querySelectorAll('button'),sel=body.querySelector('select');
    const [total,hex]=body.querySelectorAll('p'),rows=body.querySelector('.mc-terms');
    const input=body.querySelector('input'),caption=body.querySelector('output');
    let k=0,at=0;
    total.textContent=(s?.fen===fen?t('Checked against the call','已与本次调用核对'):t('Computed on this board','按当前棋盘另算'))+
      t(' · squares and pairs ',' · 位置与组合合计 ')+signed(details.square[0])+' / '+signed(details.square[1])+t(' (middle / end × 16)','（中局 / 残局 × 16）');
    const render=x=>{
      const [start,end]=ranges[k];
      at=Math.min(end-1,Math.max(start,Number.isInteger(x)?x:start));
      const lo=start+Math.floor((at-start)/count)*count,hi=Math.min(end,lo+count);
      prev.disabled=lo===start;next.disabled=hi===end;
      const bias=k?0:1;
      input.min=String(start+bias);input.max=String(end-1+bias);
      caption.textContent='/ '+number(end-1+bias);
      rows.innerHTML='<div><span>'+t('Table index','表索引')+'</span><span>'+t('Piece or byte offset','棋子或字节偏移')+'</span><span>'+t('MG','中局')+'</span><span>'+t('EG','残局')+'</span></div>';
      const choose=(i,c,b)=>{
        mark(c.a,c.b);at=i;input.value=i+bias;
        for(const o of rows.querySelectorAll('button'))o.setAttribute('aria-pressed',String(o===b));
        const raw=[0,1,2,3].map(x=>v.getUint8(c.offset+x).toString(16).padStart(2,'0')).join(' ');
        hex.textContent='table.bin +'+c.offset+' · '+raw+' · int16 LE'+(c.sign===-1?t(' · color swap and rank reflection reverse the sign',' · 互换颜色并上下镜像后取反'):'');
      };
      let target;
      for(let i=lo;i<hi;i++){
        const offset=8+4*i;
        const c=k?{index:i,offset,mg:v.getInt16(offset,true),eg:v.getInt16(offset+2,true)}:a[i];
        const b=document.createElement('button');
        b.type='button';b.dataset.index=c.index;
        for(const value of [String(c.index),k?'+'+offset:piece(c),signed(c.mg),signed(c.eg)]){
          const span=document.createElement('span');span.textContent=value;b.append(span);
        }
        b.onclick=()=>choose(i,c,b);rows.append(b);
        if(i===at)target=b;
      }
      target?.click();
      body.scrollTop=Math.max(0,(target?.offsetTop||0)-200);
    };
    sel.onchange=()=>{k=+sel.value;render()};
    input.onchange=()=>render(Math.trunc(input.valueAsNumber)-(k?0:1));
    input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
    prev.onclick=()=>render(at-count);next.onclick=()=>render(Math.min(ranges[k][1]-1,at+count));
    render();
  }
  return {
    leave(){request++;clear()},
    show(fen,model,op,sample){
      const id=++request;
      clear();body.scrollTop=0;
      if(sense)showSense(fen,sample,id).catch(e=>{if(id===request){lookup=null;body.textContent=e.message}});
      else showMorue(fen,model,op,sample);
    }
  };
}
