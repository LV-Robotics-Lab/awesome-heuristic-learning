// Times from the pinned tests/simulation.mjs. A window with no fall is not a finish line.
export function windowTicks(id){
  return id==='flat'?350:id.startsWith('hill')?1250:id.startsWith('rough')?530:
    id.startsWith('gap')?260:id.startsWith('box')?375:600;
}

export const courseGroups=[
  ['Staircases','楼梯',[
    ['up16','Climb 16 cm','上楼 16 cm'],['up18','Climb 18 cm','上楼 18 cm'],
    ['down16','Descend 16 cm','下楼 16 cm'],['down18','Descend 18 cm','下楼 18 cm']]],
  ['Gaps','沟槽',[
    ['gap10','Gap 10 cm','沟宽 10 cm'],['gap16','Gap 16 cm','沟宽 16 cm'],
    ['gap22','Gap 22 cm','沟宽 22 cm']]],
  ['Steps','单级台阶',[
    ['box10','Step up 10 cm','上阶 10 cm'],['box16','Step up 16 cm','上阶 16 cm'],
    ['box-10','Step down 10 cm','下阶 10 cm'],['box-16','Step down 16 cm','下阶 16 cm']]],
  ['Ground','地面',[
    ['flat','Level ground','平地'],['rough2','Rough ±2 cm','起伏 ±2 cm'],
    ['rough4','Rough ±4 cm','起伏 ±4 cm'],['hill6','Slope 6°','坡道 6°'],['hill11','Slope 11°','坡道 11°']]]
];

export const coefficientLayout=[
  ['mean',475,1],['gain',475,1],['rotation',475,96],['centers',108,20],['bias',108,1],
  ['accel',1,1],['weight',11048,29],['low',29,1],['high',29,1],['lift',3,1]
];
