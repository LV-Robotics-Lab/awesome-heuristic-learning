// Match web/app.js setSize and imageSource for still images.
export async function decode(blob){
  const url=URL.createObjectURL(blob),image=new Image();
  try{
    image.src=url;
    await image.decode();
    const w=image.naturalWidth,h=image.naturalHeight;
    const longer=Math.max(w,h),shorter=Math.min(w,h);
    const scale=Math.min(1,4096/longer,Math.max(320/shorter,1600/longer));
    const photo=document.createElement('canvas');
    photo.width=Math.max(1,Math.round(w*scale));
    photo.height=Math.max(1,Math.round(h*scale));
    const ctx=photo.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,photo.width,photo.height);
    ctx.drawImage(image,0,0,photo.width,photo.height);
    return {photo,w:photo.width,h:photo.height,rgba:ctx.getImageData(0,0,photo.width,photo.height).data};
  }finally{URL.revokeObjectURL(url)}
}
