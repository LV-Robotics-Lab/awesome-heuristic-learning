// Adapted from HL Playground · Copyright (c) 2026-2027 杨林 · MIT (LICENSE-HL-Playground.txt).
// Generated with tools/hl-playground/pack.mjs from 9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574.
export const pin="9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574";
export const groups={
  "D": [
    "P1",
    "V0",
    "V1",
    "V2",
    "V3",
    "V4",
    "V5",
    "V6",
    "V7",
    "V8",
    "V9",
    "V10",
    "V11",
    "V12"
  ],
  "E": [
    "P1",
    "V0",
    "V12"
  ],
  "F": [
    "P1",
    "V0",
    "PID",
    "Search",
    "Once",
    "Score",
    "HL"
  ]
};
export const sources={
  "P1": {
    "path": "HL-Evaluation-C/public/P1.js",
    "bytes": 135,
    "sha": "bf981355d2f93e3fdbf35a3d685bd78022ef7967751918c6b059eb7b35491c01",
    "code": "function step({line_error},dt){\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error));\n  return [3-omega*0.4,3+omega*0.4];\n}\r\n\r\n"
  },
  "V0": {
    "path": "HL-Evaluation-C/public/V0.js",
    "bytes": 133,
    "sha": "086630af5fa55b4add65e8772528b43e9a4d596683d334852f5038c8443f7cfc",
    "code": "function step({line_error},dt){\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error));\n  return [6-omega*0.4,6+omega*0.4];\n}\r\n"
  },
  "PID": {
    "path": "HL-Evaluation-F/groups/pid/V12.js",
    "bytes": 632,
    "sha": "a66889caa5b396014be79312758c18bf385323994a37f0062de9db809fd21b71",
    "code": "const cruise = 3.6, kp = 2.10, ki = 0.16, kd = 0.46;\nconst limit = 0.849999;\nlet previous, derivative = 0, integralTerm = 0;\nfunction step({line_error,left,right},dt){\n  const e = -line_error;\n  const slope = previous === undefined ? 0 : (e - previous)/dt;\n  previous = e;\n  derivative += dt/(0.05 + dt)*(slope - derivative);\n  const pd = kp*e + kd*derivative;\n  const candidate = Math.max(-0.12, Math.min(0.12, integralTerm + ki*e*dt));\n  if ((pd + candidate)*Math.sign(e) <= limit) integralTerm = candidate;\n  const omega = Math.max(-limit, Math.min(limit, pd + integralTerm));\n  return [cruise - 0.4*omega, cruise + 0.4*omega];\n}"
  },
  "Search": {
    "path": "HL-Evaluation-F/groups/search/V12.js",
    "bytes": 273,
    "sha": "faaf935ab5f11cf9089474347a44c365d3e11cd8f6dcdc5104a43a2be9ae0d81",
    "code": "const [kp,kd,hi,lo,k]=[0.975,0.8042,6.3958,4.0125,8.5];\nfunction step({line_error:e},dt){\n  const rate=(e-(step.last??e))/dt;\n  step.last=e;\n  const delta=.4*Math.max(-.85,Math.min(.85,-kp*e-kd*rate));\n  const v=Math.max(lo,hi-k*Math.abs(e));\n  return [v-delta,v+delta];\n }"
  },
  "Once": {
    "path": "HL-Evaluation-F/groups/once/V1.js",
    "bytes": 2619,
    "sha": "3c3e0940c262255f401e7c0bbc312ad1f781cfae0b6bfa41323bdc2f856f275d",
    "code": "const limit = (x, lo, hi) => Math.max(lo, Math.min(hi, x));\nconst trail = [];\nlet prevV = 0, prevW = 0, curvature = 0, bend = 0;\nlet lastTurn = 0;\n\nfunction step({line_error, left, right}, dt) {\n  const v = (left + right) * 0.5;\n  const w = (right - left) / 0.8;\n  const ds = (v + prevV) * dt * 0.5;\n  const da = (w + prevW) * dt * 0.5;\n  prevV = v;\n  prevW = w;\n\n  // 将以往观测到的线路点变换至当前车体坐标系。\n  const c = Math.cos(da), s = Math.sin(da);\n  const dx = ds * Math.cos(da * 0.5);\n  const dy = ds * Math.sin(da * 0.5);\n  for (const p of trail) {\n    const x = p.x - dx, y = p.y - dy;\n    p.x = c*x + s*y;\n    p.y = c*y - s*x;\n  }\n  const e = line_error;\n  const a = {x:1.2, y:-e};\n  let near, b, d;\n  for (const p of trail) {\n    const dist = Math.hypot(a.x-p.x, a.y-p.y);\n    if (!near && dist >= 0.14) near = p;\n    if (!b && dist >= 0.30) b = p;\n    else if (b && Math.hypot(b.x-p.x, b.y-p.y) >= 0.30) {\n      d = p;\n      break;\n    }\n  }\n  trail.unshift(a);\n  if (trail.length > 80) trail.pop();\n\n  let k = curvature;\n  if (d) {\n    const ux = b.x-d.x, uy = b.y-d.y;\n    const vx = a.x-b.x, vy = a.y-b.y;\n    const denom = Math.hypot(ux,uy)*Math.hypot(vx,vy)*Math.hypot(ux+vx,uy+vy);\n    if (denom > 0.015) k = limit(2*(ux*vy-uy*vx)/denom, -0.68, 0.68);\n  }\n  curvature += (k-curvature)*dt/(0.045+dt);\n  const demand = Math.max(Math.abs(curvature), 0.86*Math.abs(k));\n  bend = Math.max(demand, bend*Math.exp(-dt/0.22));\n  let alpha = 0;\n  if (near) {\n    const x = a.x-near.x, y = a.y-near.y;\n    alpha = limit(Math.atan2(y,x) + 0.5*Math.hypot(x,y)*curvature, -1.15, 1.15);\n  }\n\n  // 前视误差与切向角联合反馈，按速度调整阻尼。\n  const u = limit(v, 1.75, 7.0);\n  const gain = limit(1.18-0.078*u, 0.66, 1.04);\n  const damping = 0.72*gain + 0.82;\n  const steer = u*(-gain*e + (damping-1.2*gain)*alpha\n                    + (1+0.72*gain-1.2*damping)*curvature);\n  const turn = limit(steer, -0.849999, 0.849999);\n  lastTurn += (turn-lastTurn)*dt/(dt+0.014);\n\n  // 估计偏离稳态圆弧的程度，失配时保留更多转向能力。\n  const miss = Math.abs(e+0.72*curvature);\n  const heading = Math.abs(alpha-1.2*curvature);\n  const safe = 0.766 / Math.max(0.01, bend);\n  const recover = 6.35 / (1+2.8*miss+1.65*heading);\n  const goal = limit(Math.min(safe, recover), 1.32, 6.35);\n  const half = lastTurn*0.4;\n  // 加减速时避免双轮同时限幅而无法建立所需轮速差。\n  const reserve = Math.abs(half-0.4*w);\n  const mean = limit(goal, v-0.585+reserve, v+0.36-reserve);\n  const target = limit(mean, 0, 8);\n  return [target-half, target+half];\n}"
  },
  "Score": {
    "path": "HL-Evaluation-F/groups/score/V12.js",
    "bytes": 969,
    "sha": "348994db37b6c8012f95388850da98dd94104dbbca693a23771204b6a26c5c14",
    "code": "let prev, heading = 0, curvature = 0;\nfunction step({line_error: e, left, right}, dt) {\n  const v = (left + right) * 0.5;\n  const w = (right - left) / 0.8;\n  if (prev !== undefined && v > 0.65) {\n    const h = ((e - prev) / dt - 1.2 * w) / v;\n    const old = heading;\n    heading += dt / (0.055 + dt) * (h - heading);\n    const k = (w - (heading - old) / dt) / v;\n    curvature += dt / (0.10 + dt) * (k - curvature);\n  }\n  prev = e;\n  const bend = Math.abs(curvature);\n  const speed = Math.max(1.8, Math.min(8.0,\n    (0.79 + 0.29 / (1 + 7 * Math.abs(e))) / (bend + 0.002),\r\n    8.0 - 2.2 * Math.abs(e) - 2.5 * Math.abs(heading) - 1.6 * e * e));\n  const turn = -1.5 * e - 1.65 * heading + 1.04 * v * curvature;\n  const d = Math.max(-0.33999, Math.min(0.33999, turn * 0.4));\n  const reserve = Math.abs(d - 0.4 * w);\r\n  const cruise = Math.max(v - 0.6 + reserve * 0.65, Math.min(speed, v + 0.36 - reserve * 0.65));\r\n  return [cruise - d, cruise + d];\n}\r\n\r\n\r\n\r\n\r\n\r\n\r\n\r\n\r\n\r\n"
  },
  "HL": {
    "path": "HL-Evaluation-D/selected.js",
    "bytes": 491,
    "sha": "2f8a52a9a4c3ffdb6de8f331db733315eab438e919f1bdd6b37bb83b428998a9",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-3.8*line_error-0.90*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=8-5.25*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V1": {
    "path": "HL-Learner-D/V1.js",
    "bytes": 271,
    "sha": "720f4b413b0bdd1ada610129c55c8432654eb3b729570540e124461917b4765c",
    "code": "function step({line_error},dt){\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error));\n  const e=Math.abs(line_error);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const v=4.4-1.65*Math.min(1,step.peak/0.44);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V2": {
    "path": "HL-Learner-D/V2.js",
    "bytes": 273,
    "sha": "3fff5c8bf9bd28931a032f94904bf9d05930cc253400e4f576a519ab912d84cf",
    "code": "function step({line_error},dt){\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error));\n  const e=Math.abs(line_error);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const v=5.8-3.05*Math.min(1,step.peak/0.44);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n\r\n"
  },
  "V3": {
    "path": "HL-Learner-D/V3.js",
    "bytes": 359,
    "sha": "e715796361a8d8bed575a3ec9b378d24a9a3dc8a06b0b5b58d35e1c0193216de",
    "code": "function step({line_error},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error-0.48*rate));\n  const e=Math.abs(line_error);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const v=5.8-3.05*Math.min(1,step.peak/0.44);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V4": {
    "path": "HL-Learner-D/V4.js",
    "bytes": 359,
    "sha": "88e886a9d3982864b67aa3954baab55a6abb20a4f41613fb88568ca9968caa5f",
    "code": "function step({line_error},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error-0.48*rate));\n  const e=Math.abs(line_error);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const v=7.3-4.55*Math.min(1,step.peak/0.44);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V5": {
    "path": "HL-Learner-D/V5.js",
    "bytes": 403,
    "sha": "f721110b22332750cd31535221d754bd99bf2cd126886bcf5805d95e782b57f1",
    "code": "function step({line_error},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const v=7.3-4.55*Math.min(1,step.peak/0.44);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V6": {
    "path": "HL-Learner-D/V6.js",
    "bytes": 493,
    "sha": "efd25536aed0c19d5a8322b1fd5901d59cacf73a052a15db7ea2f2763f8ce5de",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-1.1*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=7.3-4.55*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V7": {
    "path": "HL-Learner-D/V7.js",
    "bytes": 494,
    "sha": "69d07b976c5cd9216e5ef5f0f1f967f349d91a4f124cab5d641d4c6e2093c60a",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-1.75*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=7.3-4.55*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V8": {
    "path": "HL-Learner-D/V8.js",
    "bytes": 494,
    "sha": "357165c206a68e84c0b2a72a7ede17b5a31ed5f71ad1bb6280f427dfb13cf0a6",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-2.65*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=7.3-4.55*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V9": {
    "path": "HL-Learner-D/V9.js",
    "bytes": 494,
    "sha": "78998b4e1e281fd3e4d5369a13c6ec5e524594e7d9316dd844dee0c773e67f3b",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-2.65*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.35));\n  const target=7.3-4.55*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V10": {
    "path": "HL-Learner-D/V10.js",
    "bytes": 492,
    "sha": "228511d3787e3ad2a0eb4350093dcef3341ba1afe15b7e5ffc09a8f5d2e61302",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-2.65*line_error-0.48*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=8-5.25*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V11": {
    "path": "HL-Learner-D/V11.js",
    "bytes": 492,
    "sha": "14bfb1067e2012a1840990aa8b35ec52a1a5fe8c3b79722653f6fd248f7b764b",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-2.65*line_error-0.90*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=8-5.25*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "V12": {
    "path": "HL-Learner-D/V12.js",
    "bytes": 491,
    "sha": "2f8a52a9a4c3ffdb6de8f331db733315eab438e919f1bdd6b37bb83b428998a9",
    "code": "function step({line_error,left,right},dt){\n  const rate=(line_error-(step.prev??line_error))/dt;\n  step.prev=line_error;\n  const omega=Math.max(-0.85,Math.min(0.85,-3.8*line_error-0.90*rate));\n  const e=Math.abs(line_error)+0.32*Math.max(0,Math.sign(line_error)*rate);\n  step.peak=Math.max(e,(step.peak||0)*Math.exp(-dt/0.85));\n  const target=8-5.25*Math.min(1,step.peak/0.44);\n  const d=omega*0.4;\n  const v=Math.max(target,left+d-0.60,right-d-0.60);\n  return [v-omega*0.4,v+omega*0.4];\n}\r\n"
  },
  "engine": {
    "path": "HL-Evaluation-C/engine.mjs",
    "bytes": 4567,
    "sha": "2ae908de7ea76bad10cdebaead43f42dec6564b29716bba60de6a585b44fbd88",
    "code": "export const cfg=Object.freeze({dt:.02,steps:2000,width:.8,arm:1.2,maxSpeed:8,maxYaw:.85,tau:.12,accel:3,brake:5,halfWidth:1.8});\nconst clamp=(v,a,b)=>Math.max(a,Math.min(v,b));\nexport function project(line,x,y){\n  let best=Infinity,e,s,heading,behind=false,finish=false;\n  for(let i=1;i<line.length;i++){\n    const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;\n    const u=((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy),p=clamp(u,0,1);\n    const ex=x-a.x-p*dx,ey=y-a.y-p*dy,d2=ex*ex+ey*ey;\n    if(d2<best){\n      best=d2;\n      e=(dx*ey-dy*ex)/Math.hypot(dx,dy);\n      s=a.s+p*(b.s-a.s);heading=a.theta+p*(b.theta-a.theta);\n      behind=i===1&&u<-.000001;finish=i===line.length-1&&u>=1;\n    }\n  }\n  return {e,s,heading,behind,finish};\n}\nexport function admissible(pair){\n  if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))return false;\n  const [a,b]=pair,v=(a+b)/2;\n  return Number.isFinite(v)&&v>=0&&v<=cfg.maxSpeed+1e-10&&Math.abs(b-a)<=cfg.width*cfg.maxYaw+1e-10;\n}\nconst drive=(v,r)=>v+cfg.dt*clamp((r-v)/cfg.tau,-cfg.brake,cfg.accel);\nexport function race(sc,policy,record=false){\n  const {centerline:line,totalLength:L,halfWidth:h}=sc.trackGeometry;\n  let {x,y,yaw}=sc.initialCondition.startPose;\n  let left=0,right=0,lastS=0,sq=0,peak=0,du=0,prior=[0,0],sat=0,warn=false,steps=0,elapsed=0;\n  const events=[],frames=[];\n  for(let i=0;i<=cfg.steps;i++){\n    const t=i/50,at=project(line,x,y),e=at.e;\n    const sensor=project(line,x+cfg.arm*Math.cos(yaw),y+cfg.arm*Math.sin(yaw)).e;\n    const signals={e_lat:e,v:(left+right)/2,left,right,sensor,omega:(right-left)/cfg.width,s:at.s};\n    if(record) frames.push({t,pose:{x,y,yaw},signals});\n    peak=Math.max(peak,Math.abs(e));sq+=e*e;\n    let reason=Math.abs(e)>h?'out_of_bounds':at.behind?'back':\n      Math.abs(at.s-lastS)>.35?'jump':at.finish?'finish':i===cfg.steps?'timeout':null;\n    lastS=at.s;\n    let pair;\n    if(!reason){\n      const obs=Object.freeze({line_error:sensor,left,right});\n      const start=performance.now();\n      try{pair=policy(obs,cfg.dt);if(!admissible(pair))reason='invalid'}catch{reason='invalid'}\n      elapsed+=performance.now()-start;\n    }\n    if(reason){\n      const pass=reason==='finish';\n      const label={out_of_bounds:'车轴中心越界',back:'退回起点后方',jump:'投影进度跳变',finish:'抵达终点',timeout:'超时',invalid:'指令非法或程序异常'}[reason];\n      events.push({t,type:pass?'finish':reason==='out_of_bounds'?reason:'failure',label});\n      const metrics={reason,pass,time:t,progress:clamp(at.s/L,0,1),eta:pass?L/(cfg.maxSpeed*t):null,\n        rms:Math.sqrt(sq/(i+1)),peak,smooth:steps?du/steps:null,saturationSeconds:sat*cfg.dt,steps,controlMs:elapsed};\n      return {scenarioId:sc.scenarioId,outcome:pass?'pass':'fail',terminationReason:label,metrics,frames,events};\n    }\n    const [a,b]=pair;\n    signals.refL=a;signals.refR=b;\n    if(Math.abs(b-a)>=cfg.width*cfg.maxYaw-1e-9 && sat++===0)events.push({t,type:'action',label:'转向指令达到上限'});\n    if(!warn&&Math.abs(e)>.75*h){warn=true;events.push({t,type:'warning',label:'偏差超过半宽的 75%'})}\n    du+=(a-prior[0])**2+(b-prior[1])**2;prior=[a,b];steps++;\n    const l=drive(left,a),r=drive(right,b);\n    const dl=(left+l)*cfg.dt/2,dr=(right+r)*cfg.dt/2,turn=(dr-dl)/cfg.width;\n    x+=(dl+dr)/2*Math.cos(yaw+turn/2);y+=(dl+dr)/2*Math.sin(yaw+turn/2);\n    yaw+=turn;left=l;right=r;\n  }\n}\nconst avg=(list,key)=>list.length?list.reduce((s,m)=>s+m[key],0)/list.length:null;\nexport function summary(runs){\n  const all=runs.map(r=>r.metrics),ok=all.filter(m=>m.pass),failed=all.filter(m=>!m.pass);\n  return {n:all.length,passed:ok.length,invalid:all.filter(m=>m.reason==='invalid').length,\n    timeout:all.filter(m=>m.reason==='timeout').length,failedProgress:avg(failed,'progress'),\n    eta:avg(ok,'eta'),rms:avg(ok,'rms'),peak:ok.length?Math.max(...ok.map(m=>m.peak)):null,\n    smooth:avg(ok,'smooth'),saturationSeconds:avg(ok,'saturationSeconds')};\n}\nexport function compare(a,b){\n  if(!a.length||a.length!==b.length||a.some((r,i)=>r.scenarioId!==b[i].scenarioId))throw Error('场次未对齐');\n  const x=summary(a),y=summary(b);\n  if(x.invalid||y.invalid)throw Error('存在违规，禁止选优');\n  const common=a.map((r,i)=>r.metrics.pass&&b[i].metrics.pass);\n  const [u,v]=[a,b].map(list=>summary(list.filter((_,i)=>common[i])));\n  const delta=[x.passed-y.passed,u.eta-v.eta,v.rms-u.rms,v.smooth-u.smooth,\n    x.failedProgress-y.failedProgress,y.timeout-x.timeout];\n  return {common:u.n,delta,winner:Math.sign(delta.find(d=>Math.abs(d)>1e-9)||0)};\n}\r\n"
  }
};
export const tracks={
  "D": {
    "path": "HL-Evaluation-C/public/dev.json",
    "asset": "tracks-D.bin",
    "sha": "176ef2c174d756a64e33e90b94797a54d37a5f533dd6125aab674f94b02a178e",
    "bytes": 524830,
    "index": [
      [
        "dev-001",
        "D1",
        "长直线",
        40.80717724941828
      ],
      [
        "dev-002",
        "D2",
        "缓弯",
        48.047301020581
      ],
      [
        "dev-003",
        "D3",
        "发卡弯",
        41.72780545093322
      ],
      [
        "dev-004",
        "D4",
        "连续 S 弯",
        54.1501944449544
      ],
      [
        "dev-005",
        "D5",
        "蛇形",
        63.637983033862504
      ],
      [
        "dev-006",
        "D6",
        "变径弯",
        42.23461544846405
      ],
      [
        "dev-007",
        "D7",
        "长直入急弯",
        45.548225263557136
      ],
      [
        "dev-008",
        "D8",
        "同向双弯",
        40.32099487730816
      ],
      [
        "dev-009",
        "D9",
        "发卡镜像",
        41.72780545093322
      ],
      [
        "dev-010",
        "D10",
        "偏移起步",
        36.63662838244289
      ],
      [
        "dev-011",
        "D11",
        "偏航起步",
        39.1404584652062
      ],
      [
        "dev-012",
        "D12",
        "综合弯",
        56.35106378784589
      ]
    ]
  },
  "E": {
    "path": "HL-Evaluation-C/private/blind.json",
    "asset": "tracks-E.bin",
    "sha": "f7687775fd79a8f5bb54b7163f92e021764d8803cce4a4acece564b849473257",
    "bytes": 4305290,
    "index": [
      [
        "blind-001",
        "D1",
        "长直线",
        38.07092033427316
      ],
      [
        "blind-002",
        "D2",
        "缓弯",
        44.75233346959101
      ],
      [
        "blind-003",
        "D3",
        "发卡弯",
        40.29318121738374
      ],
      [
        "blind-004",
        "D4",
        "连续 S 弯",
        46.66089289347654
      ],
      [
        "blind-005",
        "D5",
        "蛇形",
        61.02127312226556
      ],
      [
        "blind-006",
        "D6",
        "变径弯",
        50.11371264624175
      ],
      [
        "blind-007",
        "D7",
        "长直入急弯",
        46.9443363145583
      ],
      [
        "blind-008",
        "D8",
        "同向双弯",
        44.025071357455204
      ],
      [
        "blind-009",
        "D9",
        "发卡镜像",
        43.97809163596047
      ],
      [
        "blind-010",
        "D10",
        "偏移起步",
        35.86835585485378
      ],
      [
        "blind-011",
        "D11",
        "偏航起步",
        38.27604967140615
      ],
      [
        "blind-012",
        "D12",
        "综合弯",
        58.631306663864876
      ],
      [
        "blind-013",
        "D13",
        "长直线",
        48.635615827279956
      ],
      [
        "blind-014",
        "D14",
        "缓弯",
        39.659117026714604
      ],
      [
        "blind-015",
        "D15",
        "发卡弯",
        46.685644663272015
      ],
      [
        "blind-016",
        "D16",
        "连续 S 弯",
        46.96478757685657
      ],
      [
        "blind-017",
        "D17",
        "蛇形",
        64.5403901372203
      ],
      [
        "blind-018",
        "D18",
        "变径弯",
        41.14842862883288
      ],
      [
        "blind-019",
        "D19",
        "长直入急弯",
        49.393571644350764
      ],
      [
        "blind-020",
        "D20",
        "同向双弯",
        37.61985738851021
      ],
      [
        "blind-021",
        "D21",
        "发卡镜像",
        46.492523106683485
      ],
      [
        "blind-022",
        "D22",
        "偏移起步",
        38.304702385118084
      ],
      [
        "blind-023",
        "D23",
        "偏航起步",
        34.18195565536306
      ],
      [
        "blind-024",
        "D24",
        "综合弯",
        61.52626867901059
      ],
      [
        "blind-025",
        "D25",
        "长直线",
        47.077698716767834
      ],
      [
        "blind-026",
        "D26",
        "缓弯",
        41.11456623975967
      ],
      [
        "blind-027",
        "D27",
        "发卡弯",
        43.52156392258942
      ],
      [
        "blind-028",
        "D28",
        "连续 S 弯",
        38.16489398011381
      ],
      [
        "blind-029",
        "D29",
        "蛇形",
        60.21024705597226
      ],
      [
        "blind-030",
        "D30",
        "变径弯",
        41.849378461225875
      ],
      [
        "blind-031",
        "D31",
        "长直入急弯",
        45.024735020221215
      ],
      [
        "blind-032",
        "D32",
        "同向双弯",
        40.4854499269245
      ],
      [
        "blind-033",
        "D33",
        "发卡镜像",
        44.44256814250738
      ],
      [
        "blind-034",
        "D34",
        "偏移起步",
        35.16742912455034
      ],
      [
        "blind-035",
        "D35",
        "偏航起步",
        37.324210087461054
      ],
      [
        "blind-036",
        "D36",
        "综合弯",
        67.2025016620546
      ],
      [
        "blind-037",
        "D37",
        "长直线",
        51.78652021478933
      ],
      [
        "blind-038",
        "D38",
        "缓弯",
        42.393199966675745
      ],
      [
        "blind-039",
        "D39",
        "发卡弯",
        46.246775207844294
      ],
      [
        "blind-040",
        "D40",
        "连续 S 弯",
        35.693043540296976
      ],
      [
        "blind-041",
        "D41",
        "蛇形",
        63.31750948510622
      ],
      [
        "blind-042",
        "D42",
        "变径弯",
        44.15777254971277
      ],
      [
        "blind-043",
        "D43",
        "长直入急弯",
        44.257850454946535
      ],
      [
        "blind-044",
        "D44",
        "同向双弯",
        45.290347693780475
      ],
      [
        "blind-045",
        "D45",
        "发卡镜像",
        35.252971579901605
      ],
      [
        "blind-046",
        "D46",
        "偏移起步",
        34.026642403648246
      ],
      [
        "blind-047",
        "D47",
        "偏航起步",
        35.554296230024214
      ],
      [
        "blind-048",
        "D48",
        "综合弯",
        57.714273530747356
      ],
      [
        "blind-049",
        "D49",
        "长直线",
        42.651120240363745
      ],
      [
        "blind-050",
        "D50",
        "缓弯",
        45.9341730335276
      ],
      [
        "blind-051",
        "D51",
        "发卡弯",
        34.86273947150558
      ],
      [
        "blind-052",
        "D52",
        "连续 S 弯",
        46.7191746785985
      ],
      [
        "blind-053",
        "D53",
        "蛇形",
        52.6797310796269
      ],
      [
        "blind-054",
        "D54",
        "变径弯",
        50.800128825214244
      ],
      [
        "blind-055",
        "D55",
        "长直入急弯",
        47.21165441200353
      ],
      [
        "blind-056",
        "D56",
        "同向双弯",
        36.84926112197913
      ],
      [
        "blind-057",
        "D57",
        "发卡镜像",
        46.27231117777736
      ],
      [
        "blind-058",
        "D58",
        "偏移起步",
        34.660307735628976
      ],
      [
        "blind-059",
        "D59",
        "偏航起步",
        40.012414237009494
      ],
      [
        "blind-060",
        "D60",
        "综合弯",
        62.11501952809032
      ],
      [
        "blind-061",
        "D61",
        "长直线",
        44.70989623727178
      ],
      [
        "blind-062",
        "D62",
        "缓弯",
        42.02016138522593
      ],
      [
        "blind-063",
        "D63",
        "发卡弯",
        36.90444824515337
      ],
      [
        "blind-064",
        "D64",
        "连续 S 弯",
        41.40796463093753
      ],
      [
        "blind-065",
        "D65",
        "蛇形",
        60.307196613392094
      ],
      [
        "blind-066",
        "D66",
        "变径弯",
        46.868951822607336
      ],
      [
        "blind-067",
        "D67",
        "长直入急弯",
        49.020224317469804
      ],
      [
        "blind-068",
        "D68",
        "同向双弯",
        42.977296695019945
      ],
      [
        "blind-069",
        "D69",
        "发卡镜像",
        42.01405051987602
      ],
      [
        "blind-070",
        "D70",
        "偏移起步",
        32.84431114477657
      ],
      [
        "blind-071",
        "D71",
        "偏航起步",
        35.274095874681365
      ],
      [
        "blind-072",
        "D72",
        "综合弯",
        61.49473371441389
      ],
      [
        "blind-073",
        "D73",
        "长直线",
        37.772248919975254
      ],
      [
        "blind-074",
        "D74",
        "缓弯",
        41.608382276312796
      ],
      [
        "blind-075",
        "D75",
        "发卡弯",
        43.069782704166215
      ],
      [
        "blind-076",
        "D76",
        "连续 S 弯",
        46.617071311153886
      ],
      [
        "blind-077",
        "D77",
        "蛇形",
        68.08328074607637
      ],
      [
        "blind-078",
        "D78",
        "变径弯",
        47.62047056068567
      ],
      [
        "blind-079",
        "D79",
        "长直入急弯",
        51.13179795737619
      ],
      [
        "blind-080",
        "D80",
        "同向双弯",
        41.49768586344186
      ],
      [
        "blind-081",
        "D81",
        "发卡镜像",
        43.32009389617978
      ],
      [
        "blind-082",
        "D82",
        "偏移起步",
        37.348266027846485
      ],
      [
        "blind-083",
        "D83",
        "偏航起步",
        34.834622756421965
      ],
      [
        "blind-084",
        "D84",
        "综合弯",
        56.66397343823691
      ],
      [
        "blind-085",
        "D85",
        "长直线",
        52.094753185852746
      ],
      [
        "blind-086",
        "D86",
        "缓弯",
        40.833148490305575
      ],
      [
        "blind-087",
        "D87",
        "发卡弯",
        41.64899678583842
      ],
      [
        "blind-088",
        "D88",
        "连续 S 弯",
        46.529520539715634
      ],
      [
        "blind-089",
        "D89",
        "蛇形",
        57.85880817258883
      ],
      [
        "blind-090",
        "D90",
        "变径弯",
        42.30711008672025
      ],
      [
        "blind-091",
        "D91",
        "长直入急弯",
        48.42158307065035
      ],
      [
        "blind-092",
        "D92",
        "同向双弯",
        46.83781176422933
      ],
      [
        "blind-093",
        "D93",
        "发卡镜像",
        38.73557198504888
      ],
      [
        "blind-094",
        "D94",
        "偏移起步",
        32.390609806876746
      ],
      [
        "blind-095",
        "D95",
        "偏航起步",
        38.50301371022322
      ],
      [
        "blind-096",
        "D96",
        "综合弯",
        58.363223094231884
      ],
      [
        "blind-097",
        "D97",
        "长直线",
        38.34101322851834
      ],
      [
        "blind-098",
        "D98",
        "缓弯",
        41.138943695947475
      ],
      [
        "blind-099",
        "D99",
        "发卡弯",
        42.605051034980626
      ],
      [
        "blind-100",
        "D100",
        "连续 S 弯",
        49.38317756574272
      ]
    ]
  },
  "F": {
    "path": "HL-Evaluation-F/secret/test.json",
    "asset": "tracks-F.bin",
    "sha": "fe9500078cd14dc47d0db3ac58c8845fd3fd15d9980d012e58f5e04819e99f03",
    "bytes": 4394846,
    "index": [
      [
        "F-001",
        "D1",
        "长直线",
        51.006298207516444
      ],
      [
        "F-002",
        "D2",
        "缓弯",
        43.874622105054904
      ],
      [
        "F-003",
        "D3",
        "发卡弯",
        45.04343178410824
      ],
      [
        "F-004",
        "D4",
        "连续 S 弯",
        43.92825905405659
      ],
      [
        "F-005",
        "D5",
        "蛇形",
        69.47799706390506
      ],
      [
        "F-006",
        "D6",
        "变径弯",
        45.77894853840284
      ],
      [
        "F-007",
        "D7",
        "长直入急弯",
        49.856822719229285
      ],
      [
        "F-008",
        "D8",
        "同向双弯",
        43.10939941150152
      ],
      [
        "F-009",
        "D9",
        "发卡镜像",
        44.30217768536727
      ],
      [
        "F-010",
        "D10",
        "偏移起步",
        32.71089221352561
      ],
      [
        "F-011",
        "D11",
        "偏航起步",
        35.0373265409159
      ],
      [
        "F-012",
        "D12",
        "综合弯",
        70.49439186978275
      ],
      [
        "F-013",
        "D13",
        "长直线",
        36.08791279198369
      ],
      [
        "F-014",
        "D14",
        "缓弯",
        41.525340778912806
      ],
      [
        "F-015",
        "D15",
        "发卡弯",
        49.05566059893056
      ],
      [
        "F-016",
        "D16",
        "连续 S 弯",
        44.33479550412966
      ],
      [
        "F-017",
        "D17",
        "蛇形",
        72.26072810886957
      ],
      [
        "F-018",
        "D18",
        "变径弯",
        46.98913403351711
      ],
      [
        "F-019",
        "D19",
        "长直入急弯",
        44.92989232284942
      ],
      [
        "F-020",
        "D20",
        "同向双弯",
        42.22616436119215
      ],
      [
        "F-021",
        "D21",
        "发卡镜像",
        41.58350026191169
      ],
      [
        "F-022",
        "D22",
        "偏移起步",
        37.527288817479636
      ],
      [
        "F-023",
        "D23",
        "偏航起步",
        37.91272065836446
      ],
      [
        "F-024",
        "D24",
        "综合弯",
        54.619219750764984
      ],
      [
        "F-025",
        "D25",
        "长直线",
        36.661199479648275
      ],
      [
        "F-026",
        "D26",
        "缓弯",
        43.40327561004048
      ],
      [
        "F-027",
        "D27",
        "发卡弯",
        42.27363264713593
      ],
      [
        "F-028",
        "D28",
        "连续 S 弯",
        45.93964689135361
      ],
      [
        "F-029",
        "D29",
        "蛇形",
        66.02382674310896
      ],
      [
        "F-030",
        "D30",
        "变径弯",
        48.32300366591783
      ],
      [
        "F-031",
        "D31",
        "长直入急弯",
        48.58804845780702
      ],
      [
        "F-032",
        "D32",
        "同向双弯",
        42.49818531169118
      ],
      [
        "F-033",
        "D33",
        "发卡镜像",
        41.2071553398535
      ],
      [
        "F-034",
        "D34",
        "偏移起步",
        39.47991099065749
      ],
      [
        "F-035",
        "D35",
        "偏航起步",
        33.24452253018211
      ],
      [
        "F-036",
        "D36",
        "综合弯",
        61.50578890928255
      ],
      [
        "F-037",
        "D37",
        "长直线",
        52.506027602152564
      ],
      [
        "F-038",
        "D38",
        "缓弯",
        43.724855959696995
      ],
      [
        "F-039",
        "D39",
        "发卡弯",
        41.53309508698215
      ],
      [
        "F-040",
        "D40",
        "连续 S 弯",
        48.37011683756587
      ],
      [
        "F-041",
        "D41",
        "蛇形",
        61.703707712806455
      ],
      [
        "F-042",
        "D42",
        "变径弯",
        49.195916447628925
      ],
      [
        "F-043",
        "D43",
        "长直入急弯",
        45.01637541315229
      ],
      [
        "F-044",
        "D44",
        "同向双弯",
        42.90949151673972
      ],
      [
        "F-045",
        "D45",
        "发卡镜像",
        44.65209649750059
      ],
      [
        "F-046",
        "D46",
        "偏移起步",
        33.98186870536508
      ],
      [
        "F-047",
        "D47",
        "偏航起步",
        34.14284677940244
      ],
      [
        "F-048",
        "D48",
        "综合弯",
        57.86186966589423
      ],
      [
        "F-049",
        "D49",
        "长直线",
        37.241304368207594
      ],
      [
        "F-050",
        "D50",
        "缓弯",
        44.92340934891858
      ],
      [
        "F-051",
        "D51",
        "发卡弯",
        44.22140138281416
      ],
      [
        "F-052",
        "D52",
        "连续 S 弯",
        48.264711459022976
      ],
      [
        "F-053",
        "D53",
        "蛇形",
        51.1082932485753
      ],
      [
        "F-054",
        "D54",
        "变径弯",
        45.71574000664154
      ],
      [
        "F-055",
        "D55",
        "长直入急弯",
        52.16801855921385
      ],
      [
        "F-056",
        "D56",
        "同向双弯",
        45.86270903371243
      ],
      [
        "F-057",
        "D57",
        "发卡镜像",
        43.97430963734991
      ],
      [
        "F-058",
        "D58",
        "偏移起步",
        40.23798251214224
      ],
      [
        "F-059",
        "D59",
        "偏航起步",
        37.92743988133649
      ],
      [
        "F-060",
        "D60",
        "综合弯",
        67.98228804122354
      ],
      [
        "F-061",
        "D61",
        "长直线",
        42.96539861960028
      ],
      [
        "F-062",
        "D62",
        "缓弯",
        44.57825242597626
      ],
      [
        "F-063",
        "D63",
        "发卡弯",
        43.30860112148922
      ],
      [
        "F-064",
        "D64",
        "连续 S 弯",
        45.99642517823395
      ],
      [
        "F-065",
        "D65",
        "蛇形",
        61.91913438418327
      ],
      [
        "F-066",
        "D66",
        "变径弯",
        49.99876509679138
      ],
      [
        "F-067",
        "D67",
        "长直入急弯",
        44.77552265193829
      ],
      [
        "F-068",
        "D68",
        "同向双弯",
        36.89653649599144
      ],
      [
        "F-069",
        "D69",
        "发卡镜像",
        42.16614572408594
      ],
      [
        "F-070",
        "D70",
        "偏移起步",
        39.182974803818105
      ],
      [
        "F-071",
        "D71",
        "偏航起步",
        40.87474142827777
      ],
      [
        "F-072",
        "D72",
        "综合弯",
        59.47015005598405
      ],
      [
        "F-073",
        "D73",
        "长直线",
        49.75814288271269
      ],
      [
        "F-074",
        "D74",
        "缓弯",
        39.99769548085829
      ],
      [
        "F-075",
        "D75",
        "发卡弯",
        44.633253902750276
      ],
      [
        "F-076",
        "D76",
        "连续 S 弯",
        45.3514310418988
      ],
      [
        "F-077",
        "D77",
        "蛇形",
        52.43256260721916
      ],
      [
        "F-078",
        "D78",
        "变径弯",
        43.699347574210215
      ],
      [
        "F-079",
        "D79",
        "长直入急弯",
        50.353927673879674
      ],
      [
        "F-080",
        "D80",
        "同向双弯",
        34.47914605375797
      ],
      [
        "F-081",
        "D81",
        "发卡镜像",
        42.26832946088056
      ],
      [
        "F-082",
        "D82",
        "偏移起步",
        40.55285514343285
      ],
      [
        "F-083",
        "D83",
        "偏航起步",
        37.88303064172939
      ],
      [
        "F-084",
        "D84",
        "综合弯",
        57.279362714285654
      ],
      [
        "F-085",
        "D85",
        "长直线",
        51.85488094950969
      ],
      [
        "F-086",
        "D86",
        "缓弯",
        42.193226756702934
      ],
      [
        "F-087",
        "D87",
        "发卡弯",
        45.56885339941167
      ],
      [
        "F-088",
        "D88",
        "连续 S 弯",
        50.152402340391255
      ],
      [
        "F-089",
        "D89",
        "蛇形",
        70.70171433592205
      ],
      [
        "F-090",
        "D90",
        "变径弯",
        46.55653868321834
      ],
      [
        "F-091",
        "D91",
        "长直入急弯",
        44.1214812405388
      ],
      [
        "F-092",
        "D92",
        "同向双弯",
        40.045015199006976
      ],
      [
        "F-093",
        "D93",
        "发卡镜像",
        34.923602003004184
      ],
      [
        "F-094",
        "D94",
        "偏移起步",
        41.33739281354994
      ],
      [
        "F-095",
        "D95",
        "偏航起步",
        40.20504229221329
      ],
      [
        "F-096",
        "D96",
        "综合弯",
        55.79120116881582
      ],
      [
        "F-097",
        "D97",
        "长直线",
        38.187227118186435
      ],
      [
        "F-098",
        "D98",
        "缓弯",
        41.69397354143942
      ],
      [
        "F-099",
        "D99",
        "发卡弯",
        45.60897839072293
      ],
      [
        "F-100",
        "D100",
        "连续 S 弯",
        47.5648179454293
      ]
    ]
  }
};
