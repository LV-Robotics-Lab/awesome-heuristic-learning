// The gates used by long_eval.success and avoid.passed for all eleven courses.
// The same checks drive both the final verdict and the scorecard.
export function criteria(c,[x,y,tilt,lateral,contact,status,halt,overshoot,speed]){
  const tests=[
    ['contact',contact,'=',0,!contact],
    ['tilt',tilt,'≤',35,tilt<=35],
    ['speed',speed,'≤',.1,speed<=.1],
    ['overshoot',overshoot,'≤',.22,overshoot<=.22]
  ];
  const state=n=>tests.push(['status',status,'=',n,status===n]);
  const finishAt=n=>tests.push(['x',x,'≥',n,x>=n]);
  const clear=([center,,w])=>center+w/2+.34;
  if(c.kind==='corridor_deadend'){
    state(4);finishAt(5);tests.push(['x',x,'<',6.55,x<6.55]);
  }else if(c.kind==='corridor_3box'||c.kind==='slalom_5box'){
    state(7);finishAt(Math.max(...c.boxes.slice(2).map(clear)));
  }else if(c.manual<10&&c.manual<c.blind){
    state(6);
  }else if(c.kind==='loss'){
    state(5);tests.push(['delay',halt-c.blind,'≤',.26,halt-c.blind<=.26]);
  }else{
    state(7);finishAt(Math.max(3.5,...c.boxes.map(clear)));
    tests.push(['lateral',lateral,'<',1.65,lateral<1.65]);
  }
  return tests;
}
export const judge=(c,v)=>criteria(c,v).every(test=>test[4]);
