import {binaryPrograms,readBinary,layout,base250,splitBits} from './binary.js?v=readout';
import {clearTable,goSource} from './fold.js';
import {nested} from '../calls.js';
import {referenceFile} from '../reference.js';
import {testSet} from './test-set.js?v=fold1';
import {parsePrograms, infer, linesFor, source, revision} from './engine.js?v=fold1';

const ink = '#f1f2ec', soft = '#b6bcb7', accent = '#ff6538', grid = '#363c39';
const mono = 'ui-monospace, "SFMono-Regular", Consolas, monospace';
const style = '.hp-digit';
const css = [
  ['','height:100%;width:100%;display:flex;flex-direction:column;padding:14px 16px;gap:12px;background:#171917;color:#f1f2ec;box-sizing:border-box;container-type:inline-size'],
  [' *','box-sizing:border-box'],
  [' button','font:500 13px/1.2 Geist,system-ui,sans-serif;cursor:pointer;color:#d5d9d4;border:none;background:transparent;border-radius:5px;min-height:30px;min-width:20px;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;padding:0 clamp(4px,1.7cqw,13px)'],
  [' button:hover','background:#343734;color:white'],
  [' button:focus-visible','outline:2px solid #ff6538;outline-offset:2px'],
  [' .d-tools','display:flex;align-items:center;gap:4px;flex-wrap:wrap'],
  [' .d-model','display:grid;grid-template-columns:repeat(5,minmax(0,1fr));width:clamp(224px,52cqw,340px);max-width:100%;padding:2px;border-radius:7px;background:#282b28;margin-right:auto'],
  [' .d-model button','padding:0;gap:3px;font-size:clamp(12px,3cqw,13px);font-variant-numeric:tabular-nums'],
  [' .d-model button[aria-pressed=true]','background:#edf0eb;color:#171917'],
  [' .d-tools>button','border:1px solid #515651'],
  [' .d-tools>button[aria-pressed=true]','color:#ff8d68;border-color:#ff8d68'],
  [' .d-kernel','height:30px;max-width:100%;background:#282b28;color:#edf0eb;border-radius:5px;font:500 13px Geist,system-ui,sans-serif;padding:0 4px;border:1px solid #515651;cursor:pointer'],
  [' .d-kernel:focus-visible','outline:2px solid #ff6538;outline-offset:1px'],
  [' .d-display','display:block;flex:1 1 0;width:100%;min-height:0;touch-action:pan-y'],
  [' .d-strip','display:flex;gap:4px;align-items:center;overflow-x:auto;scrollbar-width:none;flex-shrink:0;padding:3px 1px'],
  [' .d-strip button','flex:1 0 26px;padding:0;border:1px solid #424642;aspect-ratio:1;min-height:26px;max-height:44px'],
  [' .d-strip button[aria-pressed=true]','background:#492c21;border-color:#ff6538'],
  [' .d-strip canvas','display:block;width:100%;height:100%;max-height:42px']
].map(([suffix, body]) => style + suffix + '{' + body + '}').join('\n');

// Render a 28 × 28 sample, or a signed field, with nearest-neighbor pixel cells.
function raster(ctx, data, x, y, width, rows = 28, cols = 28, signed = false) {
  const size = width / cols, height = width / rows;
  const high = signed ? Math.max(1, ...data.map(Math.abs)) : 255;
  for (let i = 0; i < rows * cols; i++) {
    if (!data[i]) continue;
    ctx.fillStyle = data[i] < 0 ? accent : ink;
    ctx.globalAlpha = Math.min(1, Math.abs(data[i]) / high);
    const l = x + i % cols * size, t = y + Math.floor(i / cols) * height;
    ctx.fillRect(l, t, size - (size >= 4 ? .6 : 0), height - (height >= 4 ? .6 : 0));
  }
  ctx.globalAlpha = 1;
}

