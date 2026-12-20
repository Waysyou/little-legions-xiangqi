import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { UNITS, UNIT_KEYS } from '../src/data.js';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onload?.(); this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(result => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(result).toString('base64'); this.onload?.(); this.onloadend?.(); }); }
};
const wood = new T.MeshStandardMaterial({ name: 'piece_wood', color: 0xd4ac70, roughness: 0.8 });
const edge = new T.MeshStandardMaterial({ name: 'piece_edge', color: 0x8f6039, roughness: 0.75 });
const accent = new T.MeshStandardMaterial({ name: 'team_cloth', color: 0xb84a35, roughness: 0.65 });
const gold = new T.MeshStandardMaterial({ name: 'piece_gold', color: 0xc4a166, roughness: 0.48, metalness: 0.25 });
const face = new T.MeshStandardMaterial({ name: 'piece_face', color: 0xffffff, roughness: 0.85 });
function build(kind) {
  const d = UNITS[kind], root = new T.Group(); root.name = kind;
  root.userData = { author: 'Little Legions original Xiangqi token model', unit: kind, version: 2 };
  const mesh = (geometry, material, y) => { const m = new T.Mesh(geometry, material); m.position.y = y; root.add(m); return m; };
  mesh(new T.CylinderGeometry(d.radius * 0.92, d.radius, 0.13, 40), edge, 0.065);
  mesh(new T.CylinderGeometry(d.radius * 0.93, d.radius * 0.93, d.height - 0.2, 40), wood, d.height / 2);
  mesh(new T.CylinderGeometry(d.radius * 0.945, d.radius * 0.945, 0.075, 40), accent, d.height - 0.135);
  mesh(new T.CylinderGeometry(d.radius * 0.96, d.radius * 0.95, 0.12, 40), wood, d.height - 0.06);
  const ring = mesh(new T.TorusGeometry(d.radius * 0.87, 0.022, 6, 40), kind === 'king' ? gold : edge, d.height + 0.012); ring.rotation.x = Math.PI / 2;
  const surface = mesh(new T.CircleGeometry(d.radius * 0.845, 40), face, d.height + 0.018); surface.rotation.x = -Math.PI / 2;
  if (kind === 'king') {
    for (let i = 0; i < 8; i++) {
      const stud = mesh(new T.SphereGeometry(0.045, 6, 4), gold, d.height + 0.014);
      stud.position.x = Math.cos(i * Math.PI / 4) * d.radius * 0.9;
      stud.position.z = Math.sin(i * Math.PI / 4) * d.radius * 0.9;
    }
  }
  root.updateMatrixWorld(true);
  const groups=new Map();
  for(const part of root.children) {
    if(!groups.has(part.material))groups.set(part.material,[]);
    groups.get(part.material).push(part.geometry.clone().applyMatrix4(part.matrixWorld));
  }
  root.clear();
  for(const [mat,geometries] of groups) {
    const merged=mergeGeometries(geometries);
    if(!merged)throw new Error('Cannot merge chess model: '+kind);
    root.add(new T.Mesh(merged,mat));
    for(const geometry of geometries)geometry.dispose();
  }
  return root;
}
await mkdir(new URL('../public/models/', import.meta.url), { recursive: true });
const manifest = [];
for (const kind of UNIT_KEYS) {
  const model = build(kind);
  const binary = await new GLTFExporter().parseAsync(model, { binary: true, onlyVisible: true });
  await writeFile(new URL(`../public/models/${kind}.glb`, import.meta.url), Buffer.from(binary));
  let triangles = 0, meshes = 0;
  model.traverse(o => { if (o.isMesh) { meshes++; triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; } });
  manifest.push({ kind, file: `${kind}.glb`, bytes: binary.byteLength, meshes, triangles });
}
await writeFile(new URL('../public/models/manifest.json', import.meta.url), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest));
