import './style.css';
import { UNITS, UNIT_KEYS, TEAM, MAPS, LEVELS, MAX_UNITS, armyCost, classicArmy, worldToCell, cellToWorld } from './data.js';
import { Simulation, canPlace, seededRandom } from './simulation.js';
import { BattleRenderer } from './renderer.js';
import { GameAudio } from './audio.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s);
const STORE = 'little-legions-xiangqi-v2';
const state = { phase: 'loading', mode: 'campaign', level: 0, map: 'xiangqi', kind: 'pawn', team: 'red', army: [], history: [], sim: null, paused: false, speed: 1, seed: 107, serial: 1, sandboxBudget: 4000, modal: null, selectedUnit: null, follow: false, stars: Array(8).fill(0), armies: {}, sandbox: null, settings: { audio: true, low: false } };
try {
  const data = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (data && data.version === 2) {
    if (Array.isArray(data.stars)) state.stars = LEVELS.map((_, i) => Math.min(3, Math.max(0, Number(data.stars[i]) || 0)));
    state.settings.audio = data.settings?.audio !== false; state.settings.low = !!data.settings?.low;
    state.armies = data.armies && typeof data.armies === 'object' ? data.armies : {};
    state.sandbox = data.sandbox || null;
  }
} catch { /* Corrupt or unavailable storage starts a clean game. */ }
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ version: 2, stars: state.stars, settings: state.settings, armies: state.armies, sandbox: state.sandbox })); }
  catch { toast('浏览器未允许存档；本次游戏仍可正常进行。'); }
}
function stashArmy() {
  const red = state.army.filter(u => u.team === 'red').map(({ kind, x, z }) => ({ kind, x, z }));
  if (state.mode === 'campaign') state.armies[state.level] = red;
  else state.sandbox = { map: state.map, budget: state.sandboxBudget, army: state.army.map(({ kind, team, x, z }) => ({ kind, team, x, z })) };
  save();
}
function pieceName(kind,team=state.team) { return UNITS[kind].glyph[team]; }
function portrait(kind,team=state.team) { return portraits[`${kind}:${team}`] || portraits[kind]; }
const audio = new GameAudio(state.settings.audio);
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
const app = $('#app');
app.innerHTML = `
  <div id="world"></div>
  <div id="loading"><div class="loading-emblem">${icon('flag')}</div><span class="eyebrow">LITTLE LEGIONS</span><h1>小小军团</h1><p id="loading-text">正在准备你的微缩战场…</p><div class="loading-track"><i id="loading-fill"></i></div></div>
  <header class="brand"><div class="brand-mark">${icon('flag')}</div><div><h1>小小军团</h1><span>LITTLE LEGIONS · 象棋战争</span></div><span class="version">2.1</span></header>
  <nav class="mode-switch" aria-label="游戏模式"><button id="campaign-mode" class="active">战役</button><button id="sandbox-mode">沙盒</button></nav>
  <div class="top-tools"><button id="sound" class="icon-button" title="切换音效" aria-label="切换音效">${icon('volume')}</button><button id="settings" class="icon-button" title="设置" aria-label="设置">${icon('settings')}</button><button id="help" class="icon-button" title="怎么玩" aria-label="怎么玩">${icon('help')}</button></div>
  <aside id="roster" class="roster panel"><div class="roster-heading"><span class="eyebrow">YOUR CHESS ARMY</span><div><h2>召集你的棋军</h2><span class="tiny-tag">7 类棋子</span></div></div><div id="unit-cards" class="unit-cards"></div><div id="unit-detail" class="unit-detail"></div><div class="roster-footer"><span>${icon('coin')} 棋路决定机会，阻挡改变战局。</span></div></aside>
  <button id="roster-toggle" class="mobile-roster-toggle">${icon('sword')} 选择棋子</button>
  <aside id="mission" class="mission panel"></aside>
  <div id="scoreboard" class="scoreboard" hidden><div class="team-score red"><span>红方</span><strong id="red-count">0</strong></div><div class="score-center"><span id="battle-clock">00:00</span><div id="battle-status">自动交战</div></div><div class="team-score blue"><strong id="blue-count">0</strong><span>黑方</span></div><div class="army-balance"><i id="army-balance-fill"></i></div></div>
  <div id="field-labels" class="field-labels"><span class="red-label">红方 · 楚河岸</span><span class="blue-label">黑方 · 汉界岸</span></div>
  <div class="camera-tools"><button id="camera-reset" class="icon-button" title="重置视角 · C" aria-label="重置视角">${icon('camera')}</button><button id="camera-top" class="icon-button" title="俯视视角 · V" aria-label="俯视视角">${icon('top')}</button></div>
  <div id="placement-tip" class="placement-tip"><span class="tip-dot"></span><span id="placement-tip-text">点交叉点布阵 · 右键移除 · 拖动旋转 · 滚轮缩放</span></div>
  <div id="deployment-bar" class="deployment-bar panel"><div id="team-picker" class="team-picker" hidden><button data-team="red" class="active">红方</button><button data-team="blue">黑方</button></div><div class="deployment-budget"><span id="budget-label">剩余预算</span><strong id="budget-value">600</strong><small id="army-count">0 / 40 棋子</small></div><div class="deployment-actions"><button id="undo" class="quiet-button" title="撤销 · Ctrl+Z" aria-label="撤销">${icon('undo')}</button><button id="clear" class="quiet-button" title="清空本方" aria-label="清空本方">${icon('trash')}</button><button id="start" class="primary-button">${icon('play')} <span>开始战斗</span></button></div></div>
  <div id="battle-controls" class="battle-controls panel" hidden><button id="pause" class="quiet-button">${icon('pause')} <span>暂停</span></button><div class="speed-switch">${[0.5, 1, 2, 4].map(s => `<button data-speed="${s}" class="${s === 1 ? 'active' : ''}">${s}×</button>`).join('')}</div><button id="return-deploy" class="quiet-button">${icon('undo')} 布阵</button></div>
  <div id="royal-status" class="royal-status panel" hidden></div>
  <div id="inspect" class="inspect panel" hidden></div>
  <div id="toast" role="status" aria-live="polite"></div>
  <div id="countdown" hidden></div>
  <div id="modal-backdrop" hidden><section id="modal" class="modal" role="dialog" aria-modal="true" aria-label="游戏面板"></section></div>
`;
let view, portraits = {}, raf, lastTime = performance.now(), accumulator = 0, visualTime = 0, countdown = 0, resultDelay = 0, toastTimer, hover = null, pointerStart = null, brushLast = 0, lastHud = -1;
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2500); }
function budget(team = state.team) { return state.mode === 'campaign' ? team === 'red' ? LEVELS[state.level].budget : Infinity : state.sandboxBudget; }
function validArmy(raw, team, map, limit) {
  const result = [];
  if (!Array.isArray(raw)) return result;
  for (const entry of raw.slice(0, 80)) {
    const t = team || entry.team;
    if (!['red', 'blue'].includes(t) || !UNITS[entry.kind]) continue;
    const x = Number(entry.x), z = Number(entry.z);
    const placement = canPlace(result, entry.kind, t, x, z, map, limit);
    if (placement.ok) result.push({ kind: entry.kind, team: t, x: placement.x, z: placement.z, id: state.serial++ });
  }
  return result;
}
function showModal(html, name) {
  state.modal = name; $('#modal').innerHTML = html; $('#modal-backdrop').hidden = false; view.controls.enabled = false;
  requestAnimationFrame(() => $('#modal').querySelector('button')?.focus());
}
function closeModal() { state.modal = null; $('#modal-backdrop').hidden = true; view.controls.enabled = true; }
function refreshArmy() { view.setArmy(state.army); updateHud(); stashArmy(); }
function setPhase(phase) {
  state.phase = phase; document.body.dataset.phase = phase;
  const preparing = phase === 'deploy';
  $('#roster').hidden = !preparing; $('#mission').hidden = !preparing; $('#field-labels').hidden = !preparing;
  $('#deployment-bar').hidden = !preparing; $('#placement-tip').hidden = !preparing; $('#roster-toggle').hidden = !preparing;
  $('#battle-controls').hidden = preparing; $('#scoreboard').hidden = preparing;
  $('#campaign-mode').disabled = !preparing; $('#sandbox-mode').disabled = !preparing;
  $('.mode-switch').hidden = !preparing;
  $('#royal-status').hidden = preparing;
  $('#inspect').hidden = true; state.selectedUnit = null; state.follow = false;
  view.setGhost(null);
}
function loadLevel(index) {
  closeModal();
  state.mode = 'campaign'; state.level = index; state.map = LEVELS[index].map; state.team = 'red'; state.sim = null; state.history = []; state.paused = false;
  const level = LEVELS[index];
  state.army = [...validArmy(state.armies[index] ?? level.suggested, 'red', level.map, level.budget), ...validArmy(level.enemies, 'blue', level.map, Infinity)];
  view.setMap(state.map); setPhase('deploy'); refreshArmy(); renderMission(); updateModes();
}
function loadSandbox() {
  closeModal(); state.mode = 'sandbox'; state.team = 'red'; state.sim = null; state.history = []; state.paused = false;
  const saved = state.sandbox;
  state.map = MAPS[saved?.map] ? saved.map : 'xiangqi'; state.sandboxBudget = [1500, 4000, 8000, 999999].includes(saved?.budget) ? saved.budget : 4000;
  state.army = saved ? validArmy(saved.army, null, state.map, state.sandboxBudget) : [];
  view.setMap(state.map); setPhase('deploy');
  if (!saved) randomArmies(false);
  refreshArmy(); renderMission(); updateModes();
}
function updateModes() {
  $('#campaign-mode').classList.toggle('active', state.mode === 'campaign'); $('#sandbox-mode').classList.toggle('active', state.mode === 'sandbox');
  $('#team-picker').hidden = state.mode !== 'sandbox';
  for (const b of document.querySelectorAll('[data-team]')) b.classList.toggle('active', b.dataset.team === state.team);
  renderRoster();
  updateHud();
}
function renderRoster() {
  $('#unit-cards').innerHTML = UNIT_KEYS.map((kind, i) => `<button class="unit-card ${kind === state.kind ? 'selected' : ''}" data-kind="${kind}" title="${UNITS[kind].detail}"><span class="unit-hotkey">${i + 1}</span><img src="${portrait(kind)}" alt="${pieceName(kind)}三维模型" draggable="false"/><div class="unit-card-bottom"><span>${pieceName(kind)}</span><b>${UNITS[kind].cost || '主帅'}</b></div></button>`).join('');
  for (const b of document.querySelectorAll('[data-kind]')) b.addEventListener('click', () => selectKind(b.dataset.kind));
  selectKind(state.kind, false);
}
function selectKind(kind, sound = true) {
  state.kind = kind; if (sound) audio.play('click');
  for (const b of document.querySelectorAll('[data-kind]')) b.classList.toggle('selected', b.dataset.kind === kind);
  const d = UNITS[kind];
  $('#unit-detail').innerHTML = `<div class="detail-title">${icon(d.icon)}<strong>${pieceName(kind)}</strong><span>${d.tag}</span></div><p>${d.detail}</p><div class="unit-stats"><span>生命<b>${d.hp}</b></span><span>伤害<b>${d.damage}</b></span><span>攻速<b>${d.cooldown}s</b></span></div>`;
  if (hover && state.phase === 'deploy') showGhost(hover);
}
function renderMission() {
  if (state.mode === 'campaign') {
    const l = LEVELS[state.level], stars = state.stars[state.level];
    $('#mission').innerHTML = `<div class="mission-top"><span class="eyebrow">CAMPAIGN / ${String(state.level + 1).padStart(2, '0')}</span><button id="level-list" class="text-button">关卡 ${icon('arrow')}</button></div><h2>${l.name}</h2><p class="mission-subtitle">${l.subtitle}</p><div class="mission-map">${icon('top')} ${MAPS[l.map].name}<span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></div><div class="mission-hint"><span>战术手记</span><p>${l.hint}</p></div><button id="suggested" class="secondary-button">${icon('sword')} 装填建议阵容</button><div class="enemy-summary">敌方 ${state.army.filter(u => u.team === 'blue').length} 枚棋子 · 全歼才能获胜</div>`;
    $('#level-list').onclick = showLevels;
    $('#suggested').onclick = () => { pushHistory(); state.army = [...state.army.filter(u => u.team === 'blue'), ...validArmy(l.suggested, 'red', l.map, l.budget)]; refreshArmy(); toast('建议阵容已就位，你可以继续调整。'); };
  } else {
    $('#mission').innerHTML = `<div class="mission-top"><span class="eyebrow">SANDBOX / YOUR RULES</span><span class="tiny-tag">自由实验</span></div><h2>七种棋路，自动交战。</h2><p class="mission-subtitle">点击交叉点布阵。保留走法与阻挡，全盘追击、全歼获胜。</p><div class="mission-map">${icon('top')} 楚河汉界 · 象棋棋盘</div><label class="form-label">每方预算<select id="sandbox-budget">${[[1500, '1,500 · 小队'], [4000, '4,000 · 军团'], [8000, '8,000 · 大战'], [999999, '不限预算 · 每方最多40枚']].map(([v, n]) => `<option value="${v}" ${v === state.sandboxBudget ? 'selected' : ''}>${n}</option>`).join('')}</select></label><div class="sandbox-actions"><button id="classic-armies" class="secondary-button">${icon('top')} 标准开局</button><button id="random-armies" class="secondary-button">${icon('shuffle')} 随机对阵</button><button id="save-army" class="secondary-button">${icon('save')} 保存布阵</button></div><div id="sandbox-summary" class="sandbox-summary"></div>`;
    $('#sandbox-budget').onchange = e => { state.sandboxBudget = Number(e.target.value); state.army = validArmy(state.army, null, state.map, state.sandboxBudget); refreshArmy(); };
    $('#classic-armies').onclick = () => { pushHistory();state.army=validArmy([...classicArmy('red'),...classicArmy('blue')],null,state.map,state.sandboxBudget);refreshArmy();toast('双方已按标准象棋开局就位。'); };
    $('#random-armies').onclick = () => randomArmies(true);
    $('#save-army').onclick = () => { stashArmy(); toast('双方阵容已保存，重新打开游戏后仍可继续。'); };
  }
  updateHud();
}
function updateHud() {
  const army = state.army.filter(u => u.team === state.team), spent = armyCost(army), remaining = budget() - spent;
  $('#budget-value').textContent = budget() > 100000 ? '∞' : remaining.toLocaleString();
  $('#army-count').textContent = `${army.length} / ${MAX_UNITS} 棋子`;
  $('#budget-label').textContent = state.mode === 'sandbox' ? `${TEAM[state.team].name} · 剩余预算` : '剩余预算';
  $('#undo').disabled = !state.history.length; $('#clear').disabled = !army.length;
  const red = state.army.filter(u => u.team === 'red').length, blue = state.army.filter(u => u.team === 'blue').length;
  $('#start').disabled = !red || !blue;
  for (const b of document.querySelectorAll('[data-kind]')) { b.classList.toggle('unaffordable', UNITS[b.dataset.kind].cost > remaining || army.length >= MAX_UNITS || (b.dataset.kind === 'king' && army.some(u=>u.kind==='king'))); }
  if ($('#classic-armies')) $('#classic-armies').disabled = state.sandboxBudget < armyCost(classicArmy('red'));
  if ($('#sandbox-summary')) $('#sandbox-summary').innerHTML = `<span class="red-text">红方 ${red} 枚 · ${armyCost(state.army.filter(u => u.team === 'red'))}</span><span class="blue-text">黑方 ${blue} 枚 · ${armyCost(state.army.filter(u => u.team === 'blue'))}</span>`;
}
function pushHistory() { state.history.push(state.army.map(u => ({ ...u }))); if (state.history.length > 50) state.history.shift(); }
function undo() { if (state.phase !== 'deploy' || !state.history.length) return; state.army = state.history.pop(); refreshArmy(); audio.play('click'); }
function place(point, quiet = false) {
  if (state.phase !== 'deploy' || state.modal) return false;
  const check = canPlace(state.army, state.kind, state.team, point.x, point.z, state.map, budget());
  if (!check.ok) { if (!quiet) toast(check.reason); return false; }
  pushHistory(); state.army.push({ kind: state.kind, team: state.team, x: check.x, z: check.z, id: state.serial++ }); refreshArmy(); audio.play('place'); return true;
}
function removeAt(point) {
  const nearest = state.army.filter(u => u.team === state.team).sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0];
  if (nearest && Math.hypot(nearest.x - point.x, nearest.z - point.z) < UNITS[nearest.kind].radius + 1) { pushHistory(); state.army = state.army.filter(u => u.id !== nearest.id); refreshArmy(); audio.play('click'); }
}
function showGhost(point) {
  const check = canPlace(state.army, state.kind, state.team, point.x, point.z, state.map, budget());
  const cell = worldToCell(point.x,point.z);
  view.setGhost(state.kind, state.team, cellToWorld(cell.row,cell.col), check.ok);
}
function randomArmies(withHistory) {
  if (withHistory) pushHistory();
  state.army = [];
  const rng = seededRandom(++state.seed * 7919);
  for (const team of ['red', 'blue']) {
    const king = { kind:'king',team,...cellToWorld(team==='red'?0:9,4),id:state.serial++ };state.army.push(king);
    const pool = ['pawn','pawn','pawn','advisor','bishop','knight','cannon','rook'];
    for (let i=0;i<160;i++) {
      const kind=pool[Math.floor(rng()*pool.length)],row=Math.floor(rng()*5)+(team==='red'?0:5),col=Math.floor(rng()*9);
      const point=cellToWorld(row,col),placement=canPlace(state.army,kind,team,point.x,point.z,state.map,state.sandboxBudget);
      if(placement.ok)state.army.push({kind,team,...point,id:state.serial++});
      if(state.army.filter(u=>u.team===team).length>=18)break;
    }
  }
  if (withHistory) { refreshArmy(); toast('新对阵已生成，可以调整双方的棋子布局。'); }
}
function showLevels() {
  showModal(`<div class="modal-heading"><div><span class="eyebrow">THE SMALL CAMPAIGN</span><h2>八面旗帜，一段征途。</h2></div><button id="modal-close" class="icon-button" aria-label="关闭">${icon('close')}</button></div><p class="modal-description">在预算之内布阵，找到每一场战斗的解法。</p><div class="level-grid">${LEVELS.map((l, i) => { const locked = i > 0 && !state.stars[i - 1]; return `<button class="level-card ${locked ? 'locked' : ''} ${i === state.level ? 'current' : ''}" data-level="${i}" ${locked ? 'disabled' : ''}><span class="level-number">${String(i + 1).padStart(2, '0')}</span><div><strong>${l.name}</strong><small>${MAPS[l.map].name} · 预算 ${l.budget}</small></div><span class="level-stars">${locked ? icon('lock') : '★'.repeat(state.stars[i]) + '☆'.repeat(3 - state.stars[i])}</span></button>`; }).join('')}</div><p class="modal-note">获胜得一星 · 至少半数存活再得一星 · 节约 10% 预算再得一星</p>`, 'levels');
  $('#modal-close').onclick = closeModal;
  for (const b of document.querySelectorAll('[data-level]')) b.onclick = () => loadLevel(Number(b.dataset.level));
}
function startBattle() {
  if (state.phase !== 'deploy' || state.modal || !state.army.some(u => u.team === 'red') || !state.army.some(u => u.team === 'blue')) return;
  stashArmy(); state.sim = new Simulation(state.army, state.map, ++state.seed); state.paused = false; state.speed = 1;
  accumulator = 0; resultDelay = 0; countdown = 2.1; lastHud = -1;
  setPhase('battle'); view.setArmy(state.sim.units, true); $('#countdown').hidden = false;
  updateBattleHud(); updateSpeed(); audio.play('start');
}
function updateSpeed() {
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('active', Number(b.dataset.speed) === state.speed);
  $('#pause').innerHTML = `${icon(state.paused ? 'play' : 'pause')} <span>${state.paused ? '继续' : '暂停'}</span>`;
  $('#battle-status').textContent = state.paused ? '战场已暂停' : '自动交战';
}
function togglePause() { if (state.phase !== 'battle' || state.sim?.finished) return; state.paused = !state.paused; updateSpeed(); updateBattleHud(); audio.play('click'); }
function updateBattleHud() {
  const sim = state.sim; if (!sim) return;
  const count = sim.counts(); $('#red-count').textContent = count.red; $('#blue-count').textContent = count.blue;
  const seconds = Math.floor(sim.time); $('#battle-clock').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  $('#army-balance-fill').style.width = `${count.red / Math.max(1, count.red + count.blue) * 100}%`;
  $('#royal-status').innerHTML = ['red','blue'].map(team=>{const king=sim.units.find(u=>u.kind==='king'&&u.team===team);return `<span class="${team}-text"><b>${team==='red'?'帅':'将'}</b> ${!king?'未部署':!king.alive?'已离场':!king.awake?'守位待命':king.wakeReason==='alone'?'独子出阵':'受击出阵'}</span>`;}).join('');
  if (state.selectedUnit) {
    const u = sim.units.find(u => u.id === state.selectedUnit);
    if (u) { $('#inspect').innerHTML = `<div class="inspect-top"><img src="${portrait(u.kind,u.team)}" alt=""/><div><strong>${pieceName(u.kind,u.team)}</strong><span class="${u.team}-text">${TEAM[u.team].name} · ${!u.alive ? '已离场' : u.kind==='king' && !u.awake ? '守位待命' : '交战中'}</span></div><button id="inspect-close" class="icon-button" aria-label="关闭单位信息">${icon('close')}</button></div><div class="inspect-stats"><span>生命 <b>${Math.ceil(u.hp)} / ${u.maxHp}</b></span><span>击败 <b>${u.kills}</b></span><span>伤害 <b>${Math.round(u.damageDealt)}</b></span></div><button id="follow" class="secondary-button">${icon('camera')} ${state.follow ? '停止追踪' : '追踪这个单位'}</button>`; $('#inspect').hidden = false; $('#inspect-close').onclick = () => { state.selectedUnit = null; state.follow = false; $('#inspect').hidden = true; }; $('#follow').onclick = () => { state.follow = !state.follow; updateBattleHud(); }; }
  }
}
function returnDeploy() {
  closeModal(); countdown = 0; $('#countdown').hidden = true; state.sim = null; state.paused = false;
  setPhase('deploy'); view.setArmy(state.army); updateHud(); view.clearEffects();
}
function finishBattle() {
  state.phase = 'result'; document.body.dataset.phase = 'result';
  const r = state.sim.result, victory = r.winner === 'red', draw = r.winner === 'draw';
  let stars = 0;
  if (state.mode === 'campaign' && victory) {
    stars = 1 + (r.counts.red >= r.initial.red / 2 ? 1 : 0) + (armyCost(state.army.filter(u => u.team === 'red')) <= LEVELS[state.level].budget * 0.9 ? 1 : 0);
    state.stars[state.level] = Math.max(stars, state.stars[state.level]); save();
  }
  audio.play(victory ? 'victory' : 'defeat');
  const title = draw ? '旗鼓相当' : state.mode === 'sandbox' ? `${TEAM[r.winner].name}获胜` : victory ? '这面旗帜，属于你。' : '换个阵型，再试一次。';
  const isFinal = state.mode === 'campaign' && state.level === LEVELS.length - 1 && victory;
  showModal(`<div class="result-top ${victory ? 'victory' : ''}"><div class="result-emblem">${icon(victory ? 'crown' : draw ? 'shield' : 'flag')}</div><span class="eyebrow">${isFinal ? 'CAMPAIGN COMPLETE' : victory ? 'VICTORY' : draw ? 'DRAW' : 'BATTLE COMPLETE'}</span><h2>${isFinal ? '八面旗帜，全部升起。' : title}</h2><p>${isFinal ? '小小军团的第一段征途完成了。沙盒里，还有无限种对阵。' : r.timedOut ? '达到120秒上限，双方仍有棋子，本局判为平局。' : r.reason === 'unreachable' ? '双方棋路无法接触，形成僵持，本局判为平局。' : state.mode === 'campaign' ? LEVELS[state.level].name + ' · ' + (victory ? '敌军已被击败' : '你的军团倒下了，调整后还可以重来') : '由你的布阵，产生了这一场战斗。'}</p>${state.mode === 'campaign' ? `<div class="result-stars">${'★'.repeat(stars)}<span>${'☆'.repeat(3 - stars)}</span></div>` : ''}</div><div class="result-stats"><div><strong>${r.time.toFixed(1)}<small>s</small></strong><span>交战时间</span></div><div><strong>${r.counts.red}<small> / ${r.initial.red}</small></strong><span>我方存活</span></div><div><strong>${r.initial.blue - r.counts.blue}</strong><span>击败敌军</span></div></div>${r.mvp ? `<div class="result-mvp"><img src="${portrait(r.mvp.kind,'red')}" alt="${pieceName(r.mvp.kind,'red')}"/><div><span class="eyebrow">军团之星</span><strong>${pieceName(r.mvp.kind,'red')}</strong><p>造成 ${r.mvp.damage} 伤害 · 击败 ${r.mvp.kills} 枚</p></div>${icon('crown')}</div>` : ''}${!victory && state.mode === 'campaign' ? `<p class="result-hint">${LEVELS[state.level].hint}</p>` : ''}<div class="result-actions"><button id="result-deploy" class="secondary-button">${icon('undo')} 重新布阵</button><button id="result-retry" class="secondary-button">再战一次</button>${state.mode === 'campaign' && victory ? `<button id="result-next" class="primary-button">${isFinal ? '进入沙盒' : '下一关'} ${icon('arrow')}</button>` : ''}</div>`, 'result');
  $('#result-deploy').onclick = returnDeploy;
  $('#result-retry').onclick = () => { returnDeploy(); startBattle(); };
  if ($('#result-next')) $('#result-next').onclick = () => isFinal ? loadSandbox() : loadLevel(state.level + 1);
}
function showHelp() {
  const wasRunning = state.phase === 'battle' && !state.paused;
  if (wasRunning) { state.paused = true; updateSpeed(); }
  showModal(`<div class="modal-heading"><div><span class="eyebrow">A LITTLE FIELD GUIDE</span><h2>布好阵，看好戏。</h2></div><button id="modal-close" class="icon-button" aria-label="关闭">${icon('close')}</button></div><div class="help-grid"><div><span>01</span><h3>选择棋子</h3><p>左侧选择棋子，用有限预算组成军团。灰色表示剩余预算不足。</p></div><div><span>02</span><h3>部署阵型</h3><p>点击交叉点落子，右键移除。默认视角红方在下、黑方在上。Shift＋拖动可连续落子。</p></div><div><span>03</span><h3>自动交战</h3><p>点击开始战斗，棋子自动寻找合法目标。车沿直线，马蹩腿，象塞眼，炮需一个炮架。将帅受伤或独存后才出动。</p></div><div><span>04</span><h3>观察与调整</h3><p>拖动旋转、滚轮缩放，右键拖动平移。点选交战单位可以查看生命并追踪。</p></div></div><div class="key-guide"><span><kbd>1–7</kbd> 选棋子</span><span><kbd>空格</kbd> 开战 / 暂停</span><span><kbd>C</kbd> 重置视角</span><span><kbd>V</kbd> 俯视</span><span><kbd>Ctrl Z</kbd> 撤销</span><span><kbd>Esc</kbd> 关闭 / 暂停</span></div><p class="modal-note">战役与沙盒布阵会自动保存在本浏览器。每方最多40枚棋子，战斗最多120秒；将帅倒下不会直接结束，必须全歼对方。模型、音效与场景均在本地，无需账号或联网服务。</p>`, 'help');
  $('#modal-close').onclick = () => { closeModal(); if (wasRunning) { state.paused = false; updateSpeed(); } };
}
function showSettings() {
  if (state.phase === 'battle' && !state.paused) { state.paused = true; updateSpeed(); }
  showModal(`<div class="modal-heading"><div><span class="eyebrow">MAKE YOURSELF COMFORTABLE</span><h2>战场设置</h2></div><button id="modal-close" class="icon-button" aria-label="关闭">${icon('close')}</button></div><label class="setting-row"><div><strong>战斗音效</strong><p>落子、攻击、将帅出阵与胜负提示。</p></div><input id="audio-setting" type="checkbox" ${state.settings.audio ? 'checked' : ''}/></label><label class="setting-row"><div><strong>轻量画质</strong><p>降低渲染分辨率与阴影精度，适合较慢的设备。</p></div><input id="quality-setting" type="checkbox" ${state.settings.low ? 'checked' : ''}/></label><div class="settings-about"><span class="eyebrow">LITTLE LEGIONS / V2.0</span><p>原创低多边形自动战斗游戏。包含7类象棋GLB模型、8关战役和象棋棋盘。棋子自动按走法移动、攻击，保留生命值，以全歼获胜。</p></div>`, 'settings');
  $('#modal-close').onclick = closeModal;
  $('#audio-setting').onchange = e => { state.settings.audio = e.target.checked; audio.enabled = e.target.checked; if (audio.enabled) audio.unlock(); updateSound(); save(); };
  $('#quality-setting').onchange = e => { state.settings.low = e.target.checked; view.quality(e.target.checked); save(); };
}
function updateSound() { $('#sound').innerHTML = icon(state.settings.audio ? 'volume' : 'mute'); $('#sound').title = state.settings.audio ? '音效已开' : '音效已关'; }
function bindInputs() {
  $('#campaign-mode').onclick = () => state.mode !== 'campaign' && loadLevel(state.level);
  $('#sandbox-mode').onclick = () => state.mode !== 'sandbox' && loadSandbox();
  $('#start').onclick = startBattle; $('#undo').onclick = undo;
  $('#clear').onclick = () => { pushHistory(); state.army = state.army.filter(u => u.team !== state.team); refreshArmy(); };
  $('#pause').onclick = togglePause; $('#return-deploy').onclick = returnDeploy;
  $('#camera-reset').onclick = () => { state.follow = false; view.resetCamera(); }; $('#camera-top').onclick = () => { state.follow = false; view.topCamera(); };
  $('#help').onclick = showHelp; $('#settings').onclick = showSettings;
  $('#sound').onclick = () => { state.settings.audio = !state.settings.audio; audio.enabled = state.settings.audio; if (audio.enabled) audio.unlock(); updateSound(); save(); };
  $('#roster-toggle').onclick = () => $('#roster').classList.toggle('mobile-open');
  for (const b of document.querySelectorAll('[data-team]')) b.onclick = () => { state.team = b.dataset.team; updateModes(); updateHud(); };
  for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => { state.speed = Number(b.dataset.speed); updateSpeed(); };
  const canvas = view.renderer.domElement;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (state.modal) return;
    pointerStart = { x: e.clientX, y: e.clientY, button: e.button, brush: e.shiftKey && e.button === 0, placed: false };
    if (pointerStart.brush && state.phase === 'deploy') view.controls.enabled = false;
  });
  canvas.addEventListener('pointermove', e => {
    if (state.phase !== 'deploy' || state.modal || e.pointerType === 'touch') return;
    hover = view.groundPoint(e.clientX, e.clientY);
    if (hover) showGhost(hover);
    if (pointerStart?.brush && e.buttons === 1 && hover && performance.now() - brushLast > 180) { if (place(hover, true)) { pointerStart.placed = true; brushLast = performance.now(); } }
  });
  canvas.addEventListener('pointerleave', () => { hover = null; view.setGhost(null); });
  window.addEventListener('pointerup', e => {
    view.controls.enabled = !state.modal;
    if (!pointerStart) return;
    const start = pointerStart; pointerStart = null;
    if (state.modal || start.placed || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6 || e.target !== canvas) return;
    const point = view.groundPoint(e.clientX, e.clientY); if (!point) return;
    if (state.phase === 'deploy') { if (start.button === 2) removeAt(point); else if (start.button === 0) place(point); }
    else if (state.phase === 'battle') {
      const u = [...state.sim.units].filter(u => u.alive).sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0];
      if (u && Math.hypot(u.x - point.x, u.z - point.z) < UNITS[u.kind].radius + 2) { state.selectedUnit = u.id; updateBattleHud(); }
    }
  });
  window.addEventListener('pointercancel', () => { pointerStart = null; view.controls.enabled = !state.modal; });
  document.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (state.modal && state.modal !== 'result') closeModal(); else if (!state.modal) togglePause(); return; }
    if (state.modal) return;
    if (e.code === 'Space') { e.preventDefault(); if (state.phase === 'deploy') startBattle(); else togglePause(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    if (e.key.toLowerCase() === 'c') { state.follow = false; view.resetCamera(); }
    if (e.key.toLowerCase() === 'v') { state.follow = false; view.topCamera(); }
    if (state.phase === 'deploy' && /^[1-7]$/.test(e.key)) selectKind(UNIT_KEYS[Number(e.key) - 1]);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.phase === 'battle' && !state.paused) { state.paused = true; updateSpeed(); } lastTime = performance.now(); accumulator = 0; });
  window.addEventListener('game-context-lost', () => { if (state.phase === 'battle') state.paused = true; showModal('<h2>3D 画面暂时中断</h2><p>浏览器回收了图形资源。布阵与关卡进度已经保存，刷新页面即可恢复。</p><button id="reload-game" class="primary-button">重新加载</button>', 'error'); $('#reload-game').onclick = () => location.reload(); });
}
function animate(now) {
  const dt = Math.min(0.08, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
  const frozen = state.phase === 'battle' && (state.paused || state.modal);
  if (!frozen) visualTime += dt;
  if (state.phase === 'battle' && !frozen) {
    if (countdown > 0) {
      countdown -= dt; $('#countdown').textContent = countdown > 1.4 ? '3' : countdown > 0.7 ? '2' : '1';
      if (countdown <= 0) $('#countdown').hidden = true;
    } else if (!state.sim.finished) {
      accumulator += dt * state.speed;
      let steps = 0;
      while (accumulator >= 1 / 30 && steps++ < 12 && !state.sim.finished) {
        state.sim.step(1 / 30); accumulator -= 1 / 30;
        for (const event of state.sim.events) {
          view.addEffect(event);
          if (event.type === 'hit') audio.play('hit');
          if (event.type === 'awake') { audio.play('start');toast(`${event.team==='red'?'帅':'将'}${event.reason==='alone'?'成为最后一子':'受到攻击'}，开始出阵！`); }
          if (event.type === 'impact') audio.play(event.kind === 'stone' ? 'stone' : event.kind === 'magic' ? 'magic' : 'hit');
        }
      }
    } else { resultDelay += dt; if (resultDelay > 1.1) finishBattle(); }
    if (Math.floor(now / 150) !== lastHud) { lastHud = Math.floor(now / 150); updateBattleHud(); }
  }
  if (state.phase === 'battle' || state.phase === 'result') {
    const alpha=Math.min(1,Math.max(0,accumulator*30));
    view.updateUnits(state.sim.units, state.sim.time, true, alpha);
    view.updateProjectiles(state.sim.projectiles,alpha);
    if (state.follow && state.selectedUnit) { const u = state.sim.units.find(u => u.id === state.selectedUnit); if (u?.alive) { const dx = (u.x - view.controls.target.x) * 0.08, dz = (u.z - view.controls.target.z) * 0.08; view.controls.target.x += dx; view.controls.target.z += dz; view.camera.position.x += dx; view.camera.position.z += dz; } }
  } else if (state.phase === 'deploy') view.updateUnits(state.army, visualTime, false);
  view.render(dt, visualTime, frozen || state.phase === 'result');
  raf = requestAnimationFrame(animate);
}
async function boot() {
  try {
    view = new BattleRenderer($('#world'));
    portraits = await view.load(progress => { $('#loading-fill').style.width = `${progress * 100}%`; $('#loading-text').textContent = `正在装配象棋模型 · ${Math.round(progress * UNIT_KEYS.length)} / ${UNIT_KEYS.length}`; });
    if (state.settings.low) view.quality(true);
    renderRoster(); bindInputs(); updateSound(); loadLevel(0);
    $('#loading').classList.add('loaded'); setTimeout(() => $('#loading').remove(), 350);
    lastTime = performance.now(); raf = requestAnimationFrame(animate);
    // Read-only diagnostic surface for rule, asset, and browser verification.
    window.__LEGIONS__ = { snapshot: () => ({ phase: state.phase, mode: state.mode, level: state.level, map: state.map, team: state.team, kind: state.kind, paused: state.paused, speed: state.speed, budget: budget(), army: state.army.map(u => ({ ...u })), units: state.sim?.units.map(({id,kind,team,row,col,x,z,hp,alive,awake,wakeReason,move})=>({id,kind,team,row,col,x,z,hp,alive,awake,wakeReason,moving:!!move})), actions: state.sim?.actionLog.slice(-20), counts: state.sim?.counts(), time: state.sim?.time, result: state.sim?.result, stars: [...state.stars], visuals: view.visuals.map(v=>({id:v.id,team:v.team,x:v.model.position.x,z:v.model.position.z,facing:v.model.rotation.y})), projectiles: state.sim?.projectiles.map(p=>({elapsed:p.elapsed,duration:p.duration,target:p.target})), rendering: { calls: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles, glbModels: Object.keys(view.templates).length } }), project: (x, z) => view.project(x, z) };
  } catch (error) {
    console.error(error);
    $('#loading').innerHTML = `<div class="loading-emblem">${icon('help')}</div><h1>战场没能载入</h1><p>请用支持 WebGL 的现代浏览器打开，并保持本地服务器运行。</p><p class="error-detail"></p><button class="primary-button" id="boot-retry">重新加载</button>`;
    $('.error-detail').textContent = error.message;
    $('#boot-retry').onclick = () => location.reload();
  }
}
boot();
