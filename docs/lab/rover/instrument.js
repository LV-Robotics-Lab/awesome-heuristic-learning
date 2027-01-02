// These insertion points refer only to the exact files named by pins.json.
// Positive numbers are v20.go, negatives sim.go and 2000+N is hybrid.go.
// Collect calls in execution order, including repeated and skipped branches.
export function instrument(original,tapped=true){
  const source={...original};
  const v='policy/v20.go',s='sim/sim.go',h='policy/hybrid.go';
  const splice=(key,pre,after)=>{
    source[key]=source[key].split('\n').map((line,i)=>
      (pre[i+1]?pre[i+1]+'\n':'')+line+(after[i+1]?'\n'+after[i+1]:'')).join('\n');
  };
  const capture='if RecordFrames { LastResult = r; LastResult.Route=route; LastResult.Seed=seed0; return }';
  source[s]+='\nvar LastResult Result\n';
  if(!tapped){
    splice(s,{}, {543:capture});
    delete source['policy/probe.go'];
    return source;
  }
  splice(s,{275:'policy.Begin()',277:'policy.ReadLine(-277, t)'},{
    276:'policy.ReadLine(-275,obs.IMUYawRateDegS,obs.ColumnsBaseRow[30],obs.TargetBearing,obs.TargetAngSize)',
    277:'policy.ReadLine(-278,steer,speed)',
    280:'policy.ReadLine(-280,steer,speed)',
    310:'policy.ReadLine(-305,p.X,p.Y,p.Phi,yawRate)',
    326:'policy.ReadLine(-320,p.X,p.Y,p.Phi,yawRate)',
    329:'policy.ReadLine(-329,pd)',
    334:'policy.ReadLine(-334,pd)',
    339:'policy.ReadLine(-339,c,minClear)',
    341:'policy.ReadLine(-341,c)',
    543:capture
  });
  const t=(line,args='')=>'ReadLine('+line+(args?', '+args:'')+')';
  const pre={
    1524:t(1524,'float64(len(p.parts))'),
    899:t(863,'tick.Best[0],tick.Best[1],tick.Best[2],tick.Best[3]'),
    913:'p.recordCloud()',
    959:t(959,'1/ess,float64(len(p.parts))/2'),
    962:t(962,'estX,estY,estPhi,spread,headSpread,p.modeMass'),
    1565:t(1565,'pauseDur'),
    1577:t(1577,'p.escapeRemain'),
    1581:t(1581,'estX,estY,estPhi'),
    1583:t(1583,'steer,speed'),
    1290:t(1290,'p.dynClearT'),
    1314:t(1314,'p.scanDeg'),
    1334:t(1334,'tx,ty'),
    1382:t(1382,'delta'),
    1384:t(1384,'delta'),
    1450:t(1450,'err'),
    1452:t(1452,'err'),
    1488:t(1488,'steer,speed'),
    1520:t(1520,'float64(hits)'),
    1810:t(1810,'steer,speed')
  };
  for(const line of [1296,1299,1348,1350,1358,1360,1373,1404,1411,1417,1600,1637,1763])pre[line]=t(line);
  const post={
    819:t(819,'obs.T,obs.IMUYawRateDegS'),
    863:'projections[c]=pred',
    896:'tick.Pred=projections;tick.Best=[4]float64{float64(i),pt.x,pt.y,ll}',
    954:t(954,'spread,headSpread,bestMass'),960:t(960,'float64(len(p.parts))'),
    1260:t(1260,'goalDist'),
    1270:t(1266,'float64(p.dynHits)'),
    1304:t(1304,'p.modeMass,spread,headSpread'),
    1335:'p.recordCurve();'+t(1335,'float64(len(p.curve))'),
    1370:t(1370,'float64(bestI),bestD'),
    1436:t(1436,'cte,tangent,desired'),
    1439:t(1439,'obs.TargetBearing,desired'),
    1441:t(1441,'err'),
    1456:t(1456,'u,err,p.pidInt,deriv,p.pidKp,p.pidKi,p.pidKd'),
    1457:t(1457,'steer'),
    1478:t(1478,'float64(c),obs.ColumnsBaseRow[c],speed'),
    1532:t(1532,'float64(p.stageIdx)'),
    1547:t(1547,'p.modeMass,spread,headSpread'),
    1604:t(1604,'massLeft,massRight,centreRow'),
    1631:'p.recordPath();'+t(1631,'tx,ty,float64(len(p.path))'),
    1645:'p.recordPath();'+t(1645,'tx,ty,float64(len(p.path))'),
    1685:t(1685,'lx,ly,err,steer')
  };
  for(const line of [1460,1462,1465,1468,1471,1688,1690,1699,1705,1726,1777,1799,1807])post[line]=t(line,'speed');
  splice(v,pre,post);
  splice(h,{195:t(2195,'33'),196:t(2196,'float64(len(c))'),198:t(2198,'hybClear'),199:t(2199,'float64(len(c))'),202:t(2202,'hybClear'),204:t(2204)},{});
  source['main/bridge.go']=source['main/bridge.go'].replace('// TRACE',
    'a,e:=json.Marshal(policy.Log); if e!=nil {panic(e)}; fmt.Print("\\n",string(a))');
  return source;
}
