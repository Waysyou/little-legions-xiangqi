import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { UNITS, UNIT_KEYS, MAPS, TEAM, pieceOrientation } from './data.js';
import { createChessboard } from './chessboard.js';

const material = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const tempMatrix = new T.Matrix4(), tempObject = new T.Object3D();
const tempColor=new T.Color();
const cameraRight=new T.Vector3();
const cameraUp=new T.Vector3();
const teamMaterials = new Map();
function unitMaterial(mat, team, kind) {
  if (mat.name === 'piece_face') {
    const key = `face:${kind}:${team}`;
    if (!teamMaterials.has(key)) {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e6c899'; ctx.fillRect(0,0,512,512);
      ctx.strokeStyle = 'rgba(123,77,38,0.08)'; ctx.lineWidth = 1;
      for (let y=18;y<512;y+=17) { ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(140,y+8,360,y-7,512,y+2);ctx.stroke(); }
      ctx.fillStyle = team === 'red' ? '#9b281e' : '#1d2925';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 340px "STKaiti", "KaiTi", "SimSun", "Microsoft YaHei", serif';
      ctx.fillText(UNITS[kind].glyph[team],256,265);
      const texture = new T.CanvasTexture(canvas);texture.colorSpace = T.SRGBColorSpace;texture.anisotropy = 4;
      const m = mat.clone();m.map=texture;teamMaterials.set(key,m);
    }
    return teamMaterials.get(key);
  }
  if (mat.name !== 'team_cloth' && mat.name !== 'team_dark') return mat;
  const key = `${team}:${mat.name}`;
  if (!teamMaterials.has(key)) { const m = mat.clone(); m.color.setHex(TEAM[team].hex); if (mat.name === 'team_dark') m.color.multiplyScalar(0.58); teamMaterials.set(key, m); }
  return teamMaterials.get(key);
}
function primitive(parent, geometry, mat, x, y, z) { const m = new T.Mesh(geometry, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
function box(parent, x, y, z, sx, sy, sz, mat) { return primitive(parent, new T.BoxGeometry(sx, sy, sz), mat, x, y, z); }

export class BattleRenderer {
  constructor(container) {
    this.container = container;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0xe4e7df);
    this.scene.fog = new T.Fog(0xe4e7df, 78, 145);
    this.camera = new T.PerspectiveCamera(38, 1, 0.1, 180);
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.domElement.setAttribute('aria-label', '三维战场：左键布阵，右键移除，拖动旋转，滚轮缩放');
    container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 110;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = 1.22;
    this.controls.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.PAN, RIGHT: T.MOUSE.PAN };
    this.controls.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
    this.scene.add(new T.HemisphereLight(0xfff4dc, 0x637366, 2.1));
    const sun = new T.DirectionalLight(0xffecc8, 3.1);
    sun.position.set(-23, 37, 16); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -36; sun.shadow.camera.right = 36; sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    this.scene.add(sun);
    this.sun = sun;
    this.world = new T.Group(); this.scene.add(this.world);
    this.unitGroup = new T.Group(); this.scene.add(this.unitGroup);
    this.fxGroup = new T.Group(); this.scene.add(this.fxGroup);
    this.batches = []; this.visuals = []; this.effects = []; this.projectileViews = new Map();
    this.particles=new T.InstancedMesh(new T.IcosahedronGeometry(0.12,0),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.9,depthWrite:false}),128);
    this.particles.instanceMatrix.setUsage(T.DynamicDrawUsage);this.particles.frustumCulled=false;this.particles.count=0;
    this.particles.setColorAt(0,tempColor.setHex(0xffffff));
    this.fxGroup.add(this.particles);
    this.templates = {};
    this.raycaster = new T.Raycaster(); this.pointer = new T.Vector2();
    this.plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.ghost = null; this.ghostKey = null;
    this.resetCamera();
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(container); this.resize();
    this.renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); window.dispatchEvent(new CustomEvent('game-context-lost')); });
  }
  async load(onProgress) {
    const loader = new GLTFLoader();
    let loaded = 0;
    await Promise.all(UNIT_KEYS.map(async kind => {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${kind}.glb`);
      this.templates[kind] = gltf.scene;
      gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      onProgress?.(++loaded / UNIT_KEYS.length);
    }));
    return this.portraits();
  }
  portraits() {
    const result = {};
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(160, 160); renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xfff4dc, 0x587b71, 2.5));
    const key = new T.DirectionalLight(0xffffff, 3.5); key.position.set(-4, 6, 6); scene.add(key);
    const camera = new T.PerspectiveCamera(32, 1, 0.1, 20);
    for (const kind of UNIT_KEYS) for (const team of ['red','blue']) {
      const model = this.templates[kind].clone(true);
      model.traverse(o => { if (o.isMesh) o.material = unitMaterial(o.material,team,kind); });
      scene.add(model);
      const bounds = new T.Box3().setFromObject(model), center = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3());
      const length = Math.max(size.y, size.x, size.z) * 2.3;
      camera.position.set(center.x + length * 0.12, center.y + length * 0.8, center.z + length * 0.7);
      camera.lookAt(center);
      renderer.render(scene, camera);
      result[`${kind}:${team}`] = renderer.domElement.toDataURL('image/png');
      if (team === 'red') result[kind] = result[`${kind}:${team}`];
      scene.remove(model);
    }
    renderer.dispose(); renderer.forceContextLoss();
    return result;
  }
  resize() {
    const width = this.container.clientWidth, height = this.container.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.renderer.setSize(width, height);
  }
  resetCamera() { this.camera.position.set(-72, 66, 23); this.controls?.target.set(0, 0, 0); this.controls?.update(); }
  topCamera() { this.camera.position.set(-0.1, 88, 0); this.controls.target.set(0, 0, 0); this.controls.update(); }
  project(x, z) {
    const v = new T.Vector3(x, 0, z).project(this.camera), r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (-v.y + 1) / 2 * r.height };
  }
  groundPoint(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((clientX - r.left) / r.width * 2 - 1, -(clientY - r.top) / r.height * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const p = new T.Vector3();
    return this.raycaster.ray.intersectPlane(this.plane, p) ? { x: p.x, z: p.z } : null;
  }
  clearWorld() {
    const materials = new Set(), geometries = new Set();
    this.world.traverse(o => { if (o.isMesh || o.isLine) { geometries.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m); } });
    for (const geometry of geometries) geometry.dispose();
    for (const m of materials) { m.map?.dispose(); m.dispose(); }
    this.world.clear();
  }
  setMap(key) {
    this.clearWorld(); this.map = key;
    const data = MAPS[key];
    this.scene.background.setHex(data.background); this.scene.fog.color.setHex(data.background);
    const { board, zones } = createChessboard(this.renderer.capabilities.getMaxAnisotropy());
    this.world.add(board); this.deploymentZones = zones;
    const table = primitive(this.world, new T.PlaneGeometry(500, 500), material(data.background), 0, -2.55, 0);
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
    for (const [team, x] of [['red', -26], ['blue', 26]]) {
      for (const z of [-21.8, 21.8]) this.flag(x, z, team);
    }
    this.resetCamera();
  }
  flag(x, z, team) {
    const flag = new T.Group(); this.world.add(flag);
    primitive(flag, new T.CylinderGeometry(0.045, 0.07, 3.1, 6), material(0x705e45), x, 1.55, z);
    primitive(flag, new T.ConeGeometry(0.12, 0.25, 6), material(0xe0bb74), x, 3.21, z);
    box(flag, x + (team === 'red' ? 0.55 : -0.55), 2.55, z, 1.08, 0.66, 0.04, material(TEAM[team].hex));
    box(flag, x + (team === 'red' ? 0.55 : -0.55), 2.55, z + 0.027, 0.13, 0.48, 0.03, material(0xf1d9a3));
  }
  setArmy(army, battle = false) {
    for (const batch of this.batches) batch.mesh.dispose();
    for (const m of [this.rings, this.hpBackground, this.hpForeground]) if (m) { m.dispose(); m.geometry.dispose(); m.material.dispose(); }
    this.unitGroup.clear(); this.batches = []; this.visuals = [];
    this.clearEffects(); this.battle = battle;
    this.deploymentZones.visible = !battle;
    this.setGhost(null);
    const buckets = new Map();
    army.forEach((u, i) => {
      const model = this.templates[u.kind].clone(true), parts = [];
      model.traverse(o => { if (o.isMesh) parts.push(o); });
      const visual = { id: u.id ?? i + 1, kind: u.kind, team: u.team, model, parts, index: 0, bucket: `${u.kind}:${u.team}`, data: u };
      this.visuals.push(visual);
      if (!buckets.has(visual.bucket)) buckets.set(visual.bucket, []);
      const bucket = buckets.get(visual.bucket); visual.index = bucket.length; bucket.push(visual);
    });
    for (const [key, visuals] of buckets) {
      visuals[0].parts.forEach((part, partIndex) => {
        const m = new T.InstancedMesh(part.geometry, unitMaterial(part.material, visuals[0].team, visuals[0].kind), visuals.length);
        m.castShadow = ['piece_wood','piece_edge'].includes(part.material.name); m.receiveShadow = true; m.frustumCulled = false;
        m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.unitGroup.add(m);
        this.batches.push({ mesh: m, visuals, partIndex });
      });
    }
    const count = Math.max(1, army.length);
    this.rings = new T.InstancedMesh(new T.RingGeometry(0.9, 1, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false }), count);
    this.rings.frustumCulled = false; this.unitGroup.add(this.rings); this.rings.visible = true;
    this.hpBackground = new T.InstancedMesh(new T.PlaneGeometry(1, 0.09), new T.MeshBasicMaterial({ color: 0x223631, transparent: true, opacity: 0.7, depthTest: false }), count);
    this.hpForeground = new T.InstancedMesh(new T.PlaneGeometry(1, 0.07), new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false }), count);
    this.hpBackground.frustumCulled = this.hpForeground.frustumCulled = false;
    this.hpBackground.renderOrder = 9; this.hpForeground.renderOrder = 10;
    this.unitGroup.add(this.hpBackground, this.hpForeground);
    this.updateUnits(army, 0, battle);
  }
  updateUnits(units, time, battle, alpha=1) {
    cameraRight.set(1,0,0).applyQuaternion(this.camera.quaternion);
    cameraUp.set(0,1,0).applyQuaternion(this.camera.quaternion);
    for (let i = 0; i < this.visuals.length; i++) {
      const v = this.visuals[i], u = units[i]; if (!u) continue;
      const d = UNITS[u.kind], alive = u.alive !== false, scale = d.scale || 1;
      const motion = u.move ? Math.min(1,u.move.elapsed/u.move.duration) : 0;
      const prior=Number.isFinite(u.prevMotion)?u.prevMotion:motion;
      const height=u.kind==='knight'?1.35:u.kind==='bishop'?0.5:0.2;
      const hop=battle?(Math.sin(prior*Math.PI)*(1-alpha)+Math.sin(motion*Math.PI)*alpha)*height:0;
      const attack=u.prevAttack>=u.attack?u.prevAttack+(u.attack-u.prevAttack)*alpha:u.attack;
      const strike = alive && attack > 0 ? Math.sin((0.4-attack)/0.4*Math.PI)*0.36 : 0;
      const x=battle&&Number.isFinite(u.prevX)?u.prevX+(u.x-u.prevX)*alpha:u.x;
      const z=battle&&Number.isFinite(u.prevZ)?u.prevZ+(u.z-u.prevZ)*alpha:u.z;
      v.model.position.set(x+(u.attackX||0)*strike, hop, z+(u.attackZ||0)*strike);
      v.model.rotation.set(0,pieceOrientation(u.team),0);v.model.scale.setScalar(scale);
      if (!alive) {
        const deadTime=(u.prevDeadTime||0)+((u.deadTime||0)-(u.prevDeadTime||0))*alpha;
        const fall = Math.min(1,deadTime*2);
        v.model.rotation.z = fall*0.65;
        v.model.position.y = fall*0.25;
        v.model.scale.setScalar(Math.max(0.0001,1-Math.max(0,deadTime-0.35)*2)*scale);
      }
      v.model.updateMatrixWorld(true);
      tempObject.position.set(x, 0.035, z); tempObject.rotation.set(-Math.PI / 2, 0, 0); tempObject.scale.setScalar(!alive || (battle && u.kind !== 'king') ? 0 : d.radius * 1.13); tempObject.updateMatrix(); this.rings.setMatrixAt(i, tempObject.matrix); this.rings.setColorAt(i, tempColor.setHex(u.kind === 'king' && !u.awake ? 0xc5a05b : TEAM[u.team].hex));
      const hpVisible = battle && alive && u.hp < u.maxHp;
      const width = hpVisible ? 2.3 : 0;
      tempObject.position.set(x, d.height + hop + 0.12, z);tempObject.position.addScaledVector(cameraUp,1.6);
      tempObject.quaternion.copy(this.camera.quaternion); tempObject.scale.set(width, hpVisible ? 1.4 : 0, 1); tempObject.updateMatrix(); this.hpBackground.setMatrixAt(i, tempObject.matrix);
      const health = u.hp / (u.maxHp || 1); tempObject.scale.x = width * health;
      tempObject.position.addScaledVector(cameraRight,-width*(1-health)/2);
      tempObject.updateMatrix(); this.hpForeground.setMatrixAt(i, tempObject.matrix); this.hpForeground.setColorAt(i, tempColor.setHex(health < 0.25 ? 0xe5bb65 : TEAM[u.team].hex));
    }
    for (const batch of this.batches) {
      for (const v of batch.visuals) batch.mesh.setMatrixAt(v.index, v.parts[batch.partIndex].matrixWorld);
      batch.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const m of [this.rings, this.hpBackground, this.hpForeground]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  setGhost(kind, team = 'red', point = null, valid = true) {
    if (!kind || !point) { if (this.ghost) this.ghost.visible = false; return; }
    const key = `${kind}:${team}`;
    if (key !== this.ghostKey) {
      if (this.ghost) { this.scene.remove(this.ghost); this.ghost.traverse(o => { if (o.isMesh) o.material.dispose(); }); }
      this.ghost = this.templates[kind].clone(true);
      this.ghost.traverse(o => { if (o.isMesh) { o.material = unitMaterial(o.material,team,kind).clone(); o.material.transparent = true; o.material.opacity = 0.45; o.material.depthWrite = false; o.castShadow = false; } });
      this.ghostKey = key; this.scene.add(this.ghost);
    }
    this.ghost.visible = true;
    this.ghost.position.set(point.x, 0, point.z); this.ghost.scale.setScalar(UNITS[kind].scale || 1);
    this.ghost.rotation.y = pieceOrientation(team);
    this.ghost.traverse(o => { if (o.isMesh) o.material.color.setHex(valid ? TEAM[team].hex : 0x777777); });
  }
  addEffect(event) {
    if (this.effects.length >= 128) return;
    const color = event.type === 'awake' ? 0xe7b34f : TEAM[event.team]?.hex || 0xffdc83;
    if (event.type === 'attack' && event.kind !== 'cannon') {
      const start = new T.Vector3(event.fromX,1.1,event.fromZ), end = new T.Vector3(event.x,1.1,event.z), direction = end.clone().sub(start);
      const geometry=new T.BufferGeometry().setFromPoints([start,end]);
      const m=new T.Line(geometry,new T.LineDashedMaterial({color,transparent:true,opacity:0.35,dashSize:0.4,gapSize:0.24,depthWrite:false}));
      m.computeLineDistances();this.fxGroup.add(m);
      this.effects.push({mesh:m,age:0,duration:event.duration||0.2,static:true});
    }
    if (event.type === 'impact' || event.type === 'sweep' || event.type === 'awake') {
      const m = new T.Mesh(new T.RingGeometry(0.8, 1, 24), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(event.x, 0.1, event.z); this.fxGroup.add(m);
      this.effects.push({ mesh: m, age: 0, duration: event.type === 'awake' ? 1.15 : 0.55, ring: true, radius: event.radius || (event.type === 'awake' ? 3.6 : 2) });
    }
    const particles = event.type === 'awake' ? 10 : event.type === 'death' ? 6 : event.type === 'impact' ? 7 : event.type === 'hit' ? 2 : 0;
    for (let i = 0; i < particles; i++) {
      if(this.effects.length>=128)break;
      const angle = i / particles * Math.PI * 2 + this.effects.length * 0.31;
      this.effects.push({particle:true,x:event.x,z:event.z,y:event.type==='hit'?1.3:0.4,color:event.type==='hit'?0xffe6ac:color,size:event.type==='impact'?1.15:0.75,age:0,duration:0.5+i*0.06,vx:Math.cos(angle)*2.5,vz:Math.sin(angle)*2.5,vy:2+i*0.35});
    }
  }
  updateProjectiles(projectiles,alpha=1) {
    const ids = new Set(projectiles.map(p => p.id));
    for (const [id, m] of this.projectileViews) if (!ids.has(id)) { this.fxGroup.remove(m); m.geometry.dispose(); m.material.dispose(); this.projectileViews.delete(id); }
    for (const p of projectiles) {
      let m = this.projectileViews.get(p.id);
      if (!m) {
        const geometry = p.type === 'arrow' ? new T.CylinderGeometry(0.028, 0.028, 0.95, 4) : new T.IcosahedronGeometry(p.type === 'stone' ? 0.36 : 0.2, 1);
        m = new T.Mesh(geometry, p.type === 'magic' ? new T.MeshBasicMaterial({ color: 0xa3efde }) : material(p.type === 'arrow' ? 0x714d35 : 0xa29c88));
        if (p.type === 'arrow') m.geometry.rotateX(Math.PI / 2);
        m.castShadow = true; this.fxGroup.add(m); this.projectileViews.set(p.id, m);
      }
      m.position.set(p.prevX+(p.x-p.prevX)*alpha,p.prevY+(p.y-p.prevY)*alpha,p.prevZ+(p.z-p.prevZ)*alpha);
      if (p.type === 'arrow') m.lookAt(p.toX, 1.2, p.toZ); else m.rotation.x += 0.1;
    }
  }
  clearEffects() {
    this.fxGroup.traverse(o => { if(o!==this.particles&&(o.isMesh||o.isLine)){o.geometry.dispose();o.material.dispose();} }); this.fxGroup.clear();this.fxGroup.add(this.particles);this.particles.count=0;
    this.effects = []; this.projectileViews.clear();
  }
  render(dt, time, frozen = false) {
    this.controls.update();
    const remaining = [];let particleCount=0;
    for (const e of this.effects) {
      if (!frozen) e.age += dt;
      const t = e.age / e.duration;
      if (t >= 1) { if(e.mesh){this.fxGroup.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();}continue; }
      if(e.particle) {
        if(!frozen){e.x+=e.vx*dt;e.z+=e.vz*dt;e.y+=e.vy*dt;e.vy-=dt*8;}
        tempObject.position.set(e.x,e.y,e.z);tempObject.rotation.set(0,0,0);tempObject.scale.setScalar(e.size*(1-t));tempObject.updateMatrix();
        this.particles.setMatrixAt(particleCount,tempObject.matrix);this.particles.setColorAt(particleCount,tempColor.setHex(e.color));particleCount++;
      } else {
        e.mesh.material.opacity = 1 - t;
        if (e.ring) e.mesh.scale.setScalar(0.5 + e.radius * t);
      }
      remaining.push(e);
    }
    this.effects = remaining;
    this.particles.count=particleCount;
    if(particleCount){this.particles.instanceMatrix.needsUpdate=true;if(this.particles.instanceColor)this.particles.instanceColor.needsUpdate=true;}
    this.renderer.render(this.scene, this.camera);
  }
  quality(low) { this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, 1.5)); this.sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.resize(); }
}
