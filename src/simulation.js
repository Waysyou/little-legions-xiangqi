import { UNITS, GRID, MAX_UNITS, cellToWorld, worldToCell, inGrid } from './data.js';

export function seededRandom(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const key = (r, c) => r * GRID.files + c;
const orthogonal = [[1,0],[-1,0],[0,1],[0,-1]];
const diagonal = [[1,1],[1,-1],[-1,1],[-1,-1]];

export function canPlace(army, kind, team, x, z, map, budget = Infinity) {
  if (!UNITS[kind] || !Number.isFinite(x) || !Number.isFinite(z) || !['red','blue'].includes(team)) return { ok: false, reason: '无效棋子或位置' };
  const { row, col } = worldToCell(x, z);
  if (!inGrid(row, col)) return { ok: false, reason: '请放在棋盘交叉点上' };
  if (team === 'red' ? row > 4 : row < 5) return { ok: false, reason: '请在己方河岸布阵' };
  const allies = army.filter(u => u.team === team);
  if (allies.length >= MAX_UNITS) return { ok: false, reason: '本方最多40枚棋子' };
  if (kind === 'king' && allies.some(u => u.kind === 'king')) return { ok: false, reason: '每方只能有一枚将或帅' };
  if (allies.reduce((s,u) => s + UNITS[u.kind].cost, 0) + UNITS[kind].cost > budget) return { ok: false, reason: '预算不足' };
  if (army.some(u => { const cell = worldToCell(u.x,u.z); return cell.row === row && cell.col === col; })) return { ok: false, reason: '这个交叉点已有棋子' };
  return { ok: true, row, col, ...cellToWorld(row,col) };
}

// Moving pieces reserve their departure, destination, and swept straight path.
// This prevents simultaneous orders from stacking pieces or crossing blockers.
export function occupancy(units, ignoreId = null) {
  const board = new Map();
  for (const u of units) {
    if (!u.alive || u.id === ignoreId) continue;
    board.set(key(u.row,u.col),u);
    if (u.move) for (const cell of u.move.path) board.set(key(cell.row,cell.col),u);
  }
  return board;
}

export function legalActions(u, board) {
  const moves = [], attacks = [];
  if (u.kind === 'king' && u.awake === false) return { moves, attacks };
  const at = (r,c) => board.get(key(r,c));
  // Reservations block routes, but only a piece's real logical square may be
  // targeted. A moving piece is vulnerable there until it reaches its next square.
  const targetable = (v,r,c) => v && v.team !== u.team && v.row === r && v.col === c;
  if (u.kind === 'rook' || u.kind === 'cannon') {
    for (const [dr,dc] of orthogonal) {
      let screen = null; const path = [];
      for (let n = 1; n < 10; n++) {
        const row = u.row + dr*n, col = u.col + dc*n;
        if (!inGrid(row,col)) break;
        const blocker = at(row,col);
        if (!screen && !blocker) {
          path.push({row,col}); moves.push({row,col,path:[...path]}); continue;
        }
        if (u.kind === 'rook') {
          if (targetable(blocker,row,col)) attacks.push(blocker);
          break;
        }
        if (!screen) { screen = blocker; continue; }
        if (!blocker || blocker.id === screen.id) continue;
        if (targetable(blocker,row,col)) attacks.push(blocker);
        break;
      }
    }
  } else {
    let offsets = orthogonal;
    if (u.kind === 'advisor') offsets = diagonal;
    if (u.kind === 'bishop') offsets = diagonal.map(([r,c]) => [r*2,c*2]);
    if (u.kind === 'knight') offsets = [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[-1,2],[1,-2],[-1,-2]];
    for (const [dr,dc] of offsets) {
      const row = u.row+dr, col = u.col+dc;
      if (!inGrid(row,col)) continue;
      if (u.kind === 'bishop' && at(u.row+dr/2,u.col+dc/2)) continue;
      if (u.kind === 'knight') {
        const legR = Math.abs(dr)===2 ? Math.sign(dr) : 0, legC = Math.abs(dc)===2 ? Math.sign(dc) : 0;
        if (at(u.row+legR,u.col+legC)) continue;
      }
      const blocker = at(row,col);
      if (!blocker) moves.push({row,col,path:[{row,col}]});
      else if (targetable(blocker,row,col)) attacks.push(blocker);
    }
  }
  return {moves,attacks};
}

export class Simulation {
  constructor(army, map='xiangqi', seed=1) {
    this.random=seededRandom(seed); this.map=map; this.time=0;
    this.units=army.map((u,i)=>{
      const cell=worldToCell(u.x,u.z), d=UNITS[u.kind];
      const position=cellToWorld(cell.row,cell.col);
      return {...u,id:i+1,...cell,...position,prevX:position.x,prevZ:position.z,prevMotion:0,prevAttack:0,prevDeadTime:0,hp:d.hp,maxHp:d.hp,alive:true,awake:u.kind!=='king',wakeReason:null,move:null,strike:null,vx:0,vz:0,cooldown:0.05+this.random()*0.24,attack:0,hit:0,kills:0,damageDealt:0,deadTime:0,angle:0,phase:this.random()*6.28,target:null};
    });
    this.events=[]; this.projectiles=[]; this.projectileId=0; this.finished=false; this.result=null; this.lastAction=0;
    this.initial={red:this.units.filter(u=>u.team==='red').length,blue:this.units.filter(u=>u.team==='blue').length};
    this.actionLog=[];
  }
  counts() { return {red:this.units.filter(u=>u.alive&&u.team==='red').length,blue:this.units.filter(u=>u.alive&&u.team==='blue').length}; }
  record(action) { if (this.actionLog.length<3000) this.actionLog.push({...action,time:+this.time.toFixed(3)}); }
  awaken(u,reason) {
    if (u.kind!=='king'||u.awake||!u.alive) return;
    u.awake=true; u.wakeReason=reason; u.cooldown=Math.min(u.cooldown,0.12);
    this.lastAction=this.time; this.events.push({type:'awake',x:u.x,z:u.z,team:u.team,kind:u.kind,reason});
    this.record({type:'awake',id:u.id,team:u.team,reason});
  }
  damage(victim,amount,attacker) {
    if (!victim.alive) return;
    const dealt=Math.min(victim.hp,amount); victim.hp-=dealt; victim.hit=0.24;
    if(attacker) attacker.damageDealt+=dealt;
    this.lastAction=this.time;
    this.events.push({type:'hit',x:victim.x,z:victim.z,team:victim.team,amount:dealt});
    if(victim.hp<=0) {
      victim.hp=0;victim.alive=false;victim.move=null;victim.vx=victim.vz=0;
      if(attacker)attacker.kills++;
      this.events.push({type:'death',x:victim.x,z:victim.z,team:victim.team,kind:victim.kind});
    } else this.awaken(victim,'damage');
  }
  targetScore(target) { return UNITS[target.kind].cost*0.018 + (1-target.hp/target.maxHp)*8 + (target.kind==='king'?2:0); }
  attackUnit(u,target) {
    const d=UNITS[u.kind];u.attack=0.4;u.target=target.id;u.cooldown=d.cooldown*(0.96+this.random()*0.08);
    const distance=Math.hypot(target.x-u.x,target.z-u.z)||1;u.attackX=(target.x-u.x)/distance;u.attackZ=(target.z-u.z)/distance;
    this.record({type:'attack',kind:u.kind,id:u.id,target:target.id,from:[u.row,u.col],to:[target.row,target.col]});
    const duration=u.kind==='cannon'?Math.min(0.75,0.42+distance*0.004):0.2;
    const shot={attacker:u.id,target:target.id,row:target.row,col:target.col,damage:d.damage,elapsed:0,duration};
    this.events.push({type:'attack',fromX:u.x,fromZ:u.z,...cellToWorld(target.row,target.col),team:u.team,kind:u.kind,duration});
    if(u.kind==='cannon') {
      const to=cellToWorld(target.row,target.col);
      this.projectiles.push({...shot,id:++this.projectileId,type:'cannon',bornAt:this.time,fromX:u.x,fromZ:u.z,toX:to.x,toZ:to.z,x:u.x,z:u.z,y:1.2,prevX:u.x,prevZ:u.z,prevY:1.2,team:u.team});
    } else u.strike=shot;
  }
  resolveAttack(shot) {
    const attacker=this.units.find(u=>u.id===shot.attacker),target=this.units.find(u=>u.id===shot.target);
    // A shot is committed to a square. A completed escape or a newly blocked
    // line cancels it, rather than damaging an unrelated square or homing.
    const valid=attacker&&target?.alive&&target.row===shot.row&&target.col===shot.col&&
      legalActions(attacker,occupancy(this.units,attacker.id)).attacks.some(v=>v.id===target.id);
    if(!valid) {
      const point=cellToWorld(shot.row,shot.col);
      this.events.push({type:'miss',...point,team:attacker?.team});
      this.record({type:'miss',id:shot.attacker,target:shot.target});
      return;
    }
    this.damage(target,shot.damage,attacker);
    this.record({type:'hit',id:attacker.id,target:target.id,damage:shot.damage});
    // Non-cannon pieces advance into a defeated enemy's square if the route
    // remains clear. Never replace another piece or bypass horse-leg/eye rules.
    if(!target.alive&&attacker.alive&&!attacker.move&&attacker.kind!=='cannon') {
      const move=legalActions(attacker,occupancy(this.units,attacker.id)).moves.find(m=>m.row===shot.row&&m.col===shot.col);
      if(move)this.beginMove(attacker,move);
    }
  }
  planMove(u,board) {
    // Breadth-first search over the piece's actual legal moves. The first
    // reachable firing/attack position wins, rather than sliding toward a foe.
    const queue=[{row:u.row,col:u.col,first:null,depth:0}], seen=new Set([key(u.row,u.col)]);
    let head=0,best=null,bestScore=-Infinity,goalDepth=Infinity;
    while(head<queue.length) {
      const node=queue[head++]; if(node.depth>goalDepth)break;
      const options=legalActions({...u,row:node.row,col:node.col},board);
      if(node.first&&options.attacks.length) {
        const score=Math.max(...options.attacks.map(t=>this.targetScore(t)));
        if(score>bestScore){best=node.first;bestScore=score;goalDepth=node.depth;}
        continue;
      }
      if(node.depth>=goalDepth)continue;
      for(const move of options.moves) {
        const cell=key(move.row,move.col);if(seen.has(cell))continue;seen.add(cell);
        queue.push({row:move.row,col:move.col,first:node.first||move,depth:node.depth+1});
      }
    }
    return best;
  }
  beginMove(u,destination) {
    const to=cellToWorld(destination.row,destination.col),length=Math.hypot(destination.row-u.row,destination.col-u.col);
    const duration=UNITS[u.kind].moveTime+Math.max(0,length-1)*0.055;
    u.move={fromRow:u.row,fromCol:u.col,toRow:destination.row,toCol:destination.col,fromX:u.x,fromZ:u.z,toX:to.x,toZ:to.z,duration,elapsed:0,path:destination.path};
    this.record({type:'move',kind:u.kind,id:u.id,from:[u.row,u.col],to:[destination.row,destination.col]});
    this.lastAction=this.time;
  }
  finish(winner,reason=null) {
    this.finished=true;
    const mvp=this.units.filter(u=>u.team==='red').sort((a,b)=>b.damageDealt-a.damageDealt)[0];
    this.result={winner,time:this.time,counts:this.counts(),initial:this.initial,timedOut:reason==='timeout',reason,mvp:mvp?{kind:mvp.kind,kills:mvp.kills,damage:Math.round(mvp.damageDealt)}:null,damage:{red:Math.round(this.units.filter(u=>u.team==='red').reduce((s,u)=>s+u.damageDealt,0)),blue:Math.round(this.units.filter(u=>u.team==='blue').reduce((s,u)=>s+u.damageDealt,0))}};
  }
  step(dt=1/30) {
    if(this.finished)return;
    this.events=[];this.time+=dt;
    for(const u of this.units) {
      u.prevX=u.x;u.prevZ=u.z;u.prevMotion=u.move?Math.min(1,u.move.elapsed/u.move.duration):0;u.prevAttack=u.attack;u.prevDeadTime=u.deadTime;
      u.attack=Math.max(0,u.attack-dt);u.hit=Math.max(0,u.hit-dt);
      if(!u.alive){u.deadTime+=dt;continue;}
      u.cooldown=Math.max(0,u.cooldown-dt);
      if(u.move) {
        const m=u.move;m.elapsed+=dt;
        const t=Math.min(1,m.elapsed/m.duration),s=t*t*(3-2*t),oldX=u.x,oldZ=u.z;
        u.x=m.fromX+(m.toX-m.fromX)*s;u.z=m.fromZ+(m.toZ-m.fromZ)*s;
        u.vx=(u.x-oldX)/dt;u.vz=(u.z-oldZ)/dt;
        if(t>=1){u.row=m.toRow;u.col=m.toCol;u.x=m.toX;u.z=m.toZ;u.move=null;u.vx=u.vz=0;u.cooldown=Math.max(u.cooldown,0.1+this.random()*0.1);}
      }
    }
    for(const u of this.units)if(u.strike) {
      u.strike.elapsed+=dt;
      if(u.strike.elapsed>=u.strike.duration){const shot=u.strike;u.strike=null;if(u.alive)this.resolveAttack(shot);}
    }
    const counts=this.counts();
    for(const u of this.units)if(u.alive&&u.kind==='king'&&counts[u.team]===1)this.awaken(u,'alone');
    // Rotate initiative so array insertion order is not always the first side.
    const start=Math.floor(this.time*30)%Math.max(1,this.units.length);
    for(let n=0;n<this.units.length;n++) {
      const u=this.units[(start+n)%this.units.length];
      if(!u.alive||u.move||u.strike||u.cooldown>0||!u.awake)continue;
      const board=occupancy(this.units,u.id),actions=legalActions(u,board);
      if(actions.attacks.length) {
        const target=actions.attacks.sort((a,b)=>this.targetScore(b)-this.targetScore(a))[0];this.attackUnit(u,target);
      } else {
        const move=this.planMove(u,board);
        if(move)this.beginMove(u,move);else u.cooldown=0.35;
      }
    }
    const active=[];
    for(const p of this.projectiles){
      if(p.bornAt===this.time){active.push(p);continue;}
      p.prevX=p.x;p.prevZ=p.z;p.prevY=p.y;p.elapsed+=dt;
      const t=Math.min(1,p.elapsed/p.duration);p.x=p.fromX+(p.toX-p.fromX)*t;p.z=p.fromZ+(p.toZ-p.fromZ)*t;p.y=1.2+Math.sin(t*Math.PI)*5;
      if(t<1)active.push(p);
      else{this.resolveAttack(p);this.events.push({type:'impact',x:p.toX,z:p.toZ,team:p.team,kind:'cannon',radius:1.2});}
    }
    this.projectiles=active;
    const remaining=this.counts();
    if(!remaining.red||!remaining.blue)this.finish(!remaining.red&&!remaining.blue?'draw':!remaining.red?'blue':'red');
    else if(this.time>=120)this.finish('draw','timeout');
    else if(this.time-this.lastAction>8&&!this.units.some(u=>u.move))this.finish('draw','unreachable');
  }
}
