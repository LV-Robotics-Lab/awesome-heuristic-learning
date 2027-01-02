import {view,tag} from '../program-view/view.js';
import {guide} from './guide.js';

const root='https://github.com/Blairly007/heuristic-sentiment-zh';
const ref=root+'/blob/ff18cba2ac385da68b6020f4844de269d6f954de/docs/';
const examples=[
  ['这次我不满意。','I’m not satisfied this time.','Negation','否定'],
  ['这次我很满意。','I’m very satisfied this time.','Emphasis','强调'],
  ['雖然房間小，但是服務很好。','The room is small, but the service is great.','Contrast','转折'],
  ['虽然外观不错，但是质量很差。','It looks nice, but the quality is terrible.','Misread contrast','误读转折'],
  ['真是太棒了，等了三个小时才上菜。','Just fantastic. We waited three hours for food.','Sarcasm','反讽'],
  ['服务太差了？！。。。真的。。。','Terrible service?! … Seriously …','Punctuation','标点'],
  ['还行','It’s okay.','Narrow margin','低分差'],
  ['明天见。','See you tomorrow.','No matches','无匹配']
];
const num=x=>String(+x.toFixed(5)).replace('-','−');
const signed=x=>x==null?'—':(x>0?'+':'')+num(x);
const tone=x=>x==null||!x?'none':x>0?'pos':'neg';

