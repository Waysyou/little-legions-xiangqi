export const UNITS = {
  pawn: { name: '兵 / 卒', glyph: { red: '兵', blue: '卒' }, tag: '四向推进', cost: 60, hp: 110, damage: 26, cooldown: 0.95, moveTime: 0.42, radius: 1.2, height: 0.58, icon: 'pawn', detail: '上下左右移动一格，也按这四个方向攻击。可以全盘追击，不受过河或后退限制。' },
  advisor: { name: '仕 / 士', glyph: { red: '仕', blue: '士' }, tag: '斜向一步', cost: 90, hp: 145, damage: 32, cooldown: 1.05, moveTime: 0.42, radius: 1.2, height: 0.66, icon: 'advisor', detail: '沿对角线移动或攻击一格。全盘活动，但始终保留斜走形成的棋格颜色限制。' },
  bishop: { name: '相 / 象', glyph: { red: '相', blue: '象' }, tag: '田字与象眼', cost: 140, hp: 190, damage: 48, cooldown: 1.3, moveTime: 0.58, radius: 1.25, height: 0.72, icon: 'bishop', detail: '斜走两格；中间象眼被棋子占据时不能走或攻击。允许越过河界，全盘追击。' },
  knight: { name: '马', glyph: { red: '马', blue: '馬' }, tag: '日字与马腿', cost: 180, hp: 170, damage: 42, cooldown: 1.05, moveTime: 0.6, radius: 1.25, height: 0.76, icon: 'knight', detail: '走日字，横二纵一或横一纵二。对应的马腿有棋子时不能跳，跳跃可越过其他位置的棋子。' },
  cannon: { name: '炮 / 砲', glyph: { red: '炮', blue: '砲' }, tag: '隔子轰击', cost: 260, hp: 150, damage: 78, cooldown: 2.2, moveTime: 0.54, radius: 1.3, height: 0.84, icon: 'cannon', detail: '空走时沿直线，不能越子。攻击必须与敌人同行或同列，且中间恰好隔一枚棋子作为炮架。' },
  rook: { name: '车', glyph: { red: '车', blue: '車' }, tag: '直线突击', cost: 420, hp: 225, damage: 58, cooldown: 1.25, moveTime: 0.52, radius: 1.3, height: 0.88, icon: 'rook', detail: '沿横线或纵线移动任意格，不能穿过棋子。攻击同一直线上没有其他阻挡的敌人。' },
  king: { name: '帅 / 将', glyph: { red: '帅', blue: '将' }, tag: '受击后出动', cost: 0, hp: 390, damage: 58, cooldown: 1.2, moveTime: 0.48, radius: 1.4, height: 1.02, icon: 'crown', detail: '每方限一枚，开局守位。受伤或成为己方唯一存活棋子后出动，永久激活；随后上下左右走一格，全盘活动。' },
};
export const UNIT_KEYS = Object.keys(UNITS);
export const TEAM = { red: { name: '红方', color: '#b94f3c', hex: 0xb84a35 }, blue: { name: '黑方', color: '#34423d', hex: 0x34423d } };
export const MAX_UNITS = 40;
export const MAPS = { xiangqi: { name: '楚河汉界', subtitle: '棋子自动交战 · 全歼获胜', ground: 0xc69a61, earth: 0x6f3f25, background: 0xe8dfcd, obstacles: [] } };
export const GRID = { ranks: 10, files: 9, spacing: 5, minX: -22.5, minZ: -20 };
// The top of each glyph faces the opposing bank, as on a physical chessboard.
export function pieceOrientation(team) { return team === 'red' ? -Math.PI / 2 : Math.PI / 2; }
export const BOUNDS = { x: 22.5, z: 20 };
export function cellToWorld(row, col) { return { x: GRID.minX + row * GRID.spacing, z: GRID.minZ + col * GRID.spacing }; }
export function worldToCell(x, z) { return { row: Math.round((x - GRID.minX) / GRID.spacing), col: Math.round((z - GRID.minZ) / GRID.spacing) }; }
export function inGrid(row, col) { return row >= 0 && row < GRID.ranks && col >= 0 && col < GRID.files; }
export function piece(kind, row, col) { return { kind, ...cellToWorld(row, col) }; }
export function group(kind, row, cols) { return cols.map(col => piece(kind, row, col)); }
export function classicArmy(team) {
  const home = team === 'red' ? 0 : 9, cannonRow = team === 'red' ? 2 : 7, pawnRow = team === 'red' ? 3 : 6;
  return [...['rook', 'knight', 'bishop', 'advisor', 'king', 'advisor', 'bishop', 'knight', 'rook'].map((kind, col) => ({ ...piece(kind, home, col), team })), ...group('cannon', cannonRow, [1, 7]).map(u => ({ ...u, team })), ...group('pawn', pawnRow, [0, 2, 4, 6, 8]).map(u => ({ ...u, team }))];
}
const redKing = () => piece('king', 0, 4), blackKing = () => piece('king', 9, 4);
export const LEVELS = [
  { name: '兵卒初战', subtitle: '让棋子自己走出第一步', map: 'xiangqi', budget: 360, hint: '兵卒按上下左右一格推进。将帅守位，只有受伤或友军全部倒下才会出动。', suggested: [redKing(), ...group('pawn', 3, [0,2,4,6,8])], enemies: [blackKing(), ...group('pawn', 6, [2,4,6])] },
  { name: '车行如风', subtitle: '长直线也是攻击路线', map: 'xiangqi', budget: 1000, hint: '车可以沿直线攻击远处目标。己方棋子也会挡车，留出纵横通道。', suggested: [redKing(), ...group('rook', 1, [1,7]), ...group('pawn', 3, [3,5])], enemies: [blackKing(), ...group('pawn', 6, [0,1,3,5,7,8])] },
  { name: '马踏日字', subtitle: '绕到敌人的另一条线上', map: 'xiangqi', budget: 1000, hint: '马从日字位置攻击，不会像车一样沿直线出手。别用自己的棋子挡住马腿。', suggested: [redKing(), ...group('knight', 2, [0,2,6,8]), ...group('pawn', 3, [3,5])], enemies: [blackKing(), piece('rook',8,4), ...group('advisor',6,[1,3,7])] },
  { name: '象眼与斜线', subtitle: '斜向棋路，交叉支援', map: 'xiangqi', budget: 1100, hint: '象的中间一格必须为空，士则斜走一格。象和士的棋路有颜色限制，搭配马与兵突破死角。', suggested: [redKing(), ...group('bishop',1,[1,4,7]), ...group('knight',2,[0,8]), ...group('pawn',3,[2,6])], enemies: [blackKing(), piece('rook',8,1), ...group('advisor',6,[0,2,4,6,8])] },
  { name: '炮架之战', subtitle: '一枚棋子，一条新火线', map: 'xiangqi', budget: 1500, hint: '炮攻击需要恰好一个炮架，敌我棋子都可以。炮架移动以后，原来的火线也会改变。', suggested: [redKing(), ...group('cannon',1,[1,4,7]), piece('rook',2,4), ...group('pawn',3,[1,3,5,7])], enemies: [blackKing(), ...group('rook',8,[1,7]), ...group('pawn',6,[1,3,5,7])] },
  { name: '将帅出阵', subtitle: '最后一子，不再守位', map: 'xiangqi', budget: 1000, hint: '对面的将已是最后一个友方单位，会立即出动。用不同棋路围攻它，留意自己的帅受击后也会醒来。', suggested: [redKing(), piece('rook',1,1), ...group('knight',2,[3,6]), ...group('pawn',3,[2,4])], enemies: [piece('king',8,4)] },
  { name: '七子合围', subtitle: '让七种棋路互相配合', map: 'xiangqi', budget: 2600, hint: '不同棋子的阻挡规则会互相影响。车要通道，炮要炮架，马和象要留下起步空间。', suggested: [redKing(), ...group('rook',1,[0,8]), ...group('cannon',2,[1,7]), ...group('knight',2,[3,5]), ...group('bishop',0,[2,6]), ...group('advisor',1,[3,5]), ...group('pawn',3,[0,2,4,6,8])], enemies: [blackKing(), piece('rook',8,0), ...group('cannon',7,[1,7]), ...group('knight',7,[3,5]), ...group('bishop',9,[2,6]), ...group('advisor',8,[3,5]), ...group('pawn',6,[0,2,4,6,8])] },
  { name: '楚汉终局', subtitle: '从标准开局，走向新的战局', map: 'xiangqi', budget: 3200, hint: '双方都从熟悉的象棋开局出发。你可以调整布局或增加棋子，最后要消灭对方全部棋子。', suggested: [...classicArmy('red').map(({team,...u})=>u), piece('rook',1,4)], enemies: classicArmy('blue').map(({team,...u})=>u) },
];
export function armyCost(army) { return army.reduce((sum, u) => sum + UNITS[u.kind].cost, 0); }
