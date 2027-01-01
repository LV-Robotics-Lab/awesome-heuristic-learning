export const locations={
 home:['benchmark/simulation.py',66], init:['benchmark/simulation.py',88],
 initDemo:['demo.py',57], read:['benchmark/simulation.py',101],
 ask:['benchmark/simulation.py',106],feed:['demo.py',68],
 match:['policy/agent.py',330],cross:['policy/agent.py',324],
 shiftItem:['policy/agent.py',426],shiftBasket:['policy/agent.py',449],
 targets:['policy/agent.py',393],gate:['policy/agent.py',50],
 retry:['policy/agent.py',42],servo:['policy/agent.py',37],cmd:['benchmark/simulation.py',110],
 cmdDemo:['demo.py',69],open:['benchmark/simulation.py',114],force:['benchmark/simulation.py',119],
 need:['benchmark/simulation.py',123],torque:['robosuite/controllers/osc.py',357],
 sample:['experiment.py',281],physics:['cell.py',139],check:['benchmark/simulation.py',125],
 after:['benchmark/simulation.py',128],report:['benchmark/simulation.py',146],
 verified:['demo.py',83]
};
export const positions=Object.fromEntries(Object.keys(locations).map((k,i)=>[k,i+1]));
