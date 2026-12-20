// Exploratory tuning report. No win-rate targets gate the build.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {UNITS,piece,armyCost} from '../src/data.js';
import {Simulation,seededRandom} from '../src/simulation.js';

const scenarios=[
  {id:'equal-budget-pawns',name:'3马对9兵',red:['knight','knight','knight'],blue:Array(9).fill('pawn')},
  {id:'equal-budget-rook',name:'3马对1车2兵',red:['knight','knight','knight'],blue:['rook','pawn','pawn']},
  {id:'mixed-army',name:'2马3兵1士对1车1士2兵',red:['knight','knight','pawn','pawn','pawn','advisor'],blue:['rook','advisor','pawn','pawn']}
];
const variants=[
  {id:'baseline',stats:{hp:170,damage:42,cooldown:1.05,moveTime:0.6,windup:0.2}},
  {id:'agile',stats:{hp:190,damage:48,cooldown:0.95,moveTime:0.42,windup:0.2}},
  {id:'agile-strike',stats:{hp:190,damage:48,cooldown:0.95,moveTime:0.42,windup:0.12}},
  {id:'stronger-strike',stats:{hp:200,damage:50,cooldown:0.9,moveTime:0.42,windup:0.12}}
];
const original={...UNITS.knight};
const trials=[];
function layout(kinds,side,layoutIndex,seed){
  const rng=seededRandom(seed+layoutIndex*271),cells=[];
  if(layoutIndex===0)for(const row of [3,2,1])for(const col of [1,4,7,0,2,3,5,6,8])cells.push([row,col]);
  else if(layoutIndex===1)for(const row of [3,2,1])for(const col of [3,4,5,2,6,1,7,0,8])cells.push([row,col]);
  else{
    for(let row=1;row<=3;row++)for(let col=0;col<9;col++)cells.push([row,col]);
    for(let i=cells.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]];}
  }
  return kinds.map((kind,i)=>{const [row,col]=cells[i];return {...piece(kind,side==='red'?row:9-row,side==='red'?col:8-col),team:side};});
}
function run(army,seed){
  const sim=new Simulation(army,'xiangqi',seed),knights=sim.units.filter(u=>u.kind==='knight');
  let movingTicks=0,readyTicks=0;
  for(let tick=0;tick<3700&&!sim.finished;tick++){
    sim.step();
    for(const u of knights)if(u.alive){if(u.move)movingTicks++;else if(u.cooldown<=0&&!u.strike)readyTicks++;}
  }
  assert.ok(sim.finished,'Each measurement terminates.');
  assert.ok(sim.units.every(u=>[u.x,u.z,u.hp].every(Number.isFinite)),'Each measurement has finite states.');
  const ids=new Set(knights.map(u=>u.id));
  const attacks=sim.actionLog.filter(a=>a.type==='attack'&&ids.has(a.id)).length;
  const hits=sim.actionLog.filter(a=>a.type==='hit'&&ids.has(a.id)).length;
  return {winner:sim.result.winner,time:+sim.time.toFixed(2),reason:sim.result.reason,attacks,hits,
    damage:knights.reduce((n,u)=>n+u.damageDealt,0),kills:knights.reduce((n,u)=>n+u.kills,0),
    movingSeconds:+(movingTicks/30).toFixed(2),readySeconds:+(readyTicks/30).toFixed(2)};
}
try{
  for(const scenario of scenarios)assert.equal(armyCost(scenario.red.map(kind=>({kind}))),armyCost(scenario.blue.map(kind=>({kind}))),'Scenario budget must be equal.');
  for(const variant of variants){
    Object.assign(UNITS.knight,variant.stats);
    for(const scenario of scenarios)for(let layoutIndex=0;layoutIndex<4;layoutIndex++)for(let seedIndex=0;seedIndex<8;seedIndex++){
      const seed=107+seedIndex*313,army=[...layout(scenario.red,'red',layoutIndex,seed),...layout(scenario.blue,'blue',layoutIndex,seed)];
      for(const swap of [false,true]){
        const deployment=swap?army.map(u=>({...u,team:u.team==='red'?'blue':'red',x:-u.x,z:-u.z})):army;
        const knightTeam=swap?'blue':'red';
        const result=run(deployment,seed);
        trials.push({variant:variant.id,scenario:scenario.id,layout:layoutIndex,seed,knightTeam,...result,win:result.winner===knightTeam});
      }
    }
  }
}finally{Object.assign(UNITS.knight,original);}
const summaries=variants.map(v=>({variant:v.id,stats:v.stats,scenarios:scenarios.map(s=>{
  const rows=trials.filter(r=>r.variant===v.id&&r.scenario===s.id),n=rows.length;
  const sum=field=>rows.reduce((total,r)=>total+r[field],0),wins=rows.filter(r=>r.win).length,draws=rows.filter(r=>r.winner==='draw').length;
  return {id:s.id,name:s.name,budget:armyCost(s.red.map(kind=>({kind}))),n,wins,draws,winRate:+(wins/n*100).toFixed(1),
    meanTime:+(sum('time')/n).toFixed(2),attacks:sum('attacks'),hits:sum('hits'),hitRate:+(sum('hits')/Math.max(1,sum('attacks'))*100).toFixed(1),
    meanKnightDamage:+(sum('damage')/n).toFixed(1),meanKnightKills:+(sum('kills')/n).toFixed(2)};
})}));
const report={date:'2026-10-08',purpose:'Exploratory knight tuning',gate:false,targetStatus:'provisional',
  policy:'Shipped deterministic BFS automatic combat; no alternate bot policy or human-win-rate claim.',
  layoutCount:4,seedsPerLayout:8,colorMirrors:2,nPerScenario:64,summaries,trials};
await mkdir(new URL('../output/',import.meta.url),{recursive:true});
await writeFile(new URL('../output/knight-balance-report.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({nPerScenario:64,summaries}));
