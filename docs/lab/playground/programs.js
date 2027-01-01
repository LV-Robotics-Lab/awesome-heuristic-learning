// Adapted from HL Playground · Copyright (c) 2026-2027 杨林 · MIT (LICENSE-HL-Playground.txt).
// Generated with tools/hl-playground/pack.mjs from 9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574.
export function createP1(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const omega=T.math(2,"max",-0.85,T.math(2,"min",0.85,-1.1*line_error));yield T.item(2,"write",{omega},"step",2);
    const result=[3-omega*0.4,3+omega*0.4];yield T.item(3,"return",{result},"step",3);return result;
  }
  return step;
}

export function createV0(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const omega=T.math(2,"max",-0.85,T.math(2,"min",0.85,-1.1*line_error));yield T.item(2,"write",{omega},"step",2);
    const result=[6-omega*0.4,6+omega*0.4];yield T.item(3,"return",{result},"step",3);return result;
  }
  return step;
}

export function createPID(T){
  const cruise = 3.6, kp = 2.10, ki = 0.16, kd = 0.46;
  const limit = 0.849999;
  let previous, derivative = 0, integralTerm = 0;
  function* step({line_error,left,right},dt){
    yield T.item(4,"entry",{...arguments[0],dt},"step",4);
    const e = -line_error;yield T.item(5,"write",{e},"step",5);
    const slope = previous === undefined ? 0 : (e - previous)/dt;yield T.item(6,"write",{slope},"step",6);
    previous = e;yield T.item(7,"write",{previous},"step",7);
    derivative += dt/(0.05 + dt)*(slope - derivative);yield T.item(8,"write",{derivative},"step",8);
    const pd = kp*e + kd*derivative;yield T.item(9,"write",{pd},"step",9);
    const candidate = T.math(10,"max",-0.12, T.math(10,"min",0.12, integralTerm + ki*e*dt));yield T.item(10,"write",{candidate},"step",10);
    if (yield* T.test(11,(pd + candidate)*T.math(11,"sign",e) <= limit)){
      integralTerm = candidate;yield T.item(11,"write",{integralTerm},"step",11);
    }
    const omega = T.math(12,"max",-limit, T.math(12,"min",limit, pd + integralTerm));yield T.item(12,"write",{omega},"step",12);
    const result=[cruise - 0.4*omega, cruise + 0.4*omega];yield T.item(13,"return",{result},"step",13);return result;
  }
  return step;
}

export function createSearch(T){
  const [kp,kd,hi,lo,k]=[0.975,0.8042,6.3958,4.0125,8.5];
  function* step({line_error:e},dt){
    yield T.item(2,"entry",{...arguments[0],dt},"step",2);
    const rate=(e-(step.last??e))/dt;yield T.item(3,"write",{rate},"step",3);
    step.last=e;yield T.item(4,"write",{"step.last":step.last},"step",4);
    const delta=.4*T.math(5,"max",-.85,T.math(5,"min",.85,-kp*e-kd*rate));yield T.item(5,"write",{delta},"step",5);
    const v=T.math(6,"max",lo,hi-k*T.math(6,"abs",e));yield T.item(6,"write",{v},"step",6);
    const result=[v-delta,v+delta];yield T.item(7,"return",{result},"step",7);return result;
   }
  return step;
}

