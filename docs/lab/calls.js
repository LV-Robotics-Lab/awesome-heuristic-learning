// Instrument only synchronous work performed during a generator resume.
// Stepping a nested generator records its actual suspended frames. Calls to
// wrapped helpers are logged at the invocation site, including duplicates.
// There is no line scanning, wall clock, implied branch or stack parsing.
let current=null;
export class CallLog {
  next(iterator,name='tick'){
    const previous=current;
    current=this;
    this.path=name;
    this.owner='';
    this.calls=null;
    try {return iterator.next()}
    finally {current=previous}
  }
  emit(line,value){
    return {line,value,owner:this.owner||this.path,calls:this.calls};
  }
}

// A foreign runtime can report a frame entry while a traced call is active.
// Paths come from the running interpreter, with no second invocation.
export function entered(name){
  if(!current)return;
  const path=current.path+' › '+name;
  const calls=current.calls??=[];
  const last=calls.at(-1);
  if(last?.path===path)last.n++;
  else calls.push({path,n:1});
  return path;
}

export function invoke(name,fn){
  if(!current)return fn();
  const parent=current.path;
  current.path=entered(name);
  try{return fn()}
  finally{current.path=parent}
}

// Delegate yield* without making a second policy call to explain a result.
// Most controllers return a value as well as yielding several live readings.
export function* nested(name,iterator){
  let done=false,sent;
  try{
    for(;;){
      const frame=current,previous=frame?.path;
      if(frame)frame.path=previous+' › '+name;
      let result;
      try{
        result=iterator.next(sent);
        if(frame&&!result.done&&!frame.owner)frame.owner=frame.path;
      }finally{if(frame)frame.path=previous}
      if(result.done){done=true;return result.value}
      sent=yield result.value;
    }
  }finally{if(!done)iterator.return?.()}
}
