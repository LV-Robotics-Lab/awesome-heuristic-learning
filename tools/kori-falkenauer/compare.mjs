import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pins,revision} from '../../docs/lab/kori-falkenauer/engine.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,base='http://127.0.0.1:4325/']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const p=await browser.newPage();
  await p.route('**/pack-test',r=>r.fulfill({body:'<!doctype html><title>Pack</title>',contentType:'text/html'}));
  await p.goto(new URL('pack-test',base).href);
  const ids=await p.evaluate(async()=>{
    const {boot,inspect,sum}=await import('./lab/kori-falkenauer/engine.js');
    const eng=await boot();
    window.measure=id=>{
      const {runs,results,thresholds,capacity,items}=eng.run(id);
      const stat={frames:0,closed:0,pools:0,triples:0,backtracks:0};
      const stops=new Set();
      for(const events of Object.values(runs)){
        let prior;
        for(const e of events){
          const {rows,line,focus,args:[a,b,c],stack}=e;
          const view=inspect(rows,items,capacity);
          if(focus>=rows.length)throw Error(id+' focus '+line);
          if(!view.loose.length)stat.closed++;
          if([62,68,72,77,78,79,80,81,85,87,154,162].includes(line)&&view.loose.length)throw Error(id+' missing items '+line);
          const gap=focus<0?-1:capacity-view.loads[focus];
          if(line===22&&(rows[b].at(-1)!==a||gap!==c))throw Error('bfd');
          if(line===33&&(rows[focus][0]!==a||gap!==b))throw Error('anchor');
          if(line===44&&(gap!==a+b+c||!view.loose.includes(a)||b&&!view.loose.includes(b)))throw Error('reserve');
          if(line===46&&(rows[focus].length!==b||gap!==c))throw Error('load');
          if(line===48&&(gap!==b||a!==view.loose.length))throw Error('seal');
          if(line===158){
            if(prior.line!==154||a-b!==rows.length||c!==view.loose.length||
              JSON.stringify(rows)!==JSON.stringify(prior.rows.slice(0,a-b)))throw Error('pool');
            stat.pools++;
          }
          if(line===162&&(c!==rows.length||stack.at(-1)!=='mix'))throw Error('merge');
          if(line===138){
            if(a+b+c!==capacity||gap!==0||rows[focus].join()!==[a,b,c].join())throw Error('exact triple');
            stat.triples++;
          }
          if(line===140){
            if(a+b+c!==capacity||![a,b,c].every(x=>view.loose.includes(x)))throw Error('pop');
            stat.backtracks++;
          }
          if(!stack.length||sum(view.loads)+sum(view.loose)!==sum(items))throw Error(id+' volume');
          prior=e;stat.frames++;stops.add(line);
        }
      }
      return {id,results,thresholds,stat,stops:[...stops]};
    };
    return eng.choices;
  });
  const rows=[];
  for(const id of ids){
    rows.push(await p.evaluate(k=>window.measure(k),id));
    if(rows.length%16===0)console.log('checked',id,rows.length);
  }
  await writeFile(resolve(dir,'browser.json'),JSON.stringify({revision,pins,browser:browser.version(),rows}));
}finally{
  await browser.close();
}