export function mount(context){
  const {tr:t}=context;
  const title=t('Chinese reviews','中文评论');
  view(context,{
    id:'sentiment-zh',style:new URL('./style.css',import.meta.url),worker:new URL('./worker.js',import.meta.url),
    link:ref+'classifier.js',chunk:1200,delay:160,showInitial:true,
    loading:t('Reading the classifier and its weights…','读取分类程序和权重表…'),
    note:t('Change 不 to 很 and watch the same phrase change sides. Select a term to revisit its contribution. Text stays in this browser.',
      '把“不”换成“很”，看看同一词组如何改变方向。点选命中项可以回看它的贡献。文字只在本机处理。'),
    traceNote:t('Each stop follows the executed JavaScript branch. The table is built only on the first call. The worker retains its call tree and score before returning each observation.',
      '每次停在 JavaScript 实际执行的分支上，首次调用才建立词表。工作线程保留每次观察时的调用关系与分数。'),
    top:`<strong>${title}</strong><select class="sen-example" aria-label="${t('Example review','示例评论')}" disabled></select>
      <button class="sen-dict" disabled>${t('Weights','权重表')} ↗</button>`,
    html:`<div class="sen-panel">
      <form class="sen-form"><input aria-label="${t('Chinese review','中文评论')}" maxlength="100" lang="zh" spellcheck="false" autocomplete="off" disabled>
        <button type="submit" disabled>${t('Analyze','分析')}</button></form>
      <div class="sen-opts"><div class="sen-gloss"></div><label><input type="checkbox" checked disabled>${t('Allow abstention','允许拒判')}</label></div>
      <div class="sen-reading" lang="zh"></div>
      <div class="sen-totals"><div><small>${t('Contribution','当前贡献')}</small><div class="sen-formula"></div></div>
        <div><small>${t('Score','总分')}</small><output class="sen-total"></output></div></div>
      <div class="sen-footer"><div class="sen-outcome" role="status"></div><span class="sen-summary"></span></div>
      <div class="sen-history"></div>
      <section class="sen-weights" hidden><header><strong>${t('9,997 weights','9,997 项权重')}</strong><button class="sen-raw">rules_data.js ↗</button><button class="sen-close" aria-label="${t('Close','关闭')}">×</button></header>
        <div class="sen-search"><input type="search" lang="zh" placeholder="${t('Find a phrase','查找字串')}" aria-label="${t('Search the full table','搜索完整权重表')}"><span></span></div>
        <div class="sen-grid"></div>
        <div class="sen-nav"><button aria-label="${t('Previous page','上一页')}">←</button><span></span><button aria-label="${t('Next page','下一页')}">→</button></div>
      </section></div>`,
    bind({$,all,pause,start,edit,seekTo,detail}){
      const pick=$('.sen-example'),field=$('.sen-form input'),send=$('.sen-form button'),allow=$('.sen-opts input');
      const reading=$('.sen-reading'),history=$('.sen-history'),dict=$('.sen-weights'),search=$('.sen-search input');
      const verdict=y=>y===1?t('Positive','正面'):y===0?t('Negative','负面'):t('Abstain','无法判断');
      const explanation=why=>why==='no_evidence'?t('No evidence','没有命中项'):why==='low_margin'?t('Within ±1','介于 ±1'):'';
      const conf=()=>({text:field.value,abstain:allow.checked});
      const recalc=()=>{send.disabled=!field.value.trim();if(!send.disabled)start(conf());else edit()};
      const lines=guide(t);
      let votes=[],phrases=[],norm='',terms=[],page=0,focus='';
      function resetText(i){
        field.value=examples[i][0];pick.value=''+i;$('.sen-gloss').textContent=t(examples[i][1],'输入仅使用中文原文');
      }
      function table(){
        const list=search.value?terms.filter(([term])=>term.includes(search.value)):terms;
        const size=24,pages=Math.max(1,Math.ceil(list.length/size));
        page=Math.max(0,Math.min(page,pages-1));
        const grid=$('.sen-grid');
        grid.replaceChildren();
        for(const [term,w] of list.slice(page*size,(page+1)*size)){
          const row=tag(grid,'div');tag(row,'span','',term).lang='zh';
          tag(row,'b','',signed(w)).dataset.tone=tone(w);
        }
        if(!list.length)tag(grid,'p','',t('No matching terms','没有匹配字串'));
        $('.sen-search span').textContent=list.length.toLocaleString('en-US')+' '+t('entries','项');
        $('.sen-nav span').textContent=(page+1)+' / '+pages;
        const [before,next]=all('.sen-nav button');before.disabled=!page;next.disabled=page>=pages-1;
      }
      function close(){dict.hidden=true;$('.sen-dict').focus({preventScroll:true})}
      function paintReading(e,c){
        reading.replaceChildren();
        if(!c)return;
        if(!e||e.pos===69||e.pos===107||e.pos===79){reading.textContent=c.text;return}
        if(e.pos===108||e.part<0&&e.pos!==109&&e.pos!==111||!phrases.length){reading.textContent=norm||c.text;return}
        const clauseActive=e.pos>=117&&e.pos<=188;
        if(!clauseActive&&(e.pos!==109&&e.pos!==111)){reading.textContent=norm;return}
        let active;
        phrases.forEach((p,j)=>{
          const clause=tag(reading,'span','sen-clause');
          if(j!==e.part||!clauseActive){clause.textContent=p;return}
          active=clause;active.classList.add('current');
          if(e.i==null||e.i<0){active.textContent=p;return}
          active.append(p.slice(0,e.i));
          const mark=tag(active,'mark','',e.g);
          mark.dataset.tone=tone(e.factor===0?0:e.effW??e.w);
          if(e.prefix!=null)mark.classList.add('flipped');
          active.append(p.slice(e.i+e.g.length));
          active=mark;
        });
        if(active)reading.scrollTop=active.offsetTop-reading.clientHeight/2+active.offsetHeight/2;
      }
      function formula(e){
        const f=$('.sen-formula');f.replaceChildren();
        if(!e){f.textContent='—';return}
        if(e.pos===111){f.textContent=t('Bias −1.50','偏置 −1.50');return}
        if(e.g){
          tag(f,'b','',e.g);
          if(e.w==null){tag(f,'span','',signed(e.effW));return}
          const terms=[num(e.w)];
          if(e.factor!=null&&e.factor!==1)terms.push(num(e.factor));
          if(e.mult!=null&&e.mult!==1)terms.push(num(e.mult));
          if(e.pos===183||e.tags?.includes('否定翻转'))terms.push('−0.85');
          const str=terms.join(' × ')+(terms.length>1&&e.effW!=null?' = '+signed(e.effW):'');
          tag(f,'span','',str).dataset.tone=tone(e.factor===0?0:e.effW??e.w);
          return
        }
        if(e.last&&e.reason){f.textContent=explanation(e.reason);return}
        if(e.last){f.textContent=t('Bias + ','偏置 + ')+e.n+t(' contributions',' 个贡献项');return}
        if(e.mult!=null){f.textContent=t('Clause ','分句 ')+(e.part+1)+' × '+num(e.mult);return}
        f.textContent=lines.find(([n])=>n===e.pos)?.[1]||'—';
      }
      return {
        files(info){return {'classifier.js':{text:info.source,link:ref+'classifier.js'},'rules_data.js':{text:info.raw,link:ref+'rules_data.js'}}},
        ready(info){
          for(const [i,x] of examples.entries())pick.add(new Option(t(x[2],x[3]),''+i));
          const other=new Option(t('My text','自填评论'),'-1');other.disabled=true;pick.add(other);
          resetText(0);
          terms=info.table.trimEnd().split('\n').map(r=>{const i=r.indexOf('\t');return [r.slice(0,i),Number(r.slice(i+1))]});
          if(terms.length!==9997)throw Error('Unexpected dictionary size');
          for(const el of [pick,field,send,allow,$('.sen-dict')])el.disabled=false;
          pick.onchange=()=>{resetText(+pick.value);recalc()};
          $('.sen-form').onsubmit=e=>{e.preventDefault();recalc()};
          field.oninput=()=>{pick.value='-1';$('.sen-gloss').textContent=t('Chinese text · 100 characters max','最多 100 个字符');send.disabled=!field.value.trim();edit()};
          allow.onchange=recalc;
          $('.sen-dict').onclick=()=>{pause();dict.hidden=false;page=0;search.value=focus;table();search.focus({preventScroll:true});search.select()};
          $('.sen-close').onclick=close;
          dict.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close()}};
          $('.sen-raw').onclick=()=>{close();detail('rules_data.js',2)};
          search.oninput=()=>{page=0;table()};
          all('.sen-nav button').forEach((b,i)=>b.onclick=()=>{page+=i?1:-1;table()});
          return conf();
        },
        program(){
          votes=[];phrases=[];norm='';focus='';
          return {size:t('9,997 rules','9,997 条'),file:'classifier.js',lines};
        },
        received(e){
          if(e.clauses)phrases=e.clauses;
          if(e.norm!=null)norm=e.norm;
          if(e.ordinal)votes.push(e);
        },
        value(e){
          if(e.last)return verdict(e.label)+' · '+(explanation(e.reason)||signed(e.score));
          if(e.pos===91)return e.sub+' × '+e.count;
          if(e.pos===100||e.pos===101)return explanation(e.reason)||t('Pass','通过');
          if(e.size)return e.size.toLocaleString('en-US');
          if(e.characters!=null)return e.characters+t(' characters',' 字符');
          if(e.norm!=null)return e.norm||'∅';
          if(e.clauses)return e.clauses.join(' / ')||'∅';
          if(e.label!=null)return verdict(e.label)+' · '+signed(e.score);
          if(e.ordinal)return e.g+' '+signed(e.effW)+' → '+signed(e.score);
          if(e.factor!=null&&e.effW==null)return e.g+' × '+num(e.factor);
          if(e.g)return e.g+' '+signed(e.effW??e.w);
          if(e.mult!=null)return '× '+num(e.mult);
          return signed(e.score);
        },
        paint(e,c){
          paintReading(e,c);formula(e);
          focus=e?.w!=null?e.g:'';
          const total=$('.sen-total');total.textContent=signed(e?.score);total.dataset.tone=tone(e?.score);
          const out=$('.sen-outcome');out.textContent=e?.last?verdict(e.label):t('Weight history','计分过程');
          out.dataset.tone=tone(e?.last?[ -1,1 ][e.label]:0);
          $('.sen-summary').textContent=(e?.n??0)+t(' matches',' 项命中');
          history.replaceChildren();
          if(e?.score!=null){
            const bias=tag(history,'button','sen-chip');
            tag(bias,'span','',t('Bias','偏置'));tag(bias,'b','','−1.50').dataset.tone='neg';
            bias.onclick=()=>seekTo(a=>a.pos===111);bias.classList.toggle('current',e.pos===111);
            for(const hit of votes.slice(0,e.n)){
              const btn=tag(history,'button','sen-chip');
              btn.classList.toggle('current',hit===e);
              tag(btn,'span','',hit.g);
              tag(btn,'b','',signed(hit.effW)).dataset.tone=tone(hit.effW);
              btn.onclick=()=>seekTo(a=>a.ordinal===hit.ordinal);
            }
            history.scrollLeft=history.scrollWidth;
          }
        }
      };
    }
  });
}
