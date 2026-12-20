import * as T from 'three';

// The board is rotated a quarter turn so the existing left/right armies face
// one another across the river. All 90 intersections use square five-unit cells.
function boardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 3072; canvas.height = 2616;
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / 54;
  const px = x => (x + 27) * scale, pz = z => (z + 23) * scale;
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#d7b177'); gradient.addColorStop(0.5, '#e4c28e'); gradient.addColorStop(1, '#cda366');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 1899;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  // Subtle continuous wood grain, drawn locally rather than fetched as an asset.
  for (let i = 0; i < 190; i++) {
    const y = random() * canvas.height;
    ctx.strokeStyle = i % 3 ? 'rgba(109,66,31,0.045)' : 'rgba(255,242,206,0.13)';
    ctx.lineWidth = 1 + random() * 2.5;
    ctx.beginPath(); ctx.moveTo(0, y);
    ctx.bezierCurveTo(900, y + random() * 35, 1700, y - random() * 35, canvas.width, y + random() * 14);
    ctx.stroke();
  }
  ctx.strokeStyle = '#452a20'; ctx.lineCap = 'square';
  const line = (x1, z1, x2, z2, width = 0.095) => {
    ctx.lineWidth = width * scale; ctx.beginPath();
    ctx.moveTo(px(x1), pz(z1)); ctx.lineTo(px(x2), pz(z2)); ctx.stroke();
  };
  for (let rank = 0; rank < 10; rank++) {
    const x = -22.5 + rank * 5;
    line(x, -20, x, 20, rank === 0 || rank === 9 ? 0.14 : 0.095);
  }
  for (let file = 0; file < 9; file++) {
    const z = -20 + file * 5;
    if (file === 0 || file === 8) line(-22.5, z, 22.5, z, 0.14);
    else { line(-22.5, z, -2.5, z); line(2.5, z, 22.5, z); }
  }
  // The two nine-point palaces.
  for (const x of [-22.5, 12.5]) {
    line(x, -5, x + 10, 5); line(x, 5, x + 10, -5);
  }
  // Traditional cannon / soldier starting-position brackets.
  const mark = (x, z) => {
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      if (Math.abs(z + dz * 0.5) > 20) continue;
      line(x + dx * 0.18, z + dz * 0.5, x + dx * 0.18, z + dz * 0.18, 0.042);
      line(x + dx * 0.18, z + dz * 0.18, x + dx * 0.5, z + dz * 0.18, 0.042);
    }
  };
  for (const x of [-12.5, 12.5]) for (const z of [-15, 15]) mark(x, z);
  for (const x of [-7.5, 7.5]) for (const z of [-20, -10, 0, 10, 20]) mark(x, z);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#663725';
  ctx.font = `bold ${2.05 * scale}px "STKaiti", "KaiTi", "SimSun", "Microsoft YaHei", serif`;
  for (const [text, z, angle] of [['楚河', -10, Math.PI / 2], ['汉界', 10, -Math.PI / 2]]) {
    ctx.save(); ctx.translate(px(0), pz(z)); ctx.rotate(angle);
    ctx.fillText(text, 0, 0); ctx.restore();
  }
  ctx.font = `600 ${0.68 * scale}px "Microsoft YaHei", sans-serif`;
  const red = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle='#9b4531';ctx.save();ctx.translate(px(-25),pz(-20+i*5));ctx.rotate(Math.PI/2);ctx.fillText(red[i],0,0);ctx.restore();
    ctx.fillStyle='#34423d';ctx.save();ctx.translate(px(25),pz(-20+i*5));ctx.rotate(-Math.PI/2);ctx.fillText(String(i+1),0,0);ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function createChessboard(maxAnisotropy) {
  const board = new T.Group(); board.name = 'xiangqi-board';
  const mat = color => new T.MeshStandardMaterial({ color, roughness: 0.8 });
  const wood = mat(0x714429), trim = mat(0x442a20), brass = mat(0xb99657);
  const box = (x, y, z, w, h, d, material) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; board.add(mesh); return mesh;
  };
  box(0, -1.05, 0, 55.4, 2, 47.4, wood);
  box(0, -0.15, 0, 56, 0.28, 48, trim);
  box(0, -0.055, 0, 54.5, 0.1, 46.5, wood);
  const texture = boardTexture(); texture.anisotropy = Math.min(8, maxAnisotropy);
  const surface = new T.Mesh(new T.PlaneGeometry(54, 46), new T.MeshStandardMaterial({ map: texture, roughness: 0.82 }));
  surface.rotation.x = -Math.PI / 2; surface.position.y = 0.008; surface.receiveShadow = true; board.add(surface);
  for (const x of [-27.6, 27.6]) box(x, 0.015, 0, 0.075, 0.025, 47.3, brass);
  for (const z of [-23.6, 23.6]) box(0, 0.015, z, 55.2, 0.025, 0.075, brass);
  for (const x of [-26.9, 26.9]) for (const z of [-22.9, 22.9]) box(x, 0.012, z, 0.55, 0.03, 0.55, brass);
  for (const x of [-22, 22]) for (const z of [-18, 18]) box(x, -2.1, z, 4, 0.8, 3, trim);
  const zones = new T.Group(); zones.name = 'deployment-shores'; board.add(zones);
  for (const [x, color] of [[-13.4, 0xc7654f], [13.4, 0x498f9e]]) {
    const mesh = new T.Mesh(new T.PlaneGeometry(21.8, 41.8), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.035, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.014, 0); zones.add(mesh);
  }
  return { board, zones };
}
