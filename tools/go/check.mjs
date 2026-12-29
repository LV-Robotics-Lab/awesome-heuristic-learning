import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from "node:fs";
import {limit,lines,start,step,vertex,area,pass} from '../../docs/lab/go/engine.js';

// Independent reference obtained by sending alternating genmove B and
// genmove W commands to the author's 6.2 starter through the original GTP loop.
const openings=[
  'D4 Q4 Q16 C16 D14 D15 C15 C14 D16 E15 C13 D13 D12 E14 C12 E16 D17 C17 E17 B15 E13 D14 E12 F17',
  'D4 Q16 Q4 D16 C14 C15 D15 D14 C16 E15 D17 C17 E16 D15 E17 C13 D13 D12 E13 C12 B16 B14 G16 F16',
  'D16 D4 Q16 Q4 Q7 Q6 R6 Q5 R7 R5 R8 Q10 Q9 R9 R10 R11 Q11 P10 R12 Q12 Q13 P11 R13 S10',
  'Q4 C16 Q16 D3 G3 F3 F4 E3 G4 H3 H4 J3 K4 J4 L3 K3 L4 C4 D6 D5 C5 C6 C7 D7',
];
// Each digest covers the chosen point, area margin, pass count and all 362
// root weights on every turn. Passing is represented by point 361.
const references=[
  [
    368,
    -32.5,
    "e37b714d9c5a57a76925a9c92b201777f32add2c1bbad0f4e0e5795d4c0eac36"
  ],
  [
    377,
    40.5,
    "ee679d2705831b530d05a8f3bf75f193f2212210026e82ff72701109865abc1d"
  ],
  [
    365,
    29.5,
    "419f2bf736e6420336b0f5b8af0bce97a1cb296c4d09319e97a82c687272357e"
  ],
  [
    397,
    -32.5,
    "fabb00cca2db9dced96fa9d2d173594a92d252fe047c37916a811906e7102ea8"
  ]
];
const full=process.argv[2]?readFileSync(process.argv[2],'utf8').trim().split('\n').map(l=>l.split(' ').map(Number)):null;
const weights=[];let turns=0;
for(let seed=1;seed<=4;seed++){
  const s=start(seed);
  const refs=[],game=[];
  const [length,margin,digest]=references[seed-1];
  for(let i=0;i<limit&&!s.result;i++){
    const trace=[...step(s)];
    assert.deepEqual(trace.map(x=>x.line),lines.map((_,k)=>k).filter(k=>k!==9||s.choice!==pass));
    assert.equal(s.counts.length,362);
    assert.equal(s.choice,s.counts.indexOf(Math.max(...s.counts)));
    const {move,side,top,legal}=s.decision;
    assert.equal(move,i+1);
    assert.equal(side,i%2+1);
    assert.equal(legal,Number(trace[2].value));
    if(s.choice===pass)assert(s.decision.stop);
    else {
      assert.equal(top[0].point,vertex(s.choice));
      assert.equal(top[0].weight,s.counts[s.choice]);
    }
    for(const [j,row] of top.entries()){
      if(j)assert.ok(top[j-1].weight>=row.weight);
      assert.ok(Math.abs(row.base+row.tactics+row.noise-row.score)<1e-8);
      assert.ok(row.noise>=0&&row.noise<=.450001);
    }
    if(seed===1&&move===24){
      assert.equal(legal,340);
      assert.equal(s.rank.length,4);
      assert.deepEqual(top.map(row=>[row.point,row.weight]),
        [['F17',3066],['D11',2386],['H17',1739],['D9',1686]]);
      assert.equal(top[0].base,top[1].base);
      assert.equal(top[0].tactics.toFixed(3),'1.208');
      assert.equal(top[0].noise.toFixed(3),'0.012');
    }
    if(i<24)refs.push(s.counts.slice(0,361));
    const row=[s.choice,area(s.board).margin,s.passes,...s.counts];
    if(full)assert.deepEqual([seed,i+1,...row],full[turns]);
    game.push(row);turns++;
  }
  assert.equal(s.moves.slice(0,24).map(vertex).join(' '),openings[seed-1]);
  assert.deepEqual(step(s).next(),{done:true,value:true});
  assert.equal(s.passes,2);assert.equal(s.moves.length,length);
  assert.equal(s.result.margin,margin);
  assert.equal(createHash('sha256').update(JSON.stringify(game)).digest('hex'),digest);
  weights.push(refs);
}
const actual=createHash('sha256').update(JSON.stringify(weights)).digest('hex');
assert.equal(actual,'74f9f1c4193ea872163b5f2ab1811b30cbe0f072fea635f501ca99914858ccb3');
if(full)assert.equal(turns,full.length);
console.log('Go 6.2 matched',turns,'moves, pass counts and scores,',turns*362,'root weights.');
