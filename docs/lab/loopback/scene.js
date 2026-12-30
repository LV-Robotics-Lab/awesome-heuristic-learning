import {land,landBackground} from './lander.js';
import {channel,channelBackground,bay,bayBackground} from './water.js';
import {track,trackBackground} from './rail.js';

const art={
  lander:[landBackground,land],corridor:[channelBackground,channel],
  navigation:[bayBackground,bay],rail:[trackBackground,track],
};

// Paint the two Python states from the current yield. Resizing never advances
// an episode. The cached backdrop contains no trajectories or sensor readings.
export function display(canvas,task,t){
  const context=canvas.getContext('2d',{alpha:false});
  const bg=document.createElement('canvas'),surface=bg.getContext('2d',{alpha:false});
  let prev=null,key;
  function draw(){
    const {bench,controller,stress}=task.options;
    const [background,render]=art[bench];
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<10||h<10)return;
    const ratio=Math.max(1.5,Math.min(2.5,devicePixelRatio||1));
    const stateKey=[bench,controller,stress,w,h,ratio].join('/');
    if(stateKey!==key){
      canvas.width=bg.width=Math.round(w*ratio);
      canvas.height=bg.height=Math.round(h*ratio);
      surface.setTransform(bg.width/w,0,0,bg.height/h,0,0);
      surface.lineCap=surface.lineJoin='round';
      background(surface,w,h,task.options);
      context.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      context.lineCap=context.lineJoin='round';
      key=stateKey;
    }else if(prev===task.event)return;
    context.drawImage(bg,0,0,w,h);
    render(context,w,h,task,t);
    prev=task.event;
  }
  const observer=new ResizeObserver(draw);
  observer.observe(canvas);
  return {draw,close(){observer.disconnect();canvas.width=bg.width=1}};
}