// Each small image is a real slice of K, the first of six input channels
// for one candidate digit. The view never writes into the inference arrays.
function sliceK(table,digit){
  return Float64Array.from({length:784},(_,i)=>table[i*60+digit]);
}
function plot(canvas, state, sample, hand, active, tr, jelly) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w < 40 || h < 50) return;
  const ratio = Math.max(2, devicePixelRatio);
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  function label(text, x, y, color = soft, size = 13, align = 'left') {
    ctx.font = '500 ' + size + 'px ' + mono; ctx.fillStyle = color;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
  }
  function line(x, y, w, h, color) {
    ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  }

  canvas.dataset.line=active;
  const narrow = w < 410, small = narrow ? 11 : 13;
  const width = Math.min(Math.floor(w * .43), Math.floor((h - 34) * .80));
  const size = Math.floor(width * .91), ox = Math.round((w * .47 - size) / 2);
  const fh = Math.min(Math.floor(size * .26), Math.floor(h - size - 35));
  const oy = Math.max(23, Math.round((h - size - fh) / 2));
  const name = hand ? tr('Handwritten', '手写输入') : tr('Label ', '标签 ') + sample.label;
  label(name, ox, oy - 15, ink, small);
  if (!hand) label('#' + sample.index, ox + size, oy - 15, soft, small, 'right');

  line(ox, oy, size, size, '#101210');
  for (let i = 0; i <= 28; i++) {
    const p = i * size / 28;
    line(ox + p, oy, .6, size, '#292e29'); line(ox, oy + p, size, .6, '#292e29');
  }
  const border = active === 0 || hand ? accent : '#626860';
  for (const x of [0, size]) for (const y of [0, size]) {
    line(ox + x, oy + y, x ? -9 : 9, 1.5, border);
    line(ox + x, oy + y, 1.5, y ? -9 : 9, border);
  }
  raster(ctx, sample.pixels, ox, oy, size);
  if (state.folded && state.scan!=null && state.prediction==null) {
    const y=oy+state.scan*size/28;
    line(ox,y,size,size/28,'rgba(255,101,56,.28)');
    line(ox,y,size,1,accent);
  }
  if (hand && !sample.pixels.some(Boolean)) {
    label(tr('Draw here', '在此手写'), ox + size / 2, oy + size / 2, ink, small, 'center');
  }
  if (fh >= 22) {
    const bands = jelly ? [
      [jelly === 96 ? state.down : state.aligned, jelly === 96 ? 'dy.T' : tr('Align', '校正'), active === (jelly === 96 ? 2 : 3)],
      [state.magnitude, tr('Edges', '边缘'), jelly === 96 ? active === 1 || active === 3 : active === 4 || active === 5],
      [state.features, 'sin', active === 6]
    ] : [
      [state.d1?.[0], '∂y', active === 1],
      [active === 2 ? state.d2?.[2] : state.z?.[2], active === 2 ? '∂²y' : 'X·∂²y', active === 2 || active === 3],
      [state.features ?? state.patch, 'iFFT', active === 4 || active === 5]
    ];
    // Show the current operation’s output. The flattened patch and responses
    // keep their outer dimension so all entries fit the thumbnail.
    const bits=jelly>0&&jelly<=86;
    if(state.folded){
      bands[0]=[state.d1?.[0],'∂y',active===7,28,28];
      bands[1]=[state.d2?.[2],'∂²y',active===8,28,28];
      bands[2]=state.table ? [sliceK(state.table,state.prediction??0),'K · '+(state.prediction??0),active===11,28,28]
        : [state.key,'key',true,3,19];
      if(active===2)bands[2]=[state.w.flatMap(a=>[...a]),'W',true,10,57];
    }else if(bits){
      const {rounds,bins}=layout(jelly);
      bands[0]=[state.x,active<=0?'X':active===1?state.pass+'/'+rounds:'√X',active>=0&&active<=2,state.h,state.width];
      bands[1]=[active===3?state.g.re:state.z?.im,active===3?'Re g':'Im Z',active===3||active===4,state.h,state.width];
      bands[2]=active===5?[state.a.re,'Re A',true,bins,state.h]:[state.features,'sin',active===6,bins,2*bins];
      if(jelly===86&&active===10)bands[2]=[state.features,'f′',true,bins,2*bins];
    }else if(jelly){
      if(jelly!==96&&active===1)bands[0]=[state.r,'r',true,4,7];
      if(jelly!==96&&active===2)bands[0]=[state.shifts,tr('Shift','位移'),true,4,7];
      if(active===(jelly===96?3:5))bands[1]=[state.fields[1],jelly===96?'D·A':'dx·dy',true,28,28];
      if(jelly===96&&active===4)bands[2]=[state.mode.flat(),'B',true,5,27];
      if(jelly===96&&active===5)bands[2]=[state.responses,'5×5×3',true,5,15];
    }else if(active===4)bands[2]=[state.patch,'iFFT',true,4,18];
    if(!state.folded&&active===(jelly?7:6)){
      const rows=state.key.length===38?2:state.key.length===40||state.key.length===45?5:state.key.length===64?8:state.key.length===54?6:3;
      bands[2]=[state.key,'key',true,rows,state.key.length/rows];
    }
    if(bits&&active===8){
      const columns=state.w[0].length;
      bands[2]=[state.w.flatMap(row=>[...row,...Array(columns-row.length).fill(0)]),'W',true,10,columns];
    }
    else if(!state.folded&&active===(jelly?8:7))bands[2]=[state.w.flatMap(a=>Array.from(a)),'W',true,10,state.key.length];
    bands.forEach(([map, title, focus, rows, cols], index) => {
      const x = ox + (size - fh) * index / 2, y = oy + size + 8;
      line(x, y, fh, fh, '#212522');
      if (map) raster(ctx, map, x, y, fh, rows ?? (index === 2 ? 8 : 28), cols ?? (index === 2 ? 8 : 28), true);
      if (focus) line(x, y, fh, 1.5, accent);
      label(title, x + fh / 2, y + fh + 9, focus ? accent : soft, small - 1, 'center');
    });
  }

  const sx = Math.ceil(.52 * w), end = w - 6;
  if(state.folded && !state.input){
    const n=state.terms??0, available=end-sx;
    label(tr('Build table','生成查找表'),sx,17,ink,small);
    label(n+'/57',end,17,accent,small,'right');
    line(sx,32,available,3,grid);
    line(sx,32,available*n/57,3,accent);
    const height=(h-69)/5, width=available/2;
    const side=Math.max(1,Math.min(height-5,width-18));
    for(let d=0;d<10;d++){
      const x=sx+width*(d%2), y=44+Math.floor(d/2)*height;
      label(d,x,y+side/2,soft,small);
      line(x+16,y,side,side,'#232724');
      if(state.table)raster(ctx,sliceK(state.table,d),x+16,y,side,28,28,true);
    }
    label('K[:, :, 0, 0, d]',sx,h-9,soft,small-1);
    return {ox,oy,size};
  }
  const first = jelly===86 && state.first && active<11;
  const second = jelly===86 && state.first && !first;
  const title = state.folded && state.prediction==null ? tr('Row ','行 ')+(state.rows??0)+'/28' : first ? tr('Pass 1', '第一轮') : second ? tr('Pass 2', '第二轮') : tr('Prediction','预测数字');
  label(title, sx, 17, ink, small);
  const choice = first ? state.firstWinner : state.prediction;
  label(state.digits?.length>1?tr('Tie','平分'):choice ?? '·', end - 6, 18, choice == null ? soft : accent, narrow ? 29 : 34, 'right');
  const y0 = 41, row = (h - y0 - 21) / 10;
  const max = state.scores ? Math.max(...state.scores.map(Math.abs),...(state.first||[]).map(Math.abs)) : 1;
  const exponent = Math.floor(Math.log10(max || 1));
  const x0 = sx + 18, x1 = end - (narrow ? 0 : 57), center = (x0 + x1) / 2;
  for (let i = 0; i < 10; i++) {
    const yy = y0 + (i + .5) * row, selected = state.digits?.includes(i) ?? (choice === i);
    const value = state.scores?.[i], color = selected ? accent : '#a3ada4';
    label(i, sx, yy, selected ? accent : ink, small);
    line(x0, yy - 1, x1 - x0, 1, grid);
    if (value != null) {
      const dx = .48 * (x1 - x0) * value / (max || 1);
      const height = row * .42;
      line(center, yy - height / 2, dx, height, color);
      if(second)line(center+.48*(x1-x0)*state.first[i]/(max||1)-.7,yy-height*.82,1.4,height*1.64,'#9ed6d1');
      if (!narrow) label((value / 10 ** exponent).toFixed(2), end, yy, color, small, 'right');
    }
  }
  line(center, y0 + 2, 1, row * 10 - 4, '#68706b');
  label(second ? tr('│ First pass','│ 第一轮') : jelly ? tr('Highest wins', '最大值胜出') : tr('Lowest wins', '最小值胜出'), sx, h - 9, soft, small);
  if (!narrow && state.scores) label('×10^' + exponent, end, h - 9, soft, small, 'right');
  return {ox, oy, size};
}

