// The apparatus is schematic. All plotted points are from the current spectrum
// or the exact terms in the active centered dot product.
export const bottle=`<svg id="ew-apparatus" viewBox="0 0 170 240" class="ew-bottle" aria-hidden="true">
  <defs>
    <linearGradient id="ew-glass">
      <stop stop-color="#375149"/><stop offset=".065" stop-color="#b1d3c7"/><stop offset=".15" stop-color="#4d6a5f"/>
      <stop offset=".45" stop-color="#293531"/><stop offset=".77" stop-color="#2a403a"/><stop offset=".94" stop-color="#658b7e"/><stop offset="1" stop-color="#27433b"/>
    </linearGradient>
    <linearGradient id="ew-drink">
      <stop stop-color="#612207"/><stop offset=".1" stop-color="#9f4912"/><stop offset=".37" stop-color="#dc8832"/>
      <stop offset=".72" stop-color="#ad5016"/><stop offset=".88" stop-color="#86400a"/><stop offset="1" stop-color="#551f05"/>
    </linearGradient>
    <linearGradient id="ew-cap"><stop stop-color="#252826"/><stop offset=".22" stop-color="#676a66"/><stop offset=".76" stop-color="#2c302e"/><stop offset="1" stop-color="#161716"/></linearGradient>
    <radialGradient id="ew-light"><stop stop-color="#fff7cf" stop-opacity=".9"/><stop offset="1" stop-color="#ffcc55" stop-opacity="0"/></radialGradient>
    <pattern id="ew-ridges" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M1 0v3" stroke="#000" stroke-opacity=".44"/></pattern>
  </defs>
  <ellipse cx="85" cy="221" rx="60" ry="9" fill="#060e0a"/>
  <path d="M71 38H99L101 69Q102 77 121 86Q130 91 130 111V206Q130 220 115 221H55Q40 220 40 206V111Q40 91 49 86Q68 77 69 69Z" fill="url(#ew-glass)" stroke="#85a399" stroke-width="1.25"/>
  <path d="M45 99Q85 102 125 99V204Q125 215 115 215H55Q45 215 45 204Z" fill="url(#ew-drink)"/>
  <ellipse cx="85" cy="100" rx="40" ry="3.5" fill="#ffa850" opacity=".72"/>
  <path d="M54 205v-99q0-12 6-17l12-9" stroke="#fffbe9" stroke-opacity=".36" stroke-width="5" stroke-linecap="round" fill="none"/>
  <path d="M120 206V108 M74 52v15" stroke="#f9f4df" stroke-opacity=".5" stroke-width="2.3" stroke-linecap="round"/>
  <rect x="67" y="17" width="36" height="29" rx="4" fill="url(#ew-cap)" stroke="#747a76"/>
  <rect x="67" y="19" width="36" height="22" fill="url(#ew-ridges)"/>
  <path d="M67 39H103" stroke="#dfa95b" stroke-width="3"/>
  <path d="M68 48H102M48 210Q85 215 122 210" fill="none" stroke="#f6f3e1" opacity=".45" stroke-width="2"/>
  <rect x="43" y="125" width="84" height="51" rx="2" fill="#f3e8ce"/>
  <path d="M47 129H123V172H47Z" fill="none" stroke="#b9925d"/>
  <text x="85" y="143" text-anchor="middle" font-size="9" letter-spacing="1.3" fill="#7c613d">E T H A N O L</text>
  <text x="85" y="165" text-anchor="middle" font-weight="650" font-size="21" fill="#342b1b" class="ew-sticker">?</text>
  <g fill="url(#ew-cap)" stroke="#79928a">
    <rect x="2" y="177" width="21" height="28" rx="4"/><rect x="24" y="182" width="6" height="18" rx="2"/>
    <rect x="145" y="167" width="21" height="48" rx="4"/><rect x="139" y="176" width="6" height="30" rx="2"/>
  </g>
  <g class="ew-beam"><path d="M30 190H139" stroke-width="10" stroke="#ffe087" opacity=".2"/>
    <path d="M30 190H139" stroke-width="2.4" stroke="#fff8b9"/>
    <ellipse cx="49" cy="190" rx="18" ry="20" fill="url(#ew-light)"/>
    <circle class="ew-sweep" cx="30" cy="190" r="5" fill="#fff"/>
    <circle cx="155" cy="174" r="3" fill="#63f5d1"/>
  </g>
</svg>`;

export function render(canvas,t,state){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(!w||!h)return;
  const d=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  const ctx=canvas.getContext('2d');ctx.scale(d,d);
  const hot='#ff9d6a',mint='#88d8c3',muted='#adbab4',grid='#34443f',x0=5,x1=w-5;
  function segment(x,y,X,Y,c,size=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.strokeStyle=c;ctx.lineWidth=size;ctx.stroke();
  }
  function label(x,y,txt,col=muted,right=false){
    ctx.fillStyle=col;ctx.font=(w<300?'11':'12')+'px system-ui, sans-serif';
    ctx.textAlign=right?'right':'left';ctx.fillText(txt,x,y);
  }
  function panel(y0,y1,data,first,last,cursor){
    let lo=Infinity,hi=-Infinity;
    for(let i=first;i<last;i++){hi=Math.max(hi,data[i]);lo=Math.min(lo,data[i])}
    const x=i=>x0+(i-first)*(x1-x0)/(last-first-1);
    const y=i=>y1-(data[i]-lo)*(y1-y0)/(hi-lo||1);
    segment(x0,y1,x1,y1,grid);
    segment(x0,(y0+y1)/2,x1,(y0+y1)/2,grid);
    if(first===0&&state.from){
      ctx.fillStyle='#ff996023';ctx.fillRect(x(1200),y0-3,x(1669)-x(1200),y1-y0+6);
      for(const i of [1200,1669])segment(x(i),y0-3,x(i),y1+3,hot);
    }
    const line=(i,j,c,width)=>{
      ctx.beginPath();ctx.moveTo(x(i),y(i));
      for(let k=i+1;k<=j;k++)ctx.lineTo(x(k),y(k));
      ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
    };
    line(first,last-1,first===0?mint:'#798b82',1.5);
    if(cursor!=null){
      line(1200,cursor,hot,2);
      segment(x(cursor),y0-3,x(cursor),y1+3,'#ffad82a0');
      ctx.beginPath();ctx.arc(x(cursor),y(cursor),3.7,0,Math.PI*2);ctx.fillStyle=hot;ctx.fill();
    }
  }
  const scan=state.raw, idx=state.hi?1199+state.hi:null;
  if(!scan)return;
  label(x0,14,t('Measured spectrum','实测光谱'));label(x1,14,'0 – 1750',muted,true);
  panel(24,h*.32,scan,0,1751,idx);
  label(x0,h*.32+25,t('Selected band','所选波段'),state.from?hot:muted);
  label(x1,h*.32+25,'1200 – 1669',muted,true);
  if(state.from)panel(h*.32+36,h*.7,scan,1200,1670,idx);
  label(x0,h*.7+23,t('Channel effects','逐点贡献'));
  if(state.hi)label(x1,h*.7+23,state.hi+' / 470',hot,true);
  const mid=h*.85+13;
  segment(x0,mid,x1,mid,grid);
  if(state.hi){
    const m=Math.max(.01,...state.terms.map(Math.abs));
    for(let i=0;i<state.hi;i++){
      const x=x0+i*(x1-x0)/469,v=state.terms[i];
      segment(x,mid,x,mid-v*(h-mid-3)/m,v>0?mint:hot,Math.max(.7,(x1-x0)/470));
    }
  }
}
