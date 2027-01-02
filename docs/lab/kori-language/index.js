import {view,tag} from '../program-view/view.js';
import {source} from '../langid/model.js';
const id='kori-language';
const author='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/langid/stop.py';
const adapter='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/kori-language/';
const samples={
  camera:['We left a red camera near the robot, between the boxes on the right.','en'],
  door:['Le petit robot attend devant la porte avant de tourner vers la fenêtre.','fr'],
  station:['駅前の小さなロボットが、道を渡って右に曲がります。','ja'],
  street:['2027.01.01 今天在路口等红灯的小机器人穿过了马路。','zh'],
  boxes:['Una mano azul mueve las cajas hasta el borde de la mesa.','es'],
  bicycle:['Das rote Fahrrad steht zwischen den beiden Bäumen neben der Brücke.','de']
};
const lang={en:['English','英语'],fr:['French','法语'],es:['Spanish','西班牙语'],pt:['Portuguese','葡萄牙语'],
  it:['Italian','意大利语'],sv:['Swedish','瑞典语'],nl:['Dutch','荷兰语'],tr:['Turkish','土耳其语'],
  de:['German','德语'],da:['Danish','丹麦语'],el:['Greek','希腊语'],ru:['Russian','俄语'],ar:['Arabic','阿拉伯语'],
  hi:['Hindi','印地语'],ta:['Tamil','泰米尔语'],kn:['Kannada','卡纳达语'],ml:['Malayalam','马拉雅拉姆语'],
  ja:['Japanese','日语'],zh:['Chinese','中文'],ko:['Korean','韩语']};