export function createOnce(T){
  const limit=function*(caller,x,lo,hi){
    yield T.item(1,"entry",{caller,x,lo,hi},"limit",1);
    const result=T.math(1,"max",lo, T.math(1,"min",hi, x));yield T.item(1,"return",{caller,result},"limit",1);
    return result;
  };
  const trail = [];
  let prevV = 0, prevW = 0, curvature = 0, bend = 0;
  let lastTurn = 0;
  function* step({line_error, left, right}, dt) {
    yield T.item(6,"entry",{...arguments[0],dt},"step",6);
    const v = (left + right) * 0.5;yield T.item(7,"write",{v},"step",7);
    const w = (right - left) / 0.8;yield T.item(8,"write",{w},"step",8);
    const ds = (v + prevV) * dt * 0.5;yield T.item(9,"write",{ds},"step",9);
    const da = (w + prevW) * dt * 0.5;yield T.item(10,"write",{da},"step",10);
    prevV = v;yield T.item(11,"write",{prevV},"step",11);
    prevW = w;yield T.item(12,"write",{prevW},"step",12);
    const c = T.math(15,"cos",da), s = T.math(15,"sin",da);yield T.item(15,"write",{c,s},"step",15);
    const dx = ds * T.math(16,"cos",da * 0.5);yield T.item(16,"write",{dx},"step",16);
    const dy = ds * T.math(17,"sin",da * 0.5);yield T.item(17,"write",{dy},"step",17);
    yield T.item(18,"loop",{length:trail.length},"step",18);
    for (const p of trail) {
      yield T.item(18,"iteration",{p:{...p}},"step",18);
      const x = p.x - dx, y = p.y - dy;yield T.item(19,"write",{x,y},"step",19);
      p.x = c*x + s*y;yield T.item(20,"write",{"p.x":p.x},"step",20);
      p.y = c*y - s*x;yield T.item(21,"write",{"p.y":p.y},"step",21);
    }
    const e = line_error;yield T.item(23,"write",{e},"step",23);
    const a = {x:1.2, y:-e};yield T.item(24,"write",{a},"step",24);
    let near, b, d;yield T.item(25,"write",{near,b,d},"step",25);
    yield T.item(26,"loop",{length:trail.length},"step",26);
    for (const p of trail) {
      yield T.item(26,"iteration",{p:{...p}},"step",26);
      const dist = T.math(27,"hypot",a.x-p.x, a.y-p.y);yield T.item(27,"write",{dist},"step",27);
      if (yield* T.test(28,!near && dist >= 0.14)){
        near = p;yield T.item(28,"write",{near:{...p}},"step",28);
      }
      if (yield* T.test(29,!b && dist >= 0.30)){
        b = p;yield T.item(29,"write",{b:{...p}},"step",29);
      }
      else if (yield* T.test(30,b && T.math(30,"hypot",b.x-p.x, b.y-p.y) >= 0.30)){
        d = p;yield T.item(31,"write",{d:{...p}},"step",31);
        yield T.item(32,"break",{},"step",32);break;
      }
    }
    trail.unshift(a);yield T.item(35,"write",{length:trail.length},"step",35);
    if (yield* T.test(36,trail.length > 80)){
      trail.pop();yield T.item(36,"write",{length:trail.length},"step",36);
    }
    let k = curvature;yield T.item(38,"write",{k},"step",38);
    if (yield* T.test(39,d)){
      const ux = b.x-d.x, uy = b.y-d.y;yield T.item(40,"write",{ux,uy},"step",40);
      const vx = a.x-b.x, vy = a.y-b.y;yield T.item(41,"write",{vx,vy},"step",41);
      const denom = T.math(42,"hypot",ux,uy)*T.math(42,"hypot",vx,vy)*T.math(42,"hypot",ux+vx,uy+vy);yield T.item(42,"write",{denom},"step",42);
      if (yield* T.test(43,denom > 0.015)){
        k = yield* limit(43,2*(ux*vy-uy*vx)/denom, -0.68, 0.68);yield T.item(43,"write",{k},"step",43);
      }
    }
    curvature += (k-curvature)*dt/(0.045+dt);yield T.item(45,"write",{curvature},"step",45);
    const demand = T.math(46,"max",T.math(46,"abs",curvature), 0.86*T.math(46,"abs",k));yield T.item(46,"write",{demand},"step",46);
    bend = T.math(47,"max",demand, bend*T.math(47,"exp",-dt/0.22));yield T.item(47,"write",{bend},"step",47);
    let alpha = 0;yield T.item(48,"write",{alpha},"step",48);
    if (yield* T.test(49,near)){
      const x = a.x-near.x, y = a.y-near.y;yield T.item(50,"write",{x,y},"step",50);
      alpha = yield* limit(51,T.math(51,"atan2",y,x) + 0.5*T.math(51,"hypot",x,y)*curvature, -1.15, 1.15);yield T.item(51,"write",{alpha},"step",51);
    }
    const u = yield* limit(55,v, 1.75, 7.0);yield T.item(55,"write",{u},"step",55);
    const gain = yield* limit(56,1.18-0.078*u, 0.66, 1.04);yield T.item(56,"write",{gain},"step",56);
    const damping = 0.72*gain + 0.82;yield T.item(57,"write",{damping},"step",57);
    const steer = u*(-gain*e + (damping-1.2*gain)*alpha + (1+0.72*gain-1.2*damping)*curvature);yield T.item(58,"write",{steer},"step",59);
    const turn = yield* limit(60,steer, -0.849999, 0.849999);yield T.item(60,"write",{turn},"step",60);
    lastTurn += (turn-lastTurn)*dt/(dt+0.014);yield T.item(61,"write",{lastTurn},"step",61);
    const miss = T.math(64,"abs",e+0.72*curvature);yield T.item(64,"write",{miss},"step",64);
    const heading = T.math(65,"abs",alpha-1.2*curvature);yield T.item(65,"write",{heading},"step",65);
    const safe = 0.766 / T.math(66,"max",0.01, bend);yield T.item(66,"write",{safe},"step",66);
    const recover = 6.35 / (1+2.8*miss+1.65*heading);yield T.item(67,"write",{recover},"step",67);
    const goal = yield* limit(68,T.math(68,"min",safe, recover), 1.32, 6.35);yield T.item(68,"write",{goal},"step",68);
    const half = lastTurn*0.4;yield T.item(69,"write",{half},"step",69);
    const reserve = T.math(71,"abs",half-0.4*w);yield T.item(71,"write",{reserve},"step",71);
    const mean = yield* limit(72,goal, v-0.585+reserve, v+0.36-reserve);yield T.item(72,"write",{mean},"step",72);
    const target = yield* limit(73,mean, 0, 8);yield T.item(73,"write",{target},"step",73);
    const result=[target-half, target+half];yield T.item(74,"return",{result},"step",74);return result;
  }
  return step;
}