export async function load({view, zh, signal, restart}) {
  const tr = (a, b) => zh ? b : a;
  const [response,extra] = await Promise.all([
    referenceFile('https://raw.githubusercontent.com/' + revision, {signal, credentials:'omit'}),
    Promise.all(binaryPrograms.map(spec=>readBinary(spec,signal).catch(error=>{
      signal.throwIfAborted();
      console.warn('MNIST '+spec.size+' B',error);
      return null;
    })))
  ]);
  if (!response.ok) throw new Error(tr('Cannot load MNIST programs', '无法加载 MNIST 原程序'));
  const programs = await parsePrograms(await response.text());
  programs.push(...extra.filter(Boolean));
  signal?.throwIfAborted();
  const samples = window.catalog.samples;
  const root = document.createElement('div'); root.className = 'hp-digit';
  root.innerHTML = '<style>' + css + '</style><div class="d-tools">' +
    '<div class="d-model">'+programs.map(p=>'<button>'+p.size+' B</button>').join('')+'</div>' +
    '<select class="d-kernel"><option value="fft">FFT</option><option value="table">'+tr('Table','查表')+'</option></select>' +
    '<button class="d-mode"></button><button class="d-next"></button></div>' +
    '<canvas class="d-display"></canvas><div class="d-strip"></div>';
  view.replaceChildren(root);
  const q = s => root.querySelector(s);
  const canvas = q('.d-display'), strip = q('.d-strip'), mode = q('.d-mode'), next = q('.d-next');
  const selectors = [...root.querySelectorAll('.d-model button')];
  let variant = Math.max(0, programs.findIndex(p => p.size === Number(new URL(location.href).searchParams.get('model')))), index = 7, hand = false, active = -1, state = {}, dirty = true;
  const kernel=q('.d-kernel'), direct=programs[0], folded={...direct,folded:true};
  kernel.ariaLabel=kernel.title=tr('154 B · inverse FFT or precomputed table','154 B · 逆傅里叶变换或预先生成查找表');
  const isFolded=()=>variant===0&&programs[0]===folded;
  if(variant===0&&new URL(location.href).searchParams.get('kernel')==='table')programs[0]=folded;
  if(extra.some(p=>!p)){
    const notice = document.createElement('span');
    notice.textContent = binaryPrograms.filter((_,i)=>!extra[i]).map(p=>p.size+' B').join(', ')+tr(' unavailable',' 暂不可用');
    notice.style.cssText = 'color:#ff996b;font-size:12px';
    q('.d-tools').appendChild(notice);
  }
  let bounds, stroke, manual = false, advance = false;
  const sketch = {pixels: new Uint8Array(784)};
  let external = null;
  const current = () => hand ? sketch : external ?? samples[index];
  const mark = () => { dirty = true; };

  const thumbnails = samples.map((sample, i) => {
    const button = document.createElement('button'), tile = document.createElement('canvas');
    tile.width = 56; tile.height = 56;
    raster(tile.getContext('2d'), sample.pixels, 0, 0, 56);
    button.appendChild(tile); strip.appendChild(button);
    button.title = tr('Test image ', '测试图 ') + '#' + sample.index;
    button.setAttribute('aria-label', button.title);
    button.onclick = () => { hand = false; index = i; begin(true); };
    return button;
  });

  const test=testSet({root,programs,tr,signal,
    select:sample=>{ hand=false; external=sample; setSample(sample.index); begin(true); },
    examples:()=>{ external=null; setSample(); begin(true); }
  });
  function setSample(n) {
    const url=new URL(location.href);
    if(n===undefined)url.searchParams.delete('sample');
    else url.searchParams.set('sample',n);
    history.replaceState(null,'',url);
  }
  // Compare the same test image even if a full pass hasn't been requested.
  // These inferences are independent of the active single-line trace.
  const answers = selectors.map((button,i) => {
    const result=document.createElement('span');
    result.className='d-result';
    result.hidden=true;
    button.append(result);
    return result;
  });
  function sync() {
    kernel.hidden=variant!==0;
    kernel.value=isFolded()?'table':'fft';
    test.update(external?.index,variant);
    selectors.forEach((b, i) => {
      b.setAttribute('aria-pressed', variant === i);
      const answer=answers[i];
      answer.hidden=!external;
      const language=programs[i].size<=130?'Jelly':'NumPy';
      b.title=language;
      b.removeAttribute('aria-label');
      if(!external){answer.textContent='';return}
      const result={};
      // Keep the comparison outside the live trace and its initialization.
      for(const _ of infer(result,i===0?direct:programs[i],external.pixels)){}
      const digit=result.prediction,correct=digit===external.label;
      answer.textContent=digit;
      answer.classList.toggle('d-wrong',!correct);
      b.title=language+' '+programs[i].size+' B · '+tr('Predicted ','预测 ')+digit+
        ' · '+tr('Label ','标签 ')+external.label;
      b.setAttribute('aria-label',b.title);
    });
    const selected=selectors[variant],group=selected.parentElement;
    const x=selected.offsetLeft-selectors[0].offsetLeft;
    if(x<group.scrollLeft||x+selected.offsetWidth>group.scrollLeft+group.clientWidth)group.scrollLeft=x-group.clientWidth*.4;
    thumbnails.forEach((b, i) => b.setAttribute('aria-pressed', !hand && i === index));
    if (!hand && !external) {
      const left = thumbnails[index].offsetLeft - thumbnails[0].offsetLeft;
      if (left < strip.scrollLeft || left + thumbnails[index].offsetWidth > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = left - strip.clientWidth * .45;
    }
    mode.textContent = hand ? tr('Samples', '样本') : tr('Draw', '手写');
    mode.setAttribute('aria-pressed', hand);
    next.textContent = hand ? tr('Clear', '清空') : tr('Next', '下一张');
    canvas.style.touchAction = hand ? 'none' : 'pan-y';
    canvas.style.cursor = hand ? 'crosshair' : 'auto';
    mark();
  }

  function reset() {
    clearTable(folded);
    index = 7; hand = false; manual = !!external; advance = false; active = -1; state = {}; stroke = null;
    sync();
  }

  function begin(once) {
    manual = once; advance = false; active = -1; state = {}; stroke = null;
    sync(); restart();
  }
  kernel.onchange=()=>{
    clearTable(folded);
    programs[0]=kernel.value==='table'?folded:direct;
    selectProgram(0);
  };
  selectors.forEach((button, i) => button.onclick = () => selectProgram(i));
  function selectProgram(i){
    variant = i;
    const url = new URL(location.href);
    url.searchParams.set('model', programs[i].size);
    if(isFolded())url.searchParams.set('kernel','table');
    else url.searchParams.delete('kernel');
    history.replaceState(null, '', url);
    api.lines = linesFor(programs[i]); api.raw = programs[i].raw;
    begin(true);
  }
  next.onclick = () => {
    if (hand) sketch.pixels.fill(0);
    else if(external)return test.next();
    else index = (index + 1) % samples.length;
    begin(true);
  };
  mode.onclick = () => {
    test.leave();
    external=null;setSample();
    hand = !hand;
    if (hand) sketch.pixels.fill(0);
    begin(true);
  };

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left - bounds.ox) / bounds.size * 28,
            (e.clientY - r.top - bounds.oy) / bounds.size * 28];
  }
  function paint(e) {
    if (!stroke || !bounds) return;
    const [x, y] = point(e), [x0, y0] = stroke;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) * 2));
    for (let t = 1; t <= steps; t++) {
      const a = x0 + (x - x0) * t / steps, b = y0 + (y - y0) * t / steps;
      for (let i = Math.max(0, Math.floor(b - 2)); i <= Math.min(27, b + 2); i++)
        for (let j = Math.max(0, Math.floor(a - 2)); j <= Math.min(27, a + 2); j++) {
          const alpha = Math.min(1, 2 - Math.hypot(j + .5 - a, i + .5 - b));
          if (alpha > 0) sketch.pixels[i * 28 + j] = Math.max(sketch.pixels[i * 28 + j], Math.round(alpha * 255));
        }
    }
    stroke = [x, y]; state = {}; active = -1; mark(); draw();
  }
  canvas.onpointerdown = e => {
    if (!hand || !bounds || !e.isPrimary || e.button !== 0) return;
    const p = point(e);
    if (p.some(v => v < 0 || v >= 28)) return;
    canvas.setPointerCapture(e.pointerId);
    // Cancel an in-flight classification as soon as the input changes.
    // Releasing the pointer starts a fresh pass over the completed drawing.
    state = {}; active = -1; mark();
    restart({preservePause:true});
    stroke = p; paint(e);
  };
  canvas.onpointermove = e => { if (e.isPrimary) paint(e); };
  canvas.onlostpointercapture = () => { if (stroke) begin(true); };

  function* tick() {
    if (advance && !hand) { index = (index + 1) % samples.length; sync(); }
    if (hand && (stroke || !sketch.pixels.some(Boolean))) return true;
    state = {};
    for (const event of nested('infer',infer(state, programs[variant], current().pixels))) {
      if (stroke) return true;
      active = event.line; mark();
      if (active === api.lines.length - 1) event.hold = .95;
      yield event;
    }
    advance = !hand && !external;
    const stop = manual || hand || !!external;
    manual = false;
    return stop;
  }
  function draw() {
    if (!dirty) return;
    bounds = plot(canvas, state, current(), hand, active, tr, programs[variant].size <= 130 ? programs[variant].size : 0);
    canvas.setAttribute('aria-description',state.folded ? 'K '+(state.terms??0)+'/57 · '+tr('Row ','行 ')+(state.rows??0)+'/28' : state.first ? tr('Pass 1','第一轮')+' · '+state.firstWinner : '');
    canvas.setAttribute('aria-label', (hand ? tr('Handwriting', '手写输入') : '#' + current().index)
      + ' · ' + tr('prediction ', '预测 ') + (state.prediction ?? '—'));
    dirty = !bounds;
  }
  const resize = new ResizeObserver(() => { mark(); draw(); });
  resize.observe(canvas);
  const api = {
    get liveSource(){return isFolded()},
    originals(raw){
      const link=document.createElement('a');
      link.href=goSource;
      link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=tr('Go table implementation · mattn','Go 查表实现 · mattn');
      raw.append(document.createElement('br'),link);
    },
    get language() { return variant >= 2 ? 'Jelly' : 'Python + NumPy'; },
    get source() { return programs[variant].source ?? source; },
    get bitRows(){
      const p=programs[variant];
      return p.size<=86 ? splitBits(base250(p.key),layout(p.size).chunk) : null;
    },
    get key() { return programs[variant].key; },
    lines: linesFor(programs[variant]), raw: programs[variant].raw, tick, reset, draw, get dt(){return isFolded() ? .41 : 1.32},
    time: () => (external ? '' : (hand ? tr('Handwriting', '手写') : '#' + current().index) + ' · ') + (isFolded()?tr('Table · 367.5 KiB','查表 · 367.5 KiB'):(variant >= 2 ? 'Jelly' : 'NumPy') + ' ' + programs[variant].size + ' B'),
    readout: () => [
      ...(isFolded()?[[tr('Ink','笔画像素'),String(state.ink??'—')]]:[]),
      hand ? [tr('Input', '输入'), '28 × 28'] : [tr('Label', '真值'), String(current().label)],
      [tr('Prediction', '预测'), String(state.digits?.join(', ') ?? state.prediction ?? '—')]
    ],
    destroy() { test.destroy(); resize.disconnect(); root.remove(); }
  };
  sync(); draw();
  const requested=new URL(location.href).searchParams.get('sample');
  if(requested!==null&&/^\d{1,4}$/.test(requested))await test.open(Number(requested),false);
  return api;
}