function guide(t){
  return [
    [5,t('Try ten more characters','再读十个字符'),t('The reader sets a budget of 10, 20, …, 80 characters. Only the first part of the message goes to the detector.','每轮把读取上限从 10 加到 20，最多 80 个字符。检测器只能看到消息的前一部分。')],
    [6,t('Take a prefix','截取前缀'),t('Python counts Unicode code points, including punctuation and spaces. Dim text stays out of this round.','Python 按 Unicode 码点计数，含标点和空格。灰色部分不参与本轮判断。')],
    [114,t('Lowercase and pad','转小写并补空格'),t('A space on either side lets a word boundary match at the beginning or end. A new prefix can lose a previous match.','两端补空格，让首尾也能触发单词边界。因此再多读一个字符，有些旧匹配可能消失。'),'scores.py'],
    [118,t('Count pattern matches','统计模式匹配'),t('Each language has one regular expression. A lookahead tests every position in the padded string. Overlapping matches count separately. Pick any language tile to inspect its rule.','每种语言对应一个正则表达式。程序在补空格后的每个位置尝试匹配，重叠也计数。点击语种格子可以查看对应规则。'),'scores.py'],
    [7,t('Rank all 20 languages','按匹配数排序'),t('Sort by the number of matches. Equal scores keep the order of the original detector. Highlighted characters belong to the selected rule.','将 20 种语言的命中数降序排列，同分沿用原始顺序。高亮文字是所选规则命中的位置。')],
    [8,t('Stop or read on','判断是否继续'),t('Stop if the leader is ahead by at least two matches, the message ends, or the reader reaches 80 characters. The gap is a count, not a probability.','第一名领先至少两次、遇到文末或已读 80 字符，任一满足就停止。差值按次数计算。')],
    [9,t('Return the label and cost','返回语种与读取量'),t('Only the prefix decides the answer. For comparison the demo separately evaluates the first 29 characters and the full message. Neither affects when the reader stops.','语种由已读前缀决定。演示另外计算固定读取前 29 个字符和全文的结果，供比较。这两个结果不影响停止判断。')]
  ];
}
const line=n=>n>=100?n-100:n;
export function mount(c){
  const {tr:t}=c,name=k=>k&&lang[k]?t(...lang[k]):'—';
  const top='<span class="kl-menu"></span><select class="kl-sample" disabled aria-label="'+t('Example message','示例消息')+'"></select>'+
    '<button class="kl-change" disabled>'+t('My text','输入文本')+'</button>';
  const html='<div class="kl-screen"><div class="kl-intro"><span class="kl-state"></span><output class="kl-count"></output></div>'+
    '<div class="kl-passage" dir="auto"></div><div class="kl-progress" aria-hidden="true"><i></i></div>'+
    '<div class="kl-grid"></div><div class="kl-rule"><b></b><code></code><output></output></div>'+
    '<div class="kl-foot">'+[0,1,2].map(()=>'<div><small></small><b></b></div>').join('')+'</div></div>'+
    '<form class="kl-compose" hidden><label for="kl-text">'+t('Type a message in one of the 20 languages','输入以上 20 种语言中任意一种的文本')+'</label>'+
    '<textarea id="kl-text" required maxlength="2048" dir="auto"></textarea><small>'+t('Your text stays in this tab.','输入内容只保留在本标签页。')+
    '</small><div><button type="button">'+t('Cancel','取消')+'</button><button type="submit">'+t('Read text','开始识别')+'</button></div></form>';
  view(c,{id,top,html,cycles:true,followFiles:true,chunk:230,showInitial:true,link:author,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Opening the Python detector…','正在加载 Python 检测器…'),
    note:t('The reader checks every 10 characters. It stops with a two-hit lead, at 80 characters or at the end. Select a language to see its pattern.',
      '每读 10 个字符就检查一次，领先两次匹配、读满 80 字符或到达文末时停止。点击语言格子可以查看匹配规则。'),
    traceNote:t('Each cycle scores one prefix. The scoring adapter exposes the matches inside micro-langid. Original includes the detector, the adapter and the stopping rule.',
      '一轮对应一个前缀。适配器显示 micro-langid 内部的逐语种匹配数。原始代码中包含检测器、适配器与停止规则。'),
    bind(a){
      const {$,all}=a,passage=$('.kl-passage'),grid=$('.kl-grid'),status=$('.kl-state'),count=$('.kl-count'),picker=$('.kl-sample');
      const compose=$('.kl-compose'),textarea=$('#kl-text'),change=$('.kl-change');
      $('.kl-menu').replaceWith(c.languagePicker(id));
      const fields=all('.kl-foot div'),tiles=new Map();
      let files,rules,snapshot,pin='',shown,config;
      const hide=()=>{compose.hidden=true;picker.disabled=change.disabled=false;change.focus()};
      change.onclick=()=>{a.pause();compose.hidden=false;picker.disabled=change.disabled=true;textarea.value=config.text;textarea.focus();textarea.select()};
      compose.querySelector('button').onclick=hide;
      compose.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();hide()}};
      textarea.oninput=()=>textarea.setCustomValidity('');
      compose.onsubmit=e=>{
        e.preventDefault();
        if(!textarea.value.trim()){textarea.setCustomValidity(t('Please enter text.','请输入文字。'));textarea.reportValidity();return}
        const option=picker.querySelector('[value="custom"]');
        if(!option)picker.add(new Option(t('My text','我的文本'),'custom'));
        custom=textarea.value;picker.value='custom';hide();choose();
      };
      let custom='';
      function choose(){
        const u=new URL(location.href),key=picker.value;
        if(key==='camera'||key==='custom')u.searchParams.delete('langSample');else u.searchParams.set('langSample',key);
        history.replaceState(null,'',u);a.start(params());
      }
      function params(){
        const pair=samples[picker.value];
        return {text:pair?.[0]??custom,expected:pair?.[1]||''};
      }
      function field(i,label,value,good){
        const box=fields[i];box.firstChild.textContent=label;box.lastChild.textContent=value;
        box.className=good==null?'':good?'kl-yes':'kl-no';
      }
      function draw(e){
        const st=e?.state||{},chars=Array.from(config.text),n=Array.from(st.prefix||'').length;
        count.textContent=n+' / '+chars.length+t(' chars',' 字符');
        $('.kl-progress i').style.width=(n*100/chars.length)+'%';
        const best=st.top?.[0],next=st.top?.[1];
        const k=pin||best?.[0]||st.code||'en',score=st.scores?.[k];
        const hl=new Set();
        for(const [start,end] of st.spans?.[k]||[])for(let j=start;j<end;j++)hl.add(j);
        const pieces=document.createDocumentFragment();
        let group,last;
        for(let j=0;j<Math.min(chars.length,106);j++){
          const cls=j>=n?'kl-later':hl.has(j)?'kl-hit':'kl-seen';
          if(cls!==last){group=tag(pieces,'span',cls);last=cls}
          group.append(chars[j]);
        }
        if(chars.length>106)tag(pieces,'span','kl-later','…');
        passage.replaceChildren(pieces);
        for(const [key,cell] of tiles){
          cell.classList.toggle('kl-scored',st.scores?.[key]!=null);
          cell.classList.toggle('kl-lead',best?.[0]===key);
          cell.classList.toggle('kl-next',next?.[0]===key);
          cell.classList.toggle('kl-live',e?.pos===118&&st.code===key);
          cell.setAttribute('aria-pressed',String(pin===key));
          cell.lastChild.textContent=String(st.scores?.[key]??'·');
        }
        $('.kl-rule b').textContent=name(k);
        $('.kl-rule code').textContent=rules[k];$('.kl-rule code').title=rules[k];
        $('.kl-rule output').textContent=score==null?'—':score+t(score===1?' hit':' hits',' 次');
        const gap=best?best[1]-next[1]:null;
        status.textContent=e?.last?(gap>=2?t('Two-hit lead','匹配领先至少两次'):n===chars.length?t('End of message','已到文末'):t('80-character limit','已满 80 字符')):
          !n?t('Message','待识别文本'):e?.pos===8?(e.decision?t('Stop reading','停止读取'):t('Read ten more','继续读十个字符')):
          best?t('Check the lead','比较前两名'):t('Matching patterns','正在匹配规则');
        if(e?.last){
          field(0,t('Stopped at ','读到 ')+n,name(e.winner),config.expected?config.expected===e.winner:null);
          field(1,t('First 29','前 29 字符'),name(e.fixed));
          field(2,t('Full text','全文'),name(e.full));
          if(config.expected&&config.expected!==e.winner)status.textContent=t('Expected ','实际语种为')+name(config.expected);
        }else{
          field(0,t('Leader','第一名'),best?name(best[0])+' · '+best[1]:'—');
          field(1,t('Runner-up','第二名'),next?name(next[0])+' · '+next[1]:'—');
          field(2,t('Lead / target','领先量 / 阈值'),gap==null?'—':gap+' / 2',gap==null||gap<2?null:true);
        }
      }
      return {
        files(info){
          rules=Object.fromEntries(info.rules);
          for(const code of Object.keys(rules)){
            const cell=tag(grid,'button');cell.type='button';cell.title=name(code)+' · '+rules[code];cell.ariaLabel=name(code);
            tag(cell,'span','',code.toUpperCase());tag(cell,'b','', '·');tiles.set(code,cell);
            cell.onclick=()=>{pin=pin===code?'':code;draw(shown)};
          }
          files={'stop.py':{text:info.policy,link:author},
            'langid_micro.py':{text:info.detector,link:'https://github.com/'+source.repo+'/blob/'+source.sha+'/langid_micro.py'},
            'scores.py':{text:info.adapter,link:adapter+'scores.py',title:t('Adapter · scores.py','适配器 · scores.py')},
            'bridge.py':{text:info.bridge,link:adapter+'bridge.py',title:t('Instrumentation · bridge.py','跟踪 · bridge.py')}};
          return files;
        },
        ready(){
          const sample=new URLSearchParams(location.search).get('langSample');
          ['Camera|相机','Door|门','Station|车站','Street|街道','Boxes|箱子','Bicycle|自行车'].forEach((label,i)=>{
            picker.add(new Option(t(...label.split('|')),Object.keys(samples)[i]));
          });
          picker.value=Object.hasOwn(samples,sample)?sample:'camera';
          picker.disabled=change.disabled=false;picker.onchange=choose;
          return params();
        },
        program(cfg){
          config=cfg;pin='';snapshot={};shown=null;
          return {file:'stop.py',size:t('20 languages','20 种语言'),lines:guide(t)};
        },
        sourceLine:line,
        statement(pos,path){return files[path].text.split('\n')[line(pos)-1].trim()},
        value(e){
          switch(e.pos){
            case 5:return 'cap = '+e.cap;
            case 6:return 'n = '+Array.from(e.prefix).length;
            case 114:return JSON.stringify(e.lower);
            case 118:return e.code+' · '+e.hits;
            case 7:return e.top.slice(0,2).map(([k,v])=>k+' '+v).join(' · ');
            case 8:return 'Δ = '+e.gap+' · '+(e.decision?t('stop','停止'):t('continue','继续'));
            case 9:return name(e.winner)+' · '+e.n;
          }
        },
        received(e){
          if(e.pos===6)snapshot={scores:{},prefix:e.prefix};
          if(e.pos===118)snapshot={...snapshot,code:e.code,scores:{...snapshot.scores,[e.code]:e.hits}};
          if(e.pos===7)snapshot={...snapshot,top:e.top,spans:e.spans};
          e.state=snapshot;
        },
        paint(e){shown=e;draw(e)}
      };
    }
  });
}