export function createScore(T){
  let prev, heading = 0, curvature = 0;
  function* step({line_error: e, left, right}, dt) {
    yield T.item(2,"entry",{...arguments[0],dt},"step",2);
    const v = (left + right) * 0.5;yield T.item(3,"write",{v},"step",3);
    const w = (right - left) / 0.8;yield T.item(4,"write",{w},"step",4);
    if (yield* T.test(5,prev !== undefined && v > 0.65)){
      const h = ((e - prev) / dt - 1.2 * w) / v;yield T.item(6,"write",{h},"step",6);
      const old = heading;yield T.item(7,"write",{old},"step",7);
      heading += dt / (0.055 + dt) * (h - heading);yield T.item(8,"write",{heading},"step",8);
      const k = (w - (heading - old) / dt) / v;yield T.item(9,"write",{k},"step",9);
      curvature += dt / (0.10 + dt) * (k - curvature);yield T.item(10,"write",{curvature},"step",10);
    }
    prev = e;yield T.item(12,"write",{prev},"step",12);
    const bend = T.math(13,"abs",curvature);yield T.item(13,"write",{bend},"step",13);
    const speed = T.math(14,"max",1.8, T.math(14,"min",8.0, (0.79 + 0.29 / (1 + 7 * T.math(14,"abs",e))) / (bend + 0.002), 8.0 - 2.2 * T.math(14,"abs",e) - 2.5 * T.math(14,"abs",heading) - 1.6 * e * e));yield T.item(14,"write",{speed},"step",16);
    const turn = -1.5 * e - 1.65 * heading + 1.04 * v * curvature;yield T.item(17,"write",{turn},"step",17);
    const d = T.math(18,"max",-0.33999, T.math(18,"min",0.33999, turn * 0.4));yield T.item(18,"write",{d},"step",18);
    const reserve = T.math(19,"abs",d - 0.4 * w);yield T.item(19,"write",{reserve},"step",19);
    const cruise = T.math(20,"max",v - 0.6 + reserve * 0.65, T.math(20,"min",speed, v + 0.36 - reserve * 0.65));yield T.item(20,"write",{cruise},"step",20);
    const result=[cruise - d, cruise + d];yield T.item(21,"return",{result},"step",21);return result;
  }
  return step;
}

