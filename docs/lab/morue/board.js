// Original chess set and board · LV Robotics Lab · AGPL-3.0-only
const plinth='<path d="M11 52c0-4 5-6 6-9h30c1 3 6 5 6 9l2 4H9z"/><path d="M13 51h38" fill="none"/>';
const shape={
  p:'<path d="M20 44q6-8 6-15a11 11 0 1 1 12 0q1 8 6 15z"/><path d="M23 31h18" fill="none"/>',
  b:'<circle cx="32" cy="9" r="4"/><path d="M18 44q8-8 7-12C14 26 23 17 32 10l5 5-8 10 10-7q7 10 0 14-1 4 7 12z"/><path d="M21 33h22M27 28h9" fill="none"/>',
  k:'<path d="M32 5v14M25 10h14" stroke-width="5"/><path d="M20 45q-1-8-6-14C7 19 22 15 28 23q4-11 8 0c8-9 21-3 14 8q-5 6-6 14z"/><path d="M18 37q14-5 28 0M32 32l-4-9m4 9 4-9" fill="none"/>',
  q:'<path d="M19 44 9 17l13 11-1-14 8 12 3-17 4 17 8-12-2 14 13-11-10 27z"/><path d="M18 37q14-6 28 0" fill="none"/>'+[[9,16],[20,12],[32,8],[44,12],[55,16]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.2"/>`).join(''),
  n:'<path d="M17 44c2-8 10-9 13-19l-9 7-7 3-5-6 7-11 5-5-1-7 10 4c16-3 24 13 19 34z"/><path d="M32 13q12 3 10 20M13 27l2 1" fill="none"/><circle cx="23" cy="20" r="1.8" fill="currentColor" stroke="none"/>',
  r:'<path d="m17 44 4-5V25l-6-6V9h8v7h5V9h8v7h5V9h8v10l-6 6v14l4 5z"/><path d="M21 25h22M21 38h22" fill="none"/>'
};
const glyphs=Object.fromEntries([...'pbrnkqPBRNKQ'].map(p=>[p,`<svg viewBox="0 0 64 64" aria-hidden="true" class="mc-men ${p===p.toUpperCase()?'mc-white':'mc-black'}"><g stroke-width="2.45" stroke-linejoin="round" stroke-linecap="round">${shape[p.toLowerCase()]}${plinth}</g></svg>`]));
export const files='abcdefgh';
export const square=i=>files[i%8]+(1+Math.floor(i/8));
export const squareOf=s=>files.indexOf(s[0])+8*(Number(s[1])-1);
export const grid=fen=>fen.split(' ')[0].split('/').reverse().join('').replace(/\d/g,d=>'.'.repeat(+d));
export const notation=u=>u?u.slice(0,2)+' → '+u.slice(2,4)+(u[4]?'='+u[4].toUpperCase():''):'—';
export function label(p,t){
  const name={p:t('Pawn','兵'),b:t('Bishop','象'),n:t('Knight','马'),r:t('Rook','车'),q:t('Queen','后'),k:t('King','王')}[p.toLowerCase()];
  if(!name)return '';
  return (p===p.toUpperCase()?t('White ','白'):t('Black ','黑'))+name;
}
function path(from,to,flip,kind){
  const coord=i=>[i%8+.5,7.5-(i>>3)].map(v=>(flip?8-v:v)*100);
  const [x,y]=coord(squareOf(from)),[a,b]=coord(squareOf(to));
  const angle=Math.atan2(b-y,a-x)*180/Math.PI,d=Math.hypot(b-y,a-x)-21;
  return `<g class="mc-arr ${kind}" transform="translate(${x} ${y}) rotate(${angle})">
    <path d="M27 -6 H${d-26}V-18L${d} 0l-26 18V6H27Z"/></g>`;
}
export function chessboard(box,t,onTap,signal){
  const squares=Array.from({length:64},(_,i)=>{
    const cell=document.createElement('button');
    cell.type='button';
    cell.className='mc-cell '+((i+(i>>3))%2?'mc-light':'mc-dark');
    cell.dataset.square=square(i);
    cell.addEventListener('click',()=>onTap(square(i)),{signal});
    box.append(cell);
    return cell;
  });
  const arrows=document.createElementNS('http://www.w3.org/2000/svg','svg');
  arrows.setAttribute('viewBox','0 0 800 800');
  arrows.setAttribute('aria-hidden','true');
  arrows.classList.add('mc-arrows');
  box.append(arrows);
  let prev='',reverse;
  return ({fen,flip=false,glow=-1,show=[],previous='',check=false,pick='',legal={},canMove=false})=>{
    const pieces=grid(fen),turn=fen.split(' ')[1];
    let destinations=new Set(Object.keys(legal).filter(u=>u.slice(0,2)===pick).map(u=>u.slice(2,4)));
    const marked=show[0]?.[0]||previous;
    for(let i=0;i<64;i++){
      const sq=square(i),p=pieces[i],cell=squares[i];
      const rank=flip?(i>>3):7-(i>>3),file=flip?7-i%8:i%8;
      if(flip!==reverse){
        cell.style.gridColumn=String(file+1);
        cell.style.gridRow=String(rank+1);
      }
      if(flip!==reverse||prev[i]!==p){
        cell.innerHTML=(glyphs[p]||'')+(rank===7?'<small class="file">'+sq[0]+'</small>':'')+(file===0?'<small class="rank">'+sq[1]+'</small>':'');
        cell.setAttribute('aria-label',(sq+' '+label(p,t)).trim());
      }
      cell.disabled=!canMove;
      const flags=[];
      if([marked.slice(0,2),marked.slice(2,4)].includes(sq))flags.push('step');
      if(i===glow||sq===pick)flags.push('focus');
      if(check&&p===(turn==='w'?'K':'k'))flags.push('danger');
      if(destinations.has(sq))flags.push(p==='.'?'spot':'capture');
      cell.dataset.marks=flags.join(' ');
    }
    const paths=show.filter(([u])=>u).slice().reverse().map(([u,k])=>path(u.slice(0,2),u.slice(2,4),flip,k)).join('');
    if(arrows.dataset.paths!==paths){arrows.dataset.paths=paths;arrows.innerHTML=paths}
    prev=pieces;reverse=flip;box.dataset.fen=fen;
  };
}
