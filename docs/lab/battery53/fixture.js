// A schematic of the cell and probes. The two pointers encode capacity
// relative to 1.1 Ah. These are not instantaneous charge levels.
export function fixture(t){
  const ticks=Array.from({length:41},(_,i)=>{
    const y=65+5.15*i,major=i%5===0;
    return '<path d="M150 '+y+' h'+(major?10:5)+'" stroke="'+(major?'#d3dfd8':'#74827b')+'" />'+
      (major?'<text x="167" y="'+(y+4)+'" fill="'+(i===15?'#f7f9f2':'#a9b5ae')+'">'+(115-i)+'</text>':'');
  }).join('');
  return `<svg viewBox="0 0 205 337" role="img" aria-label="${t('Capacity relative to 1.1 ampere hours','相对于 1.1 安时额定容量的实测和估算值')}">
    <defs>
      <linearGradient id="bc-metal">
        <stop stop-color="#283432"/><stop offset=".12" stop-color="#8b9996"/><stop offset=".3" stop-color="#ebefea"/>
        <stop offset=".43" stop-color="#8f9996"/><stop offset=".64" stop-color="#e0e6da"/><stop offset=".83" stop-color="#66706c"/><stop offset="1" stop-color="#343936"/>
      </linearGradient>
      <linearGradient id="bc-jacket">
        <stop stop-color="#265651"/><stop offset=".1" stop-color="#3d807a"/><stop offset=".31" stop-color="#9dd7c6"/><stop offset=".38" stop-color="#8fcebd"/>
        <stop offset=".63" stop-color="#689989"/><stop offset=".87" stop-color="#427568"/><stop offset="1" stop-color="#203f3b"/>
      </linearGradient>
      <linearGradient id="bc-recess">
        <stop stop-color="#111b19"/><stop offset=".4" stop-color="#353f38"/><stop offset="1" stop-color="#222b26"/>
      </linearGradient>
      <linearGradient id="bc-ring" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop stop-color="#616863"/><stop offset=".4" stop-color="#2e3531"/><stop offset=".88" stop-color="#1c2624"/><stop offset="1" stop-color="#101413"/>
      </linearGradient>
      <pattern id="bc-marks" patternUnits="userSpaceOnUse" width="12" height="9">
        <rect x="0" y="0" width="2" height="9" fill="#222f2b"/><rect x="4" y="0" width="1" height="9" fill="#222f2b"/><rect x="7" y="0" width="3" height="9" fill="#222f2b"/>
      </pattern>
    </defs>
    <g fill="none" stroke-linecap="round">
      <path d="M0 29h21q6 0 6-6q0-12 17-12h17q16 0 16 12v13" stroke="#21110d" stroke-width="8"/>
      <path d="M0 29h21q6 0 6-6q0-12 17-12h17q16 0 16 12v13" stroke="#d14e30" stroke-width="6"/>
      <path d="M0 27.5h21q5 0 5-6q0-12 17-12h17q16 0 16 12v13" stroke="#ff9372" stroke-width="1.25"/>
      <path d="M0 308h19q9 0 9 7q0 10 16 10h17q16 0 16-12v-13" stroke="#0c1010" stroke-width="8"/>
      <path d="M0 306h19q10 0 10 7q0 10 15 10h17q15 0 15-12v-13" stroke="#596361" stroke-width="1.8"/>
    </g>
    <rect x="19" y="25" width="116" height="283" rx="16" fill="#0c100f" stroke="#36423d"/>
    <rect x="27" y="33" width="100" height="267" rx="13" fill="url(#bc-recess)" stroke="#030606"/>
    <rect x="72" y="23" width="10" height="28" rx="2" fill="url(#bc-metal)"/>
    <rect x="62" y="46" width="30" height="14" rx="4" fill="url(#bc-metal)"/>
    <rect x="32" y="51" width="90" height="226" rx="10" fill="url(#bc-metal)"/>
    <rect x="32" y="54" width="90" height="220" rx="8" fill="url(#bc-jacket)"/>
    <path d="M32 62h90v5H32z M32 69h90v2H32z M32 258h90v3H32z" fill="#0f3833" opacity=".86"/>
    <path d="M69 82h16m-8-8v16M69 245h16" stroke="#254841" stroke-width="2.4"/>
    <g fill="#112f2b" font-family="system-ui,sans-serif" text-anchor="middle">
      <text x="77" y="129" font-size="14" font-weight="700">Li-ion</text>
      <text x="77" y="157" font-size="22" font-weight="650" letter-spacing="-.7">1.1 Ah</text>
      <text x="77" y="175" font-size="12" font-weight="500">${t('Rated','额定容量')}</text>
    </g>
    <rect x="51" y="200" width="52" height="13" fill="url(#bc-marks)" opacity=".75"/>
    <path d="M64 277l26 3-26 5 26 5-26 5 26 5-18 3" stroke="#acb2ac" fill="none" stroke-width="2"/>
    ${[22,296].map(y=>`<g transform="translate(0 ${y})">
      <rect x="16" y="0" width="122" height="15" rx="4" stroke="#4d5852" fill="url(#bc-ring)"/>
      ${[27,127].map(x=>`<circle cx="${x}" cy="7" r="4" stroke="#111915" fill="#7f8883"/><path d="M${x-2} 5l4 4" stroke="#18231f" stroke-width="1.6"/>`).join('')}
      <rect x="62" y="3" width="30" height="8" rx="2" fill="url(#bc-metal)"/>
    </g>`).join('')}
    <g font-family="var(--mono,monospace)" font-size="13">
      <text x="149" y="44" fill="#c1ccc4">SOH %</text>${ticks}
    </g>
    <rect x="138" y="63" width="8" height="211" rx="4" fill="#080d0a" stroke="#46534c"/>
    <path d="M136 142.25h26" stroke="#effbf4" stroke-width="1.3" opacity=".5"/>
    <g class="bc-pointer" data-pin="actual" opacity="0">
      <path d="M128 -6H139L146 0L139 6H128Z" fill="#e5f6ed" stroke="#13201d"/>
    </g>
    <g class="bc-pointer" data-pin="estimate" opacity="0">
      <path d="M158 -6H147L140 0L147 6H158Z" fill="#ff824d" stroke="#30190e"/>
    </g>
    </svg>`;
}

export function pin(panel,field,value){
  const node=panel.querySelector('[data-pin="'+field+'"]');
  node.setAttribute('opacity',Number.isFinite(value)?'1':'0');
  if(Number.isFinite(value))node.setAttribute('transform','translate(0 '+(65+(115-value*100)*5.15)+')');
}
