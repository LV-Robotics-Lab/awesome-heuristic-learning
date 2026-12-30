import {nested} from '../calls.js';
import {source,model,classify} from './model.js?v=branch';
import {original} from '../upstream.js';

const samples=[
 ['English','英语','Can you hear the rain on the roof?'],
 ['Français','法语','Il fait très doux ce matin près de la rivière.'],
 ['Español','西班牙语','¿Quién dejó las llaves en el jardín?'],
 ['Português','葡萄牙语','O coração da cidade está cheio de música.'],
 ['Italiano','意大利语','Ogni mattina cammino vicino al lago.'],
 ['Svenska','瑞典语','Jag tycker om att läsa böcker.'],
 ['Nederlands','荷兰语','Wij fietsen elke dag door de stad.'],
 ['Türkçe','土耳其语','Bugün güzel bir gün.'],
 ['Deutsch','德语','Ich sehe die Sonne hinter den Bäumen.'],
 ['Dansk','丹麦语','Hvor går vi hen i aften?'],
 ['Ελληνικά','希腊语','Το φως πέφτει στα δέντρα.'],
 ['Русский','俄语','На улице идёт дождь.'],
 ['العربية','阿拉伯语','أين تقع أقرب محطة قطار؟'],
 ['हिन्दी','印地语','आज मौसम बहुत अच्छा है।'],
 ['தமிழ்','泰米尔语','இன்று நல்ல நாள்.'],
 ['ಕನ್ನಡ','卡纳达语','ಇಂದು ಹವಾಮಾನ ಚೆನ್ನಾಗಿದೆ.'],
 ['മലയാളം','马拉雅拉姆语','ഇന്ന് നല്ല കാലാവസ്ഥയാണ്.'],
 ['日本語','日语','明日は電車で東京へ行きます。'],
 ['中文','中文','雨停以后，我们沿着河堤散步。'],
 ['한국어','韩语','오늘 아침에는 비가 왔어요.']
];
export async function load({view,zh,signal,restart,sourceChanged,seekTo}){
  const t=(a,b)=>zh?b:a;
  const params=new URL(location.href).searchParams;
  const file=ext=>'langid_micro.'+ext;
  const fetchOne=async ext=>new TextDecoder().decode(await original({repo:source.repo,sha:source.sha,
    path:file(ext),file:'hl-'+file(ext)+'.txt',digest:source[ext],signal}));
  const raw={js:await fetchOne('js')};
  const rules=model(raw.js);
  const panel=document.createElement('div');panel.className='langid';
  const label=i=>samples[i][+zh];
  panel.innerHTML=`<div class="li-controls">
    <select aria-label="${t('Example language','示例语言')}"></select>
    <button class="li-reset">${t('Use example','填入示例')}</button>
    <button class="li-finish">${t('Finish','算到最后')}</button></div>
    <textarea dir="auto" maxlength="1000" spellcheck="false" aria-label="${t('Your text','输入文本')}"></textarea>
    <div class="li-caption"><span></span><code></code></div><div class="li-text" dir="auto"></div>
    <output class="li-decision"></output><div class="li-scores"></div>`;
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  const choose=document.createElement('select');choose.className='li-source';choose.ariaLabel=t('Original implementation','原版程序');
  choose.add(new Option('JS','js'));choose.add(new Option('Python','py'));choose.options[1].disabled=true;
  head.insertBefore(choose,head.lastChild);
  const q=s=>panel.querySelector(s),examples=q('select'),editor=q('textarea');
  for(const [i,r] of rules.entries())examples.add(new Option(label(i)+' · '+r.code,i));
  examples.value=String(Math.max(0,rules.findIndex(r=>r.code===params.get('example'))));
  editor.value=samples[+examples.value][2];
  view.append(panel);
  let s,pin=-1;
  const chips=rules.map((r,i)=>{
    const b=document.createElement('button');
    b.title=label(i);b.ariaLabel=label(i);
    b.innerHTML='<small>'+r.code+'</small><b>·</b>';
    q('.li-scores').append(b);b.onclick=()=>{pin=pin===i?-1:i;draw()};
    return b;
  });
  const lines=[
    's = " " + text.lower() + " "',
    'rules = patterns.entries()',
    'best, high = "en", 0',
    'for code, pattern in rules:',
    '    rx = compile_lookahead(pattern)',
    '    n = count_overlaps(rx, s)',
    '    if n > high:',
    '        best, high = code, n',
    'return best'
  ];
  const guide={title:t('Which patterns fire?','哪些字符触发了规则？'),
    summary:t('The program compares 20 counts. Select a language below the text to see its pattern and the starting positions that scored. This trace follows the JavaScript implementation. Both source files include all patterns.','比较 20 个计数。点下方的语言代码可查看该规则和计分的起始位置。逐行版按 JavaScript 版执行，两份原程序均包含所有规则。'),
    notes:[
      t('Lowercase and pad the ends so a rule can match a word boundary. Processing stays on this device.','在本机转为小写并给首尾各加一个空格，让词首和词尾也能匹配。'),
      t('The file stores one regular expression per language in a fixed order. The selector lets you inspect either original file.','每种语言对应一个正则表达式，顺序固定。上方可切换原版代码。'),
      t('English comes first. An empty input or a string with no matches keeps this default.','英语排在第一。空字符串或没有命中的文本会保留英语。'),
      t('Each candidate sees the same text, including the padding.','各语言都读取同一份补有空格的文本。'),
      t('A zero-width lookahead tests a starting position without consuming the following letters.','零宽前瞻会测试当前字符位置，不会跳过后面几个字符。'),
      t('Two matches may overlap. An optional wildcard before an accented letter can give it two matching starts.','可以重叠命中。某些重音字符前的可选通配符能让相邻两个起点都命中。'),
      t('Counts represent matches, with no probability calibration.','分数就是匹配次数，没有经过概率校准。'),
      t('A strict increase replaces the leader. Ties keep the earlier language.','严格超过才更新。平分时保留顺序靠前的语言。'),
      t('Return a two-letter language code. Short or mixed-language inputs can easily fool the detector.','输出两个字母的语种代号。过短或混合语种的文本容易误判。')
    ]};
  function draw(){
    const i=pin>=0?pin:s.result?s.best:Math.max(0,s.current);
    q('.li-caption span').textContent=(pin<0?'':t('Inspecting ','查看 '))+label(i)+' · '+(s.hits[i]?.length??'…');
    q('.li-caption code').textContent=rules[i].pattern.replaceAll(' ','␣');
    const decision=q('.li-decision'),c=s.comparison;
    if(s.result)decision.textContent=t('Return ','返回 ')+s.result+' · '+s.max+t(' matches',' 次命中');
    else if(c){
      const action=c.better?(s.max===c.n?t('new high','更新最高分'):t('update next','下一步更新'))
        :c.n===c.high?t('tie, keep ','平分，保留 ')+c.leader:t('keep ','保留 ')+c.leader;
      decision.textContent=c.code+' '+c.n+' > '+c.high+'  '+(c.better?'✓':'✕')+' · '+action;
    }else if(s.current>=0)decision.textContent=rules[s.current].code+' · '+(s.counts[s.current]??'…')+'   /   '+t('high ','最高分 ')+s.max;
    else decision.textContent=s.best>=0?t('Start with en · 0','初始值 en · 0'):t('Compare 20 overlapping patterns','逐一检查 20 条可重叠命中的规则');
    const value=s.text??editor.value,hits=s.hits[i]||[];
    const out=q('.li-text'),mark=new Set(hits.map(h=>h[0]));
    const stamp=i+'|'+value+'|'+hits.length;
    if(out.stamp!==stamp){
      out.stamp=stamp;out.replaceChildren();
      let j=0,last=null;
      for(const text of value){
        const active=mark.has(j)||(text.length===2&&mark.has(j+1));
        if(!last||active!==(last.tagName==='MARK')){last=document.createElement(active?'mark':'span');out.append(last)}
        last.textContent+=text===' '&&active?'·':text;j+=text.length;
      }
    }
    chips.forEach((b,k)=>{
      b.lastChild.textContent=s.counts[k]??'·';
      b.classList.toggle('leader',k===s.best);
      b.classList.toggle('seen',i===k);b.setAttribute('aria-pressed',pin===k);
    });
  }
  // A complete pass visits four lines per rule plus strict improvements.
  const task={lines,guide,dt:3.825,lineDelay(){return .045},draw,
    reset(){pin=-1;s={counts:[],hits:[],tested:0,best:-1,current:-1}},
    *tick(){
      // Inspecting a chip changes only the current view. The next operation
      // follows its own pattern and keeps the actual leader visible.
      for(const event of nested('classify',classify(rules,editor.value,s))){pin=-1;yield event}
      return true;
    },
    time(){return s.tested+' / '+rules.length},
    readout(){return [[s.result?t('Prediction','预测'):t('Leader','当前领先'),s.best>=0?label(s.best):'—'],[t('Matches','命中'),s.max??'—']]}
  };
  function changeFile(){
    const ext=choose.value;task.raw=raw[ext];task.language=ext==='js'?'JavaScript':'Python';
    task.source='https://github.com/'+source.repo+'/blob/'+source.sha+'/'+file(ext);
    bench.querySelector('.program-size').textContent=task.raw.trimEnd().length===0?'':(ext==='js'?'497 B':'487 B');
    sourceChanged();
  }
  function run(){task.reset();restart({preservePause:true})}
  examples.onchange=q('.li-reset').onclick=()=>{editor.value=samples[+examples.value][2];run()};
  editor.oninput=run;choose.onchange=changeFile;
  q('.li-finish').onclick=()=>seekTo(()=>false,true);
  fetchOne('py').then(text=>{raw.py=text;choose.options[1].disabled=false}).catch(()=>{});
  task.reset();changeFile();
  return task;
}
