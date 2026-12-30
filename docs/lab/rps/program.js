import {tracePanel} from '../trace-panel.js';
import {annotations} from '../inspect.js';
import {lines,create,decode,upstream,revision} from './core.js';

function guide(t){
  return {
    title:t('Can it guess your next move?','下一拳，能猜中吗？'),
    summary:t('Repeat a move twice and the program expects it again. Play two different moves and it expects the third. The trace shows the match code. Its indented lines check the previous prediction after you throw. Original shows both compact programs.',
      '连续两拳相同，程序就猜你会重复。两拳不同，它就猜剩下的那种。逐行执行展示对局程序，缩进行在你出拳后核对上一轮作出的预测。原始代码中可以查看两个紧凑程序。'),
    notes:[
      t('Start fresh. The model locks in a random opening move. Round one counts toward the match score and has no prediction.',
        '重新开局，模型先随机锁定第一拳。这一拳只计入胜负，没有预测。'),
      t('Read one throw. Rock is 0, paper is 1 and scissors is 2. The program can read a new throw only after locking in its own move.',
        '读取一次出拳。0 是石头，1 是布，2 是剪刀。只有模型锁定自己的出拳后，才能读取新输入。'),
      t('Reveal both saved values. “Guess” is the move the model thought you would play. The model plays the counter that beats that guess.',
        '公开两个已保存的值。“预测”是模型认为你会出的拳，模型实际出的是克制这一拳的手势。'),
      t('Only run the check if the model made a guess. Skip it for the random opener.',
        '只在模型作过预测时检查。第一拳随机，不需要核对。'),
      t('Look up your throw from the previous round. The newly chosen throw stays out of this calculation.',
        '从记录取出你在上一轮出的拳。本轮的新手势不参与这次计算。'),
      t('Bitwise OR converts 8/a to an integer. Rock gives Infinity, which converts to 0. Paper gives 8 and scissors gives 4.',
        '按位或把 8/a 转成整数。石头对应无穷大，转成 0。布为 8，剪刀为 4。'),
      t('Recover the older throw’s code from the check register p. At startup undefined/4 gives NaN, which becomes 0. This acts like a rock before your opener.',
        '从校验寄存器 p 中还原更早一拳的编码。第一次 undefined/4 是 NaN，转成 0，等于开局前出过石头。'),
      t('Combine the two fields. The upper bits encode the more recent move. The lower bits encode the older one. The remainder p % 3 reconstructs the revealed guess.',
        '合并两个字段。高位存较新一拳的编码，低位存较早一拳的编码。取余 p % 3 可以还原本轮已揭晓的预测。'),
      t('Check the register, the actual guess and the 34-byte decoder. In the old byte, the top two bits store the older throw. Add a and read two bits at that offset from the right. The decoder then writes a into the top two bits.',
        '核对寄存器、实际预测和 34 字节解码器。旧字节高两位保存较早一拳。将它与 a 相加，从右往左偏移相应位数，读取两位。解码器随后把 a 写入高两位。'),
      t('Compute (3 + human − other) % 3. Zero is a draw, one a player win, two a model win. Count a correct guess only when called equals human.',
        '计算 (3 + human − other) % 3。0 代表平局，1 代表玩家赢，2 代表模型赢。仅当预测与玩家出拳相同时才算猜中。'),
      t('Run the original 19-byte closure exactly once on this round. It reads only your throw. Lock its prediction and the counter (guess + 1) % 3 for the next round. Both stay hidden until you choose.',
        '调用原始 19 字节函数一次。它只读取你刚出的拳。把下一轮的预测和应对手势 (预测 + 1) % 3 一起锁定，等你出拳后再揭晓。'),
      t('Stop after scoring round 30. No forecast is made for a 31st round. A fresh match resets both programs.',
        '第 30 拳计分后结束，不再预测第 31 拳。新对局会重置两个程序。')
    ]
  };
}
function original(box,t){
  const file=path=>upstream+'/blob/'+revision+'/'+path;
  function show(name,path,fn,description){
    const line=document.createElement('div'),title=document.createElement('a');
    title.href=file(path);title.textContent=name+' ↗';title.target='_blank';title.rel='noopener noreferrer';
    const copy=document.createElement('button'),code=document.createElement('code'),p=document.createElement('p');
    code.textContent=fn.toString();p.textContent=description;
    copy.textContent=t('Copy','复制');
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(code.textContent);copy.textContent=t('Copied','已复制')}
      catch{
        const range=document.createRange();range.selectNodeContents(code);
        const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
        copy.textContent=t('Selected','已选中');
      }
    };
    line.append(title,copy);box.append(line,code,p);
  }
  show('cycle.js · 19 B','models/cycle.js',create,t('The exact factory used for this match. The first call sets it up. Each of the first 29 rounds supplies a and produces the next guess.',
    '对局使用的原始函数。第一次调用完成初始化。前 29 拳揭晓后分别输入 a，得到下一拳的预测。'));
  show('decoder.js · 34 B','labs/dollar/decoder.js',decode,t('An equivalent check using the one-byte file. Two bits remember your earlier throw. The author fitted the other six by testing 21 valid patterns on 52,644 training examples.',
    '等价的单字节核验程序。前两位记住较早一拳。作者用 52,644 个训练样本比较了 21 种有效编码，选出后六位。'));
  const anchor=(path,label)=>{
    const a=document.createElement('a');a.href=path;a.textContent=label;
    a.target='_blank';a.rel='noopener noreferrer';box.append(a);
    return a;
  };
  anchor(new URL('./rps.bin',import.meta.url),t('Download','下载')+' rps.bin · 1 B · $ · 00 100100').download='rps.bin';
  const links=document.createElement('p');
  links.append(anchor(file('play/session.mjs'),t('Original match','原版对局')+' ↗'),' · ',
    anchor(new URL('./core.js',import.meta.url),t('Trace code','执行程序')+' ↗'),' · ',
    anchor(file('LICENSE'),'© 2026 muto404 · MIT'));
  box.append(links);
}
export function program({panel,tr:t,pretty},pin){
  const $=s=>panel.querySelector(s),scroll=$('.scrollcode'),listing=$('.listing');
  const intro=$('.guide-text'),source=$('.rp-source'),watch=$('.watch output');
  let mode='trace',picked=-1,lastKey='';
  const rows=lines.map((line,i)=>{
    const row=document.createElement('div'),btn=document.createElement('button');
    const b=document.createElement('b'),code=document.createElement('code');
    btn.className='statement';b.textContent=i+1;code.append(pretty(line));
    btn.append(b,code);row.append(btn);listing.append(row);
    btn.onclick=()=>{picked=picked===i?-1:i;pin(picked>=0)};
    return row;
  });
  const views=[...panel.querySelectorAll('[data-mode]')];
  const explain=annotations('rps',{lines,guide:guide(t)},t,intro,rows);
  const trace=tracePanel(scroll,t,i=>{picked=i;pin(true)},{
    note:t('One cycle is one round. Select a visit to inspect its value. The audit checks a guess already revealed. Seal calls the 19-byte predictor for the following round.',
      '一轮对应一次出拳。点选调用查看当时的值。audit 只核对已揭晓的预测。seal 调用 19 字节程序，预测下一拳。')
  });
  original(source,t);
  $('.rp-factory code').textContent=create.toString();
  function show(next){
    mode=next;picked=-1;lastKey='';
    views.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    scroll.classList.toggle('explaining',mode==='guide');
    $('.rp-factory').hidden=mode!=='trace';
    intro.hidden=mode!=='guide';listing.hidden=mode==='raw';source.hidden=mode!=='raw';
    scroll.scrollTop=0;
    pin(false);
  }
  for(const b of views)b.onclick=()=>show(b.dataset.mode);
  function paint(state){
    state.trace.label=t('Round '+state.trace.seq,'第 '+state.trace.seq+' 拳');
    const visit=trace.paint(state,mode==='trace',rows,picked);
    explain(state,mode==='guide',picked,visit);
    const index=picked<0?state.line:picked;
    rows.forEach((r,i)=>{
      r.classList.toggle('on',state.line===i);
      r.querySelector('.statement').setAttribute('aria-expanded',String(mode==='guide'||picked===i));
    });
    const prior=state.trace.visited[index];
    const value=visit?.value??state.values[index]??t('Not run yet','尚未执行');
    $('.watch span').textContent='L'+(index+1)+(prior&&prior!==state.trace.seq?' · #'+prior:'');
    watch.textContent=value;watch.title=value;
    const key=mode+'-'+index+'-'+picked+'-'+trace.expanded;
    if(key===lastKey)return;
    lastKey=key;
    if(mode!=='trace'||trace.expanded)return;
    const rect=scroll.getBoundingClientRect(),row=rows[index].getBoundingClientRect();
    if(row.top<rect.top+4)scroll.scrollTop+=row.top-rect.top-4;
    else if(row.bottom>rect.bottom-4)scroll.scrollTop+=Math.min(row.bottom-rect.bottom+4,row.top-rect.top);
  }
  return {paint,resize(state){if(mode==='trace'&&!trace.expanded){lastKey='';paint(state)}},follow(){picked=-1},live(){if(mode!=='trace')show('trace')},guide(i){show('guide');scroll.scrollTop+=rows[i].getBoundingClientRect().top-scroll.getBoundingClientRect().top-6}};
}
