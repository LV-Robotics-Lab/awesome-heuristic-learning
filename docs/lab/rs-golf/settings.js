// All four share the gallery's Policy Golf robot selector and seed range.
const panda=(size,en,cn,seed=300000)=>({group:'robosuite',size,seed,label:['Panda · '+en,'Panda · '+cn]});
export const pandaTasks={
  'rs-Lift':panda(49,'Lift','举方块'),
  'rs-PickPlaceCan':panda(118,'Place can','罐子入格'),
  'rs-Stack':panda(128,'Stack','叠方块'),
  'rs-NutAssemblySquare':panda(265,'Square nut','方螺母套柱')
};
