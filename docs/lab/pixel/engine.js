// gym-pusht 0.1.5 adapter. The released controller does not call this
// directly. Gym-style observations are formed in evaluate.py.
export async function createWorld(bytes) {
  const abort=()=>{throw Error('Unexpected Chipmunk I/O')};
  const imports={wasi_snapshot_preview1:{
    fd_write:abort,fd_seek:abort,fd_close:abort,poll_oneoff:abort
  }};
  const {instance}=await WebAssembly.instantiate(bytes,imports);
  const w=instance.exports;
  w._initialize();
  const state=()=>{
    const ptr=w.measure();
    return new Float64Array(w.memory.buffer,ptr,11);
  };
  return {
    close:w.clear_world,
    reset:w.reset_world,
    state,
    sensor(){
      const ptr=w.sensor();
      return new Uint8Array(w.memory.buffer,ptr,96*96*3);
    },
    coverage:w.coverage,
    // One absolute XY target at 10 Hz. Semi-implicit velocity command
    // followed by the actual Chipmunk contact solve at each 100 Hz tick.
    step(x,y){
      w.begin_action();
      for(let i=0;i<10;i++){
        const a=state();
        const ax=100*(x-a[0])-20*a[2], ay=100*(y-a[1])-20*a[3];
        w.update_velocity(ax,ay);
        w.advance_world();
        if(this.afterTick)this.afterTick(i,state());
      }
      return w.coverage();
    }
  };
}