export function createV1(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const omega=T.math(2,"max",-0.85,T.math(2,"min",0.85,-1.1*line_error));yield T.item(2,"write",{omega},"step",2);
    const e=T.math(3,"abs",line_error);yield T.item(3,"write",{e},"step",3);
    step.peak=T.math(4,"max",e,(step.peak||0)*T.math(4,"exp",-dt/0.85));yield T.item(4,"write",{"step.peak":step.peak},"step",4);
    const v=4.4-1.65*T.math(5,"min",1,step.peak/0.44);yield T.item(5,"write",{v},"step",5);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(6,"return",{result},"step",6);return result;
  }
  return step;
}

export function createV2(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const omega=T.math(2,"max",-0.85,T.math(2,"min",0.85,-1.1*line_error));yield T.item(2,"write",{omega},"step",2);
    const e=T.math(3,"abs",line_error);yield T.item(3,"write",{e},"step",3);
    step.peak=T.math(4,"max",e,(step.peak||0)*T.math(4,"exp",-dt/0.85));yield T.item(4,"write",{"step.peak":step.peak},"step",4);
    const v=5.8-3.05*T.math(5,"min",1,step.peak/0.44);yield T.item(5,"write",{v},"step",5);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(6,"return",{result},"step",6);return result;
  }
  return step;
}

export function createV3(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-1.1*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const v=5.8-3.05*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{v},"step",7);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(8,"return",{result},"step",8);return result;
  }
  return step;
}

export function createV4(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-1.1*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const v=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{v},"step",7);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(8,"return",{result},"step",8);return result;
  }
  return step;
}

export function createV5(T){
  function* step({line_error},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-1.1*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const v=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{v},"step",7);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(8,"return",{result},"step",8);return result;
  }
  return step;
}

export function createV6(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-1.1*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV7(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-1.75*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV8(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-2.65*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV9(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-2.65*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.35));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=7.3-4.55*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV10(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-2.65*line_error-0.48*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=8-5.25*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV11(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-2.65*line_error-0.90*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=8-5.25*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}

export function createV12(T){
  function* step({line_error,left,right},dt){
    yield T.item(1,"entry",{...arguments[0],dt},"step",1);
    const rate=(line_error-(step.prev??line_error))/dt;yield T.item(2,"write",{rate},"step",2);
    step.prev=line_error;yield T.item(3,"write",{"step.prev":step.prev},"step",3);
    const omega=T.math(4,"max",-0.85,T.math(4,"min",0.85,-3.8*line_error-0.90*rate));yield T.item(4,"write",{omega},"step",4);
    const e=T.math(5,"abs",line_error)+0.32*T.math(5,"max",0,T.math(5,"sign",line_error)*rate);yield T.item(5,"write",{e},"step",5);
    step.peak=T.math(6,"max",e,(step.peak||0)*T.math(6,"exp",-dt/0.85));yield T.item(6,"write",{"step.peak":step.peak},"step",6);
    const target=8-5.25*T.math(7,"min",1,step.peak/0.44);yield T.item(7,"write",{target},"step",7);
    const d=omega*0.4;yield T.item(8,"write",{d},"step",8);
    const v=T.math(9,"max",target,left+d-0.60,right-d-0.60);yield T.item(9,"write",{v},"step",9);
    const result=[v-omega*0.4,v+omega*0.4];yield T.item(10,"return",{result},"step",10);return result;
  }
  return step;
}
export const factories={P1:createP1,V0:createV0,PID:createPID,Search:createSearch,Once:createOnce,Score:createScore,HL:createV12,V1:createV1,V2:createV2,V3:createV3,V4:createV4,V5:createV5,V6:createV6,V7:createV7,V8:createV8,V9:createV9,V10:createV10,V11:createV11,V12:createV12};
