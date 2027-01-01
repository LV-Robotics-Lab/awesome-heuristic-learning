import {database,engine} from './loader.js?v=rounds1';
import {describe,presets,rank,snapshot} from './history.js?v=rounds1';

let game,db,side,opening,seed,branch=[];
const tell=(type,payload={},transfer=[])=>self.postMessage({type,...payload},transfer);

function decision(i) {
  const before=game.state(),result=game.search(),log=game.trace();
  const tail=snapshot(log,log.rows-1);
  if(tail.stage!==7||rank(tail.values)[0]!==result.choice||!tail.values.every((v,j)=>v===result.counts[j]))throw Error('trace');
  tell('decision',{i,before,result,log},[log.notes.buffer,log.values.buffer,result.counts.buffer,result.priors.buffer]);
  return result.choice;
}
function turn() {
  const state=game.state();
  tell('position',{state});
  if(!state.finished&&state.side!==side){
    const selected=decision(0);
    game.play(selected);
    branch.push(selected);
    tell('position',{state:game.state(),reply:true});
  }
}
async function setup({series,rounds,ply,random,color,files}){
  db=await database();seed=random;
  if(!presets.includes(ply)||![0,1,2].includes(color)||!Number.isInteger(random)||random<0||random>0xffffffff)throw Error('settings');
  opening=db.opening.slice(0,ply);side=color;branch=[];
  for(const [i,r] of rounds.entries()){
    const d=describe(db,series,r);
    tell('starting',{i});
    game=await engine(db,series,r,(step,count,total)=>tell('progress',{i,step,count,total}),files?.[i]);
    game.reset(opening,seed);
    if(side){
      turn();
      return;
    }
    decision(i);
    game=null;
  }
  tell('finished');
}
function undo(){
  if(!branch.length)return;
  const snapshot=game.state();
  // Undo a human move together with the response, then replay the same
  // searches to restore both tree reuse and the random state.
  const remove=snapshot.side===side?2:1;
  if(branch.length<remove)return;
  branch.splice(-remove);
  game.reset(opening,seed);
  for(const point of branch){
    if(game.state().side!==side&&game.search().choice!==point)throw Error('restore');
    game.play(point);
  }
  tell('position',{state:game.state()});
}

self.onmessage=async({data})=>{
  try{
    switch(data.type){
      case 'setup':await setup(data);break;
      case 'play':
        if(!side||game.state().side!==side||game.state().finished)throw Error('turn');
        game.play(data.point);branch.push(data.point);turn();break;
      case 'undo':undo();break;
      default:throw Error('operation');
    }
  }catch(e){tell('error',{message:String(e.message||e).slice(0,120)})}
};
