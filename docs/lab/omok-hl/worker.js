import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {hashes,file} from './source.js?v=plain1';
import {ending} from './game.js';

let run,config,moves=[],queue=[],reset,session,zh;
async function boot(){
  const [py,files,observer]=await Promise.all([
    loadPyodide({indexURL:new URL('../pybot/python/',import.meta.url).href}),
    Promise.all(Object.keys(hashes).map(file)),
    fetch(new URL('./observe.py',import.meta.url)).then(r=>r.text())
  ]);
  py.FS.mkdir('/omok');
  for(const [name,entry] of files)py.FS.writeFile('/omok/'+name,entry.text);
  run=py.runPython(observer+'\ninstall("/omok")');
  postMessage({type:'ready',info:Object.fromEntries(files)});
}

function turn(){
  const cycle=moves.length+1;
  const terminal=ending(moves);
  const human=moves.length%2===config.human;
  const trace=JSON.parse(run(JSON.stringify([moves,human||terminal?0:config.budget,reset])));
  reset=false;
  for(const e of trace){
    const commit=e.pos===901;
    if(commit){
      if(!Number.isInteger(e.point)||e.point<0||e.point>=225||moves.includes(e.point))throw Error('Invalid move');
      moves=[...moves,e.point];
    }
    const outcome=commit?ending(moves):terminal;
    const last=human||!!outcome||(commit&&config.human>=0);
    queue.push({...e,cycle,moves,outcome,last,cycleEnd:commit||human||!!outcome,
      delay:commit?510:e.pos===868?210:e.hits?.length||e.pos===937?330:100});
  }
}

onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      zh=d.payload.zh;
      await boot();return;
    }
    if(d.type==='start'){
      const c=d.payload;
      // Reuse the bot's tree only after a human reply in this match.
      reset=!(config&&c.match===config.match&&c.human>=0&&moves.length+1===c.moves.length&&moves.every((m,i)=>m===c.moves[i]));
      config=c;session=d.seq;moves=c.moves;queue=[];
    }
    if(session!==d.seq)return;
    if(!queue.length)turn();
    postMessage({type:'batch',seq:d.seq,batch:queue.splice(0,d.count)});
  }catch(e){
    const notice=d.type==='boot'?(zh?'无法加载并核对五子棋源文件，请检查 GitHub 连接后刷新。':'Could not load and verify Gomoku. Check GitHub access and reload. '):'';
    postMessage({type:'error',seq:d.seq,why:notice+e.message});
  }
};
