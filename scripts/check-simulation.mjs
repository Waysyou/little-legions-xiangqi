import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { UNITS, UNIT_KEYS, LEVELS, classicArmy, piece, armyCost, cellToWorld, MAX_UNITS, inGrid } from '../src/data.js';
import { Simulation, canPlace, occupancy, legalActions } from '../src/simulation.js';
let checks=0;
function check(v,message){assert.ok(v,message);checks++;}
function equal(a,b,message){assert.deepEqual(a,b,message);checks++;}
function token(kind,team,row,col,id=1){return {kind,team,row,col,id,alive:true,awake:true,move:null,hp:UNITS[kind].hp,maxHp:UNITS[kind].hp,...cellToWorld(row,col)};}
function actions(u,others=[]){return legalActions(u,occupancy([u,...others],u.id));}
const coords = moves => moves.map(m=>`${m.row},${m.col}`).sort();

const placement=canPlace([],'pawn','red',-7.2,0.4,'xiangqi',60);
check(placement.ok,'Valid pointer position snaps to a board intersection.');
equal([placement.x,placement.z],[-7.5,0],'Grid snapping uses the actual board lines.');
check(!canPlace([],'pawn','red',8,0,'xiangqi').ok,'Wrong half rejected.');
check(!canPlace([],'pawn','red',NaN,0,'xiangqi').ok,'NaN rejected.');
check(!canPlace([],'rook','red',-7.5,0,'xiangqi',60).ok,'Budget enforced.');
check(!canPlace([{...piece('pawn',3,4),team:'red'}],'knight','red',-7.2,0.2,'xiangqi').ok,'Same intersection rejected after snapping.');
check(!canPlace([{...piece('king',0,4),team:'red'}],'king','red',-17.5,0,'xiangqi').ok,'Only one general per team.');
check(!canPlace([],'pawn','red',-80,0,'xiangqi').ok,'Off-board rejected.');
const forty=Array.from({length:40},(_,i)=>({...piece('pawn',Math.floor(i/9),i%9),team:'red'}));
check(!canPlace(forty,'pawn','red',-2.5,20,'xiangqi').ok,'40-piece team cap enforced.');

const rook=token('rook','red',4,4);
check(actions(rook).moves.length===17,'Rook has the expected empty-board orthogonal destinations.');
let friend=token('pawn','red',4,5,2),enemy=token('pawn','blue',4,7,3);
check(actions(rook,[friend,enemy]).attacks.length===0,'Friendly screen blocks rook attacks.');
check(!actions(rook,[friend]).moves.some(m=>m.row===4&&m.col>4),'Rook cannot move through a blocker.');
equal(actions(rook,[enemy]).attacks.map(t=>t.id),[3],'Clear rook line can attack enemy.');
check(!actions(rook,[token('pawn','blue',5,5,3)]).attacks.length,'Rook cannot attack diagonally.');

const knight=token('knight','red',4,4);
equal(coords(actions(knight).moves),['2,3','2,5','3,2','3,6','5,2','5,6','6,3','6,5'],'Knight has eight correct L destinations.');
const leg=token('pawn','red',5,4,2);
check(actions(knight,[leg]).moves.length===6,'A blocked horse leg removes the two corresponding jumps.');
check(!actions(knight,[leg,token('pawn','blue',6,5,3)]).attacks.length,'Horse-leg blocking also prevents attack.');
equal(actions(knight,[token('pawn','blue',6,5,3)]).attacks.map(t=>t.id),[3],'Unblocked L attack is legal.');

const bishop=token('bishop','red',4,4),eye=token('pawn','red',5,5,2);
equal(coords(actions(bishop).moves),['2,2','2,6','6,2','6,6'],'Elephant follows two-step diagonals across the river.');
check(actions(bishop,[eye]).moves.length===3,'Occupied elephant eye blocks its diagonal.');
check(!actions(bishop,[eye,token('pawn','blue',6,6,3)]).attacks.length,'Elephant eye also blocks attacking.');
equal(coords(actions(token('advisor','red',4,4)).moves),['3,3','3,5','5,3','5,5'],'Advisor retains one-step diagonals outside the palace.');
equal(coords(actions(token('pawn','red',4,4)).moves),['3,4','4,3','4,5','5,4'],'Pawn may pursue in all four directions.');
equal(coords(actions(token('king','red',4,4)).moves),['3,4','4,3','4,5','5,4'],'Awake general takes one orthogonal step.');
check(!actions({...token('king','red',4,4),awake:false}).moves.length,'Dormant general has no active move.');

const cannon=token('cannon','red',4,4),far=token('rook','blue',4,8,4);
check(!actions(cannon,[far]).attacks.length,'Cannon cannot attack with zero screens.');
equal(actions(cannon,[friend,far]).attacks.map(t=>t.id),[4],'One friendly screen enables cannon attack.');
equal(actions(cannon,[{...friend,team:'blue'},far]).attacks.map(t=>t.id),[4],'Enemy can also serve as cannon screen.');
check(!actions(cannon,[friend,token('pawn','red',4,6,3),far]).attacks.length,'Two screens block cannon attack.');
check(!actions(cannon,[friend]).moves.some(m=>m.row===4&&m.col>4),'Cannon cannot jump a screen when moving.');
const travellingScreen={...friend,move:{path:[{row:4,col:6}]}};
equal(actions(cannon,[travellingScreen,far]).attacks.map(t=>t.id),[4],'A moving piece occupies reservations but counts as only one screen.');

