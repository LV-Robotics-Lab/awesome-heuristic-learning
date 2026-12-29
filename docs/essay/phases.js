// Only the 128-drop comparison is selectable. The validation phase stays locked.
const {counts, tick:best, selection} = window.penSweep;
const chart=document.querySelector('.phase-chart');
const grid=chart.querySelector('.chart-grid');
const bars=chart.querySelector('.bars');
const slider=chart.querySelector('input');
const output=chart.querySelector('output');
const run=chart.querySelector('a');
const percent=n=>(100*n/selection.n).toFixed(2)+'%';
const columns=counts.map((count,i)=>{
  const bar=document.createElement('i');
  bar.style.height=(count/selection.n*100)+'%';
  if(i===best)bar.className='best';
  bars.append(bar);
  return bar;
});
for(const i of [0,6,12,18,24,30,36,42,47]){
  const tick=document.createElement('span');
  tick.style.left=((i+.5)/48*100)+'%';
  tick.textContent=i;
  chart.querySelector('.ticks').append(tick);
}
chart.querySelector('.measured-line').style.bottom=(selection.observed/selection.n*100)+'%';
function choose(i){
  slider.value=String(i);
  const label='Tick '+i+' · '+(i*20)+' ms · '+counts[i]+'/128 ('+percent(counts[i])+')';
  slider.setAttribute('aria-valuetext',label);
  output.textContent=label;
  for(let j=0;j<columns.length;j++)columns[j].classList.toggle('picked',j===i);
  run.textContent='Run tick '+i+' ↗';
  run.href=(location.protocol==='file:'?'../index.html':'../')+'?seed=845230&phase='+i+'#pen';
}
slider.oninput=()=>choose(Number(slider.value));
grid.onclick=e=>{
  const r=grid.getBoundingClientRect();
  choose(Math.max(0,Math.min(47,Math.floor(48*(e.clientX-r.left)/r.width))));
};
chart.querySelector('button').onclick=()=>choose(best);
choose(best);
chart.hidden=false;
