// A single C instance per physical simulation. The imported stop unwinds
// a suspended call. Rewinding continues there with the live Wasm locals.
export class Controller {
  constructor(compiled) {
    const stop=()=>{
      const e=this.exports;
      if(e.asyncify_get_state()===2) e.asyncify_stop_rewind();
      else e.asyncify_start_unwind(this.area);
    };
    const e=this.exports=new WebAssembly.Instance(compiled,{env:{stop}}).exports;
    e._initialize();
    const mem=e.memory.buffer;
    const slots=[14,23,14,38,38,38,38,14,6].map((n,i)=>new Float64Array(mem,e.addr(i),n));
    [this.home,this.obs,this.out,this.gait,this.walk,this.sprint,this.turn,this.trim,this.state]=slots;
    this.atan2=e.azimuth;
    this.waiting=false;
    if(e.options) {
      this.count=new Int32Array(mem,e.cursor(),1);
      this.tape=new Float64Array(mem,e.details(),7*512);
      this.flags=new Int32Array(mem,e.options(),3);
      this.area=e.resume_area();
    }
  }

  configure(enabled,mode=0,line=0) {
    if(this.flags) this.flags.set([+enabled,mode,line]);
  }

  frames() {
    return this.count ? this.tape.slice(0,this.count[0]*7) : new Float64Array();
  }

  cancel() {
    if(this.waiting) {
      this.configure(false);
      this.resume();
    }
  }

  begin(mode) {
    if(this.waiting)throw Error('Reset attempted during a suspended call');
    this.call='boot';
    this.a=mode;
    this.b=0;
    return this.resume();
  }

  tick(dt,custom) {
    if(this.waiting)throw Error('C99 call unfinished');
    this.call='step';
    this.a=dt;
    this.b=+custom;
    return this.resume();
  }

  resume() {
    const e=this.exports;
    if(this.waiting)e.asyncify_start_rewind(this.area);
    const value=e[this.call](this.a,this.b);
    this.waiting=false;
    if(e.asyncify_get_state?.()===1) {
      e.asyncify_stop_unwind();
      this.waiting=true;
      return 1;
    }
    if(value!==0)throw Error('Microduck Zero rejected the inputs');
    return 0;
  }
}