function fixedDuel(kinds,positions) {
  const sim=new Simulation(kinds.map((kind,i)=>({...piece(kind,...positions[i]),team:i===0?'red':'blue'})));
  for(const unit of sim.units)unit.cooldown=10;
  return sim;
}
const delayed=fixedDuel(['pawn','rook'],[[4,4],[5,4]]);
delayed.attackUnit(delayed.units[0],delayed.units[1]);
equal(delayed.units[1].hp,225,'Starting an attack does not instantly deduct health.');
for(let i=0;i<4;i++)delayed.step();
equal(delayed.units[1].hp,225,'Health is unchanged during attack anticipation.');
for(let i=0;i<4;i++)delayed.step();
equal(delayed.units[1].hp,199,'Non-cannon attack deals exactly one hit after windup.');

const vulnerable=fixedDuel(['pawn','rook'],[[4,4],[5,4]]);
vulnerable.beginMove(vulnerable.units[1],{row:5,col:5,path:[{row:5,col:5}]});
check(legalActions(vulnerable.units[0],occupancy(vulnerable.units,vulnerable.units[0].id)).attacks.length===1,'Moving enemy can be targeted on its real logical square.');
vulnerable.attackUnit(vulnerable.units[0],vulnerable.units[1]);
for(let i=0;i<8;i++)vulnerable.step();
equal(vulnerable.units[1].hp,199,'Moving no longer makes a piece completely invulnerable.');

const escape=fixedDuel(['pawn','rook'],[[4,4],[5,4]]);
escape.beginMove(escape.units[1],{row:5,col:5,path:[{row:5,col:5}]});
escape.units[1].move.elapsed=escape.units[1].move.duration-0.01;
escape.attackUnit(escape.units[0],escape.units[1]);
for(let i=0;i<8;i++)escape.step();
equal(escape.units[1].hp,225,'An enemy which reaches another square before impact evades the committed strike.');
check(escape.actionLog.some(a=>a.type==='miss'),'A missed strike is recorded.');

const capture=fixedDuel(['rook','pawn'],[[4,4],[4,5]]);
capture.units[1].hp=30;capture.attackUnit(capture.units[0],capture.units[1]);
for(let i=0;i<8;i++)capture.step();
check(!capture.units[1].alive&&capture.units[0].move?.toCol===5,'A non-cannon piece advances into the defeated target square.');
const cooldown=capture.units[0].cooldown;
check(cooldown>0.7,'Advancing does not bypass the attack cooldown.');

const shot=new Simulation([{...piece('cannon',4,4),team:'red'},{...piece('king',4,5),team:'red'},{...piece('rook',4,8),team:'blue'}]);
for(const unit of shot.units)unit.cooldown=10;
shot.attackUnit(shot.units[0],shot.units[2]);
for(let i=0;i<6;i++)shot.step();
equal(shot.units[2].hp,225,'Cannon does not deal damage before its projectile arrives.');
for(let i=0;i<16;i++)shot.step();
equal(shot.units[2].hp,147,'Cannon applies exactly one hit on projectile impact.');

const blocked=fixedDuel(['rook','rook'],[[4,4],[4,8]]);
blocked.attackUnit(blocked.units[0],blocked.units[1]);
blocked.units.push({...token('pawn','red',4,6,3),cooldown:10,strike:null,attack:0,hit:0,deadTime:0});
for(let i=0;i<8;i++)blocked.step();
equal(blocked.units[1].hp,225,'An intervening blocker cancels a pending straight attack.');

const hold=new Simulation([{...piece('king',0,4),team:'red'},{...piece('pawn',3,0),team:'red'},{...piece('bishop',9,8),team:'blue'}]);
for(let i=0;i<15;i++)hold.step();
check(!hold.units[0].awake&&!hold.units[0].move,'Unhurt general with ally stays dormant.');
equal([hold.units[0].row,hold.units[0].col],[0,4],'Dormant general remains exactly on its initial intersection.');
check(!hold.actionLog.some(a=>a.id===hold.units[0].id&&['move','attack'].includes(a.type)),'Dormant general does not attack.');
hold.damage(hold.units[0],20,hold.units[2]);
check(hold.units[0].awake&&hold.units[0].wakeReason==='damage','Surviving damage permanently activates general.');
check(hold.units[0].hp===370,'Attack subtracts HP instead of instantly capturing.');
hold.units[0].hp=hold.units[0].maxHp;hold.step();check(hold.units[0].awake,'Healing does not reset activation.');
const alone=new Simulation([{...piece('king',0,4),team:'red'},{...piece('pawn',9,4),team:'blue'}]);alone.step();
check(alone.units[0].awake&&alone.units[0].wakeReason==='alone','Last surviving general activates without being hit.');
const finalAlly=new Simulation([{...piece('king',0,4),team:'red'},{...piece('pawn',3,0),team:'red'},{...piece('rook',9,8),team:'blue'}]);
finalAlly.damage(finalAlly.units[1],500,finalAlly.units[2]);finalAlly.step();check(finalAlly.units[0].awake&&finalAlly.units[0].wakeReason==='alone','Losing the final ally triggers activation.');
const allKill=new Simulation([{...piece('king',0,4),team:'red'},{...piece('pawn',3,0),team:'red'},{...piece('rook',9,8),team:'blue'}]);
allKill.damage(allKill.units[0],500,allKill.units[2]);allKill.step();check(!allKill.finished,'General death does not end the battle while allies survive.');
allKill.damage(allKill.units[1],500,allKill.units[2]);allKill.step();check(allKill.finished&&allKill.result.winner==='blue','Only full elimination produces a win.');

