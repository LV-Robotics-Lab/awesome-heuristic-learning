export const project='https://github.com/PoTsui99/latex-ocr-without-neural-nets';
export const revision='a88956b9c952e0230d0249df3af72a6cc0e5ac80';
export const formulas={
  demo:['Integral & series','积分与级数'],
  quadratic:['Quadratic','求根公式'],
  rotation_matrix:['Rotation matrix','旋转矩阵'],
  schrodinger:['Schrödinger','薛定谔方程'],
  dark_screenshot_sce:['Dark screenshot','深色截图']
};
export function imagePath(key){
  if(!Object.hasOwn(formulas,key))throw Error('Unknown example');
  return (key==='demo'?'':'examples/')+key+'.png';
}
export const rows=[
  ['latex_ocr',34],['segment',64],['segment',63],['segment',201],['glyph',27],
  ['bank',61],['segment',211],['parse',525],['parse',412],['parse',408],['latex_ocr',62]
];