function battle(army,seed=107){
  const s=new Simulation(army,'xiangqi',seed);
  for(let tick=0;tick<3650&&!s.finished;tick++){
    s.step();
    if(tick%60===0){
      const occupied=new Set();
      for(const u of s.units){check([u.x,u.z,u.hp].every(Number.isFinite),'State remains finite.');if(!u.alive)continue;check(inGrid(u.row,u.col),'Live logical cell stays in bounds.');const k=`${u.row},${u.col}`;check(!occupied.has(k),'Live pieces never share a logical intersection.');occupied.add(k);}
    }
  }
  check(s.finished,'Battle safely terminates.');
  for(const a of s.actionLog.filter(a=>a.type==='move'||a.type==='attack')){
    const dr=Math.abs(a.to[0]-a.from[0]),dc=Math.abs(a.to[1]-a.from[1]);
    const shape=a.kind==='rook'||a.kind==='cannon'?(dr===0)!==(dc===0):a.kind==='knight'?(dr===2&&dc===1)||(dr===1&&dc===2):a.kind==='bishop'?dr===2&&dc===2:a.kind==='advisor'?dr===1&&dc===1:dr+dc===1;
    check(shape,'Every recorded movement and attack respects its chess-piece shape.');
  }
  return s;
}
const campaign=[];
for(let i=0;i<LEVELS.length;i++){
  const level=LEVELS[i],army=[];
  for(const team of ['red','blue'])for(const u of team==='red'?level.suggested:level.enemies){check(canPlace(army,u.kind,team,u.x,u.z,'xiangqi',team==='red'?level.budget:Infinity).ok,`Level ${i+1} deployment is legal.`);army.push({...u,team});}
  check(armyCost(level.suggested)<=level.budget,'Recommendation is within budget.');
  const results=[107,619,2026].map(seed=>battle(army,seed).result);
  check(results.some(r=>r.winner==='red'),`Level ${i+1} has a demonstrated winning recommendation.`);
  campaign.push({level:i+1,name:level.name,cost:armyCost(level.suggested),budget:level.budget,wins:results.filter(r=>r.winner==='red').length,results:results.map(r=>({winner:r.winner,time:+r.time.toFixed(2),survivors:r.counts.red,reason:r.reason}))});
}
for(const kind of UNIT_KEYS){const file=await readFile(new URL(`../public/models/${kind}.glb`,import.meta.url));check(file.readUInt32LE(0)===0x46546c67&&file.readUInt32LE(4)===2&&file.readUInt32LE(8)===file.length,`${kind} GLB is valid.`);}
const standard=[...classicArmy('red'),...classicArmy('blue')];const a=battle(standard,33),b=battle(standard,33);equal(a.result,b.result,'Seeded replay is deterministic.');
const impossible=battle([{...piece('bishop',0,0),team:'red'},{...piece('bishop',9,8),team:'blue'}]);check(impossible.result.winner==='draw'&&impossible.result.reason==='unreachable','Incompatible elephant parity safely produces a draw.');
const empty=battle([]);check(empty.result.winner==='draw','Empty battlefield safely draws.');
const large=[];for(const team of ['red','blue'])for(let i=0;i<40;i++)large.push({...piece(i===0?'king':i%5===0?'knight':i%7===0?'cannon':'pawn',Math.floor(i/9)+(team==='red'?0:5),i%9),team});
const stress=battle(large,79);
const report={checks,campaign,models:UNIT_KEYS.length,standard:{winner:a.result.winner,seconds:+a.time.toFixed(2)},stress:{units:80,seconds:+stress.time.toFixed(2),winner:stress.result.winner},deterministic:true,rules:['rook rays and blockers','horse leg','elephant eye','advisor diagonal','four-direction pawn','exactly one cannon screen','dormant general','damage activation','last-ally activation','full elimination victory','simultaneous grid reservations']};
await mkdir(new URL('../output/',import.meta.url),{recursive:true});await writeFile(new URL('../output/simulation-report.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({checks,models:report.models,campaign:campaign.map(l=>({level:l.level,wins:l.wins})),stress:report.stress}));
