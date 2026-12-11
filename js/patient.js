// 병원 침대·환자 아바타·수액 폴대/펌프·Foley/소변주머니·환시 연출.
// Scenario 상태(s)를 매 프레임 읽어 반영한다.
// 환자 좌표계: +z = 얼굴 방향, +y = 머리 쪽, 환자의 오른쪽 = -x (간호사 기준 왼쪽).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadMan } from './man.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
const rbox = (w, h, d, mat, r = 0.02) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const BED_POS = new THREE.Vector3(0, 0, -1.3);
const MATTRESS_TOP = 0.73;

// ---------------------------------------------------------------- 재질·텍스처
function gownTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b7d3e8'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#e4f0f8';
  for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) {
    g.beginPath(); g.arc(x + 16 + ((y / 32) % 2) * 16, y + 16, 3, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function labelTexture(draw, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: g, tex: t };
}
function blobShadow(w, d, op) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, `rgba(0,0,0,${op})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004;
  return m;
}

// ---------------------------------------------------------------- 형상 도우미
function limb(r0, r1, len, mat) { // 원점에서 -y 방향으로 뻗는 테이퍼 원통
  const g = new THREE.CylinderGeometry(r0, r1, len, 16, 1); g.translate(0, -len / 2, 0);
  return new THREE.Mesh(g, mat);
}
function ball(r, mat, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat); m.scale.set(sx, sy, sz); return m;
}
function tubeGeo(points, radius, seg = 36) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (Array.isArray(p) ? new THREE.Vector3(...p) : p.clone())), false, 'centripetal');
  return new THREE.TubeGeometry(curve, seg * 3, radius, 12, false); // 꺾임 없이 부드럽게: 중심 곡선 + 촘촘한 분할
}
function tube(points, radius, mat, seg) { return new THREE.Mesh(tubeGeo(points, radius, seg), mat); }

// 이불: 다리 모양을 따라 주름·늘어짐이 있는 높이장 메쉬
const IVP_TOP = 1.92, IVP_AX = -0.015, IVP_AZ = -0.02; // 폴대 꼭대기 높이, 기둥 축 위치
function buildIVPole() {
  const g = new THREE.Group(); g.name = 'ivPole'; g.position.set(IVP_AX, 0, IVP_AZ);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dee2, metalness: 0.35, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.55 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x23408a, roughness: 0.45 });
  const gray = new THREE.MeshStandardMaterial({ color: 0x70767c, roughness: 0.6 });
  const cyl = (r0, r1, h, m, y, seg = 40) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.y = y; g.add(o); return o; };
  cyl(0.0135, 0.0135, 1.0, chrome, 0.12 + 0.5);                 // 아래 굵은 관 (0.12~1.12)
  cyl(0.0105, 0.0105, IVP_TOP - 1.12, chrome, 1.12 + (IVP_TOP - 1.12) / 2); // 위 가는 관
  cyl(0.0165, 0.0165, 0.04, dark, 1.12);                        // 슬라이드 고정 칼라
  const kn = new THREE.Mesh(new THREE.SphereGeometry(0.016, 24, 16), blue); kn.position.set(-0.002, 1.12, -0.03); g.add(kn); // 고정 나사 손잡이
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 12), chrome); st.rotation.x = Math.PI / 2; st.position.set(0, 1.12, -0.018); g.add(st);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 24, 16), chrome); cap.position.y = IVP_TOP; g.add(cap);
  // 걸이 4갈래: 허브에서 수평으로 곧게 뻗다가 끝이 아래로 작게 말린 J 갈고리 (실물 사진·기존 모양)
  const prong = [[0.012, 0.0], [0.05, 0.003], [0.09, 0.004], [0.108, -0.002], [0.118, -0.016], [0.113, -0.032], [0.099, -0.036]];
  for (let k = 0; k < 4; k++) {
    const pts = prong.map(([r, y]) => new THREE.Vector3(r, IVP_TOP - 0.006 + y, 0));
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 48, 0.0036, 12, false), chrome);
    t.rotation.y = k * Math.PI / 2; g.add(t);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 10, 8), chrome); tip.position.set(0.099 * Math.cos(-k * Math.PI / 2), IVP_TOP - 0.042, 0.099 * Math.sin(-k * Math.PI / 2)); g.add(tip);
  }
  cyl(0.0135, 0.0135, 0.04, chrome, IVP_TOP - 0.005);          // 걸이 허브
  cyl(0.0125, 0.0125, 0.03, dark, IVP_TOP - 0.075);           // 허브 아래 검은 칼라
  // 받침: 중앙 허브 + 5발 + 바퀴
  cyl(0.05, 0.062, 0.05, gray, 0.065, 48);
  cyl(0.026, 0.03, 0.1, dark, 0.14);
  for (let k = 0; k < 5; k++) {
    const leg = new THREE.Group(); leg.rotation.y = k * Math.PI * 2 / 5; g.add(leg);
    const lb = new THREE.Mesh(new RoundedBoxGeometry(0.29, 0.032, 0.05, 4, 0.015), gray); lb.position.set(0.15, 0.06, 0); leg.add(lb);
    const fk = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.03, 0.04, 3, 0.01), dark); fk.position.set(0.27, 0.052, 0); leg.add(fk);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.022, 32), dark); wh.rotation.x = Math.PI / 2; wh.position.set(0.27, 0.03, 0); leg.add(wh);
  }
  return g;
}

// 발쪽 담요: 두 다리 위에 얇게 걸쳐 두 다리 윤곽을 따라 가볍게 덮이고, 다리 바깥은 천이 매트리스 쪽으로 흘러내려 침대 옆면을 따라 늘어진다.
// 좌표는 환자 모델(manGroup) 기준 — 발이 선 곳 z≈0.82~0.97, 발끝 높이 y≈0.10
function buildFootBlanket(mat) {
  const EDGE = 0.485, LEG = 0.15, X0 = EDGE + 0.025, Z0 = -0.08, Z1 = 1.2, nx = 190, nz = 200;   // 폭은 매트리스 가장자리(x=±0.5)까지 펼쳐 덮고 그 바깥은 1cm만 처진다, 길이는 매트리스 발쪽 끝(모델 z≈1.2 = 월드 -0.37)까지
  const geo = new THREE.PlaneGeometry(X0 * 2, Z1 - Z0, nx, nz);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const base = -0.071;                                  // 실제 보이는 병상 매트리스 윗면 바로 위(모델 좌표, 월드 y≈0.806) — 이전 -0.14 는 매트리스 속에 묻혀 양옆이 짧아 보였다
  // 다리 위 담요 윗선(허리 쪽에서 발끝까지, 발끝에서 아래로 늘어진다) — 얇은 천이 다리 윤곽에 붙도록 이전보다 낮게
  const prof = [[-0.08, 0.135], [-0.02, 0.165], [0.04, 0.172], [0.12, 0.158], [0.30, 0.135], [0.45, 0.120], [0.60, 0.084], [0.72, 0.064], [0.82, 0.088], [0.88, 0.140], [0.93, 0.158], [0.985, 0.166], [1.03, 0.152], [1.09, 0.115], [1.15, 0.03], [1.22, base + 0.004], [1.5, base + 0.004]];
  const T = (z) => { for (let i = 1; i < prof.length; i++) if (z <= prof[i][0]) { const [z0, y0] = prof[i - 1], [z1, y1] = prof[i]; return y0 + (y1 - y0) * smooth(z0, z1, z); } return base - 0.03; };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + (Z0 + Z1) / 2, u = Math.abs(x);
    const top = T(z);
    const rise = 0;                               // 허리 쪽은 등받이가 올라가 있어 매트리스 윗면이 비스듬히 올라온다 → 담요 가장자리도 따라 올린다
    const LEGZ = LEG + 0.07 * smooth(0.72, 0.9, z) * (1 - smooth(1.15, 1.3, z));   // 발 부근은 발목·발이 삐져나오지 않게 폭을 조금 넓힌다
    let h;
    const nearFoot = smooth(0.6, 0.85, z);                                   // 발 쪽은 발이 천을 밀어 올리므로 처짐·경사를 줄인다
    if (u < LEGZ) h = top + 0.004 * Math.sin(z * 11 + u * 20);                                  // 두 다리를 한 덩어리로 덮는다(사이 골 없음)
    else {
      const d = u - LEGZ;                                                       // 다리 바깥: 천이 흘러내려 매트리스에 닿는다
      const floorY = Math.min(top, base + 0.004 + rise);
      h = top - (top - floorY) * smooth(0.0, 0.30 + 0.04 * nearFoot, d) ** 1.15;
      // 흘러내리는 면의 큰 주름 + 잔주름 (아래로 갈수록 뚜렷)
      const sl = smooth(0.03, 0.14, d) * (1 - 0.6 * smooth(0.3, 0.4, d));
      h += (0.007 * Math.sin(z * 11 + u * 26) + 0.003 * Math.sin(z * 29 - u * 19) + 0.004 * Math.sin(z * 7 + u * 44)) * sl;
    }
    h += 0.035 * Math.exp(-(((u - 0.13) / 0.12) ** 2)) * Math.exp(-(((z - 0.95) / 0.16) ** 2));   // 발끝이 천 밖으로 비치지 않게 발 부분을 살짝 더 올린다
    h += 0.01 * Math.exp(-(((z - 0.04) / 0.035) ** 2)) * (1 - smooth(0.28, 0.42, u));   // 접어 올린 허리 가장자리 단
    h = Math.max(h, base + 0.004 + rise);                                                        // 매트리스 윗면 아래로는 내려가지 않는다
    h -= 0.011 * smooth(EDGE - 0.01, EDGE + 0.02, u);                                    // 매트리스 가장자리 바깥은 약 1cm 만 처진다
    h -= 0.011 * smooth(Z1 - 0.035, Z1, z);                                               // 매트리스(시트) 끝 바깥으로는 약 1cm 만 처진다
    p.setX(i, x); p.setY(i, h); p.setZ(i, z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.name = 'footBlanket';
  return m;
}

function roundedPath(x, y, w, h, r, p = new THREE.Path()) {
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h); p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
function roundedShape(x, y, w, h, r) { return roundedPath(x, y, w, h, r, new THREE.Shape()); }
// 침대 조작 리모컨 패널 그림 (머리/발 올림·내림, 높이, 정지)
function remoteTex() {
  const c = document.createElement('canvas'); c.width = 150; c.height = 400; const g = c.getContext('2d');
  g.fillStyle = '#f4f2eb'; g.fillRect(0, 0, 150, 400);
  g.strokeStyle = '#c9c5b8'; g.lineWidth = 4; g.strokeRect(4, 4, 142, 392);
  const btn = (cx, cy, up, col) => { g.fillStyle = col || '#dfe3e6'; g.beginPath(); g.arc(cx, cy, 25, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#a9b0b5'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#39434a'; g.beginPath(); if (up) { g.moveTo(cx, cy - 11); g.lineTo(cx + 13, cy + 8); g.lineTo(cx - 13, cy + 8); } else { g.moveTo(cx, cy + 11); g.lineTo(cx + 13, cy - 8); g.lineTo(cx - 13, cy - 8); } g.closePath(); g.fill(); };
  g.fillStyle = '#6a737a'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
  g.fillText('HEAD', 75, 28); btn(75, 70, true); btn(75, 128, false);
  g.fillText('FOOT', 75, 178); btn(75, 218, true); btn(75, 276, false);
  g.fillText('HEIGHT', 75, 326); btn(38, 362, true); btn(112, 362, false);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function buildBlanket(mat) {
  const W = 1.14, L = 0.98;
  const geo = new THREE.PlaneGeometry(W, L, 60, 60);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const zz = p.getZ(i) + L / 2; const ax = Math.abs(x);
    const mound = Math.exp(-(((ax - 0.095) / 0.075) ** 2));
    const feet = 1 + 0.5 * Math.exp(-(((zz - 0.8) / 0.07) ** 2));
    let h = 0.13 + 0.14 * mound * (1 - 0.1 * zz) * feet * smooth(0.0, 0.2, zz);
    h += 0.1 * (1 - smooth(0, 0.16, zz)); // 골반 부근은 높게
    h += 0.006 * Math.sin(zz * 38 + ax * 22) + 0.004 * Math.sin(x * 33 + zz * 9);
    h -= 0.32 * smooth(0.40, 0.57, ax); // 옆으로 늘어짐
    h -= 0.30 * smooth(0.80, 0.97, zz); // 발쪽으로 늘어짐
    p.setY(i, h);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, MATTRESS_TOP, 0.02 + L / 2);
  return m;
}

export function buildPatient() {
  const root = new THREE.Group();
  root.name = 'bedArea';
  root.position.copy(BED_POS);

  const skin = std(0xd7a183, { roughness: 0.55 });
  const skinDark = std(0xb97c66, { roughness: 0.6 });
  const hairM = std(0xd8d8d2, { roughness: 0.9 });
  const gown = std(0xffffff, { map: gownTexture(), roughness: 0.95, side: THREE.DoubleSide });
  const metal = std(0xc4ccd2, { roughness: 0.35, metalness: 0.7 });
  const darkM = std(0x2b2f33, { roughness: 0.7 });
  const plastic = std(0xeef2f4, { roughness: 0.5 });
  const railM = std(0xe7e0d1, { roughness: 0.5 }); // 크림색 난간 플라스틱
  const wood = std(0xb48b5c, { roughness: 0.7 });
  const woodInner = std(0xcaa57a, { roughness: 0.75 });

  root.add(blobShadow(1.7, 2.9, 0.5));

  // ============================================================ 침대
  const bed = new THREE.Group(); root.add(bed);
  const bedHW = new THREE.Group(); bed.add(bedHW); // GLB 병상이 로드되면 숨기는 절차적 병상 부품

  // 하부 프레임·바퀴
  for (const sx of [-1, 1]) {
    const beam = rbox(0.06, 0.06, 1.55, metal, 0.015); beam.position.set(sx * 0.34, 0.16, 0); bedHW.add(beam);
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 16), darkM);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 0.34, 0.05, sz * 0.7); bedHW.add(wheel);
      const fork = rbox(0.05, 0.07, 0.05, metal, 0.01); fork.position.set(sx * 0.34, 0.1, sz * 0.7); bedHW.add(fork);
    }
  }
  const cross = rbox(0.74, 0.05, 0.08, metal, 0.01); cross.position.set(0, 0.16, 0); bedHW.add(cross);
  const column = rbox(0.2, 0.36, 0.2, std(0x7f8b93, { metalness: 0.4, roughness: 0.5 }), 0.03); column.position.set(0, 0.34, 0); bedHW.add(column);
  const deck = rbox(0.94, 0.05, 2.05, std(0x8d98a0, { metalness: 0.4, roughness: 0.5 }), 0.012); deck.position.set(0, 0.56, 0); bedHW.add(deck);

  // 머리·발 보드 (움직이지 않음)
  const hbOuter = rbox(0.98, 0.66, 0.05, wood, 0.015); hbOuter.position.set(0, 0.92, -1.06); bedHW.add(hbOuter);
  const hbInner = rbox(0.84, 0.5, 0.058, woodInner, 0.012); hbInner.position.set(0, 0.92, -1.06); bedHW.add(hbInner);
  const fbOuter = rbox(0.98, 0.42, 0.05, wood, 0.015); fbOuter.position.set(0, 0.8, 1.06); bedHW.add(fbOuter);
  const fbInner = rbox(0.84, 0.28, 0.058, woodInner, 0.012); fbInner.position.set(0, 0.8, 1.06); bedHW.add(fbInner);

  // 매트리스: 다리 쪽(고정) + 등받이(회전)
  const mattM = std(0xdce8ee, { roughness: 0.55 });
  const legMattress = rbox(0.9, 0.16, 1.06, mattM, 0.05); legMattress.position.set(0, 0.65, 0.53); bedHW.add(legMattress);
  const backDeck = new THREE.Group(); backDeck.position.set(0, 0.65, 0); bedHW.add(backDeck);
  const backMattress = rbox(0.9, 0.16, 1.0, mattM, 0.05); backMattress.position.set(0, 0, -0.5); backDeck.add(backMattress);
  const pillow = rbox(0.44, 0.11, 0.3, std(0xffffff, { roughness: 0.95 }), 0.05); pillow.position.set(0, 0.12, -0.86); backDeck.add(pillow);
  const sheetFold = rbox(0.86, 0.035, 0.09, std(0xffffff, { roughness: 0.95 }), 0.015); sheetFold.position.set(0, MATTRESS_TOP + 0.235, 0.06); sheetFold.visible = false; bed.add(sheetFold);   // 담요가 매트리스 폭 전체를 덮으므로 허리 쪽 흰 시트 접힘은 양옆으로 비쳐 나오지 않게 숨긴다

  // 난간 (올림/내림)
  const rails = [];
  for (const x of [-0.5, 0.5]) {
    const rail = new THREE.Group();
    const top = rbox(0.045, 0.05, 1.35, plastic, 0.02); top.position.set(0, 0.3, 0); rail.add(top);
    const mid = rbox(0.03, 0.035, 1.35, plastic, 0.012); mid.position.set(0, 0.17, 0); rail.add(mid);
    for (const z of [-0.62, 0, 0.62]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 10), metal); post.position.set(0, 0.17, z); rail.add(post);
    }
    rail.position.set(x, 0.73, 0.08);
    bed.add(rail); rails.push(rail);
  }

  // 이불
  const blanketM = std(0x9ec5b3, { roughness: 1.0 });
  const blanket = buildBlanket(blanketM); bed.add(blanket);
  const pile = new THREE.Group(); pile.visible = false; bed.add(pile);
  for (const [x, z, sx, sz] of [[-0.12, 0.8, 0.28, 0.2], [0.1, 0.9, 0.24, 0.18], [0, 0.7, 0.3, 0.16]]) {
    const lump = ball(0.12, blanketM, sx / 0.12, 0.5, sz / 0.12); lump.position.set(x, MATTRESS_TOP + 0.05, z); pile.add(lump);
  }

  // ============================================================ 환자
  const patient = new THREE.Group(); bed.add(patient);

  // 몸통 (환자복)
  const torsoPivot = new THREE.Group(); patient.add(torsoPivot);
  const prof = [[0.001, 0.0], [0.12, 0.01], [0.14, 0.08], [0.135, 0.18], [0.145, 0.29], [0.163, 0.39], [0.158, 0.47], [0.125, 0.52], [0.055, 0.555], [0.001, 0.565]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), gown); torso.scale.set(1.12, 1, 0.68); torsoPivot.add(torso);
  const pelvis = ball(0.15, gown, 1.1, 0.8, 0.78); torsoPivot.add(pelvis);
  const chestSkin = ball(0.055, skin, 1, 0.8, 0.45); chestSkin.position.set(0, 0.53, 0.07); torsoPivot.add(chestSkin);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.047, 0.1, 14), skin); neck.position.y = 0.6; torsoPivot.add(neck);

  // 머리
  const head = new THREE.Group(); head.position.set(0, 0.73, 0.012); torsoPivot.add(head);
  head.add(ball(0.1, skin, 0.88, 1.12, 1.0));
  const nose = ball(0.014, skin, 0.9, 1.7, 1.3); nose.position.set(0, -0.012, 0.104); head.add(nose);
  const noseTip = ball(0.012, skinDark, 1.2, 0.9, 1.0); noseTip.position.set(0, -0.03, 0.112); head.add(noseTip);
  const lids = [];
  for (const sx of [-1, 1]) {
    const ear = ball(0.026, skin, 0.4, 1.15, 0.8); ear.position.set(sx * 0.088, -0.005, -0.005); head.add(ear);
    const eyeW = ball(0.0125, std(0xf3f3ee, { roughness: 0.3 }), 1, 0.9, 0.7); eyeW.position.set(sx * 0.034, 0.02, 0.087); head.add(eyeW);
    const iris = ball(0.0075, std(0x3a2a20, { roughness: 0.3 }), 1, 1, 0.5); iris.position.set(sx * 0.034, 0.02, 0.0935); head.add(iris);
    const lid = ball(0.0138, skinDark, 1, 0.55, 0.8); lid.position.set(sx * 0.034, 0.03, 0.0865); head.add(lid); lids.push(lid);
    const cheek = ball(0.03, skin, 1.1, 0.8, 0.5); cheek.position.set(sx * 0.052, -0.03, 0.078); head.add(cheek);
  }
  const browL = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.034, 4, 8), hairM); browL.rotation.z = Math.PI / 2; browL.position.set(0.034, 0.05, 0.088); head.add(browL);
  const browR = browL.clone(); browR.position.x = -0.034; head.add(browR);
  for (const y of [0.074, 0.064]) { // 이마 주름
    const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.0018, 0.05, 2, 6), skinDark); w.rotation.z = Math.PI / 2; w.position.set(0, y, 0.083); w.scale.z = 0.5; head.add(w);
  }
  // 턱·입
  const lipM = std(0xa8605a, { roughness: 0.5 });
  const lipUp = ball(0.016, lipM, 1.5, 0.45, 0.6); lipUp.position.set(0, -0.031, 0.088); head.add(lipUp);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.045, 0.02); head.add(jaw);
  const chin = ball(0.045, skin, 0.95, 0.62, 0.9); chin.position.set(0, -0.025, 0.045); jaw.add(chin);
  const mouthInside = ball(0.017, std(0x3a1414, { roughness: 0.9 }), 1.3, 0.35, 0.5); mouthInside.position.set(0, 0.006, 0.078); jaw.add(mouthInside);
  const lipLow = ball(0.016, lipM, 1.5, 0.45, 0.6); lipLow.position.set(0, 0.0, 0.083); jaw.add(lipLow);
  const stubble = ball(0.05, std(0xbfa89a, { roughness: 1, transparent: true, opacity: 0.45 }), 0.95, 0.62, 0.92); stubble.position.set(0, -0.025, 0.048); jaw.add(stubble);
  // 머리카락
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.104, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairM);
  hair.scale.set(0.9, 1.12, 1.0); hair.position.set(0, 0.006, -0.012); hair.rotation.x = -0.12; head.add(hair);
  for (const sx of [-1, 1]) { const tuft = ball(0.03, hairM, 0.7, 1.1, 1); tuft.position.set(sx * 0.08, 0.025, -0.022); head.add(tuft); }

  // 팔
  function buildArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.2, 0.5, 0); torsoPivot.add(shoulder);
    shoulder.add(ball(0.056, gown, 1, 1, 1));
    shoulder.add(limb(0.047, 0.039, 0.28, skin));
    shoulder.add(limb(0.058, 0.054, 0.13, gown)); // 소매
    const elbow = new THREE.Group(); elbow.position.y = -0.28; shoulder.add(elbow);
    elbow.add(ball(0.04, skin));
    elbow.add(limb(0.039, 0.03, 0.25, skin));
    const wrist = new THREE.Group(); wrist.position.y = -0.25; elbow.add(wrist);
    const palm = rbox(0.075, 0.08, 0.028, skin, 0.012); palm.position.y = -0.045; wrist.add(palm);
    const fingers = new THREE.Group(); fingers.position.y = -0.085; fingers.rotation.x = -0.45; wrist.add(fingers);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.045, 3, 6), skin); f.position.set(-0.027 + i * 0.018, -0.03, 0); fingers.add(f);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.04, 3, 6), skin); thumb.position.set(side * -0.042, -0.04, 0.02); thumb.rotation.z = side * 0.5; wrist.add(thumb);
    return { shoulder, elbow, wrist };
  }
  const rArm = buildArm(-1); // 환자 오른팔 (출혈·정맥주사)
  const lArm = buildArm(+1); // 환자 왼팔 (편마비 쪽)

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.006, 8, 18), std(0xffffff, { roughness: 0.5 })); // 환자 팔찌
  band.rotation.x = Math.PI / 2; band.position.y = -0.235; lArm.elbow.add(band);

  // 출혈·거즈·필름·카테터 허브 (오른 아래팔)
  const blood = ball(0.028, std(0xb3121a, { roughness: 0.25, emissive: 0x3a0000 }), 1.1, 1.8, 0.45); blood.position.set(0, -0.12, 0.034); rArm.elbow.add(blood);
  const smear = ball(0.02, std(0x8a0e14, { roughness: 0.4 }), 0.8, 2.2, 0.3); smear.position.set(0.012, -0.17, 0.03); rArm.elbow.add(smear);
  const gauze = rbox(0.078, 0.075, 0.03, std(0xffffff, { roughness: 1 }), 0.01); gauze.position.set(0, -0.12, 0.04); gauze.visible = false; rArm.elbow.add(gauze);
  const tape = rbox(0.1, 0.014, 0.032, std(0xe8dfc9, { roughness: 1 }), 0.004); tape.position.set(0, -0.12, 0.041); tape.visible = false; rArm.elbow.add(tape);
  const film = rbox(0.085, 0.1, 0.012, std(0xdff0ff, { transparent: true, opacity: 0.45, roughness: 0.2 }), 0.004); film.position.set(0, -0.15, 0.04); film.visible = false; rArm.elbow.add(film);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.03, 10), std(0x2d7fd6, { roughness: 0.4 })); hub.rotation.x = Math.PI / 2; hub.position.set(0, -0.14, 0.055); hub.visible = false; rArm.elbow.add(hub);
  const ivPort = new THREE.Object3D(); ivPort.position.set(0, -0.14, 0.07); rArm.elbow.add(ivPort);

  // 다리 (이불 아래; 앉을 때 무릎이 굽는다)
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.09, -0.06, 0); hip.rotation.x = -Math.PI / 2; patient.add(hip);
    hip.add(ball(0.075, gown, 1, 1, 1));
    hip.add(limb(0.075, 0.056, 0.45, gown));
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    knee.add(ball(0.056, gown, 1, 1, 1));
    knee.add(limb(0.054, 0.04, 0.42, gown));
    const foot = ball(0.045, skin, 0.9, 0.8, 2.3); foot.position.set(0, -0.44, 0.07); knee.add(foot);
    legs.push({ hip, knee });
  }

  // ============================================================ Foley·소변주머니
  const tubeM = std(0xe7eef1, { transparent: true, opacity: 0.38, roughness: 0.12, depthWrite: false }); // 소변줄: 안이 비쳐 보이는 투명 튜브
  // 소변줄은 바지 허리(왼쪽 옆구리 앞)에서 나와 침대 옆으로 내려간다
  const FOLEY_TAIL = [[0.36, 0.855, -0.12], [0.405, 0.815, 0.0], [0.44, 0.775, 0.1], [0.468, 0.735, 0.2], [0.5, 0.64, 0.24], [0.56, 0.5, 0.3]]; // 허리 쪽 → 소변백 유입관 (GLB 소변백이 로드되면 끝점을 바꾼다)
  const foleyPts = (tail) => [[0.15, 0.975, -0.25], [0.26, 0.965, -0.2], ...tail];
  const foleyKinkPts = (tail) => [[0.15, 0.975, -0.25], [0.2, 0.97, -0.21], [0.19, 1.03, -0.19], [0.26, 0.955, -0.17], ...tail];
  const foleyOk = tube(foleyPts(FOLEY_TAIL), 0.0055, tubeM, 40);
  const foleyKink = tube(foleyKinkPts(FOLEY_TAIL), 0.0055, tubeM, 40);
  bed.add(foleyOk, foleyKink);
  const kinkMark = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.007, 8, 20), std(0xff8a1f, { emissive: 0x663300 }));
  kinkMark.position.set(0.19, 1.0, -0.19); kinkMark.rotation.y = Math.PI / 2; bed.add(kinkMark);

  // 소변주머니(2000 mL 소변백): 투명 비닐 + 파란 눈금·글자 인쇄, 파란 클램프, 아래쪽 T자 배출구. 앞면이 +z(간호사 쪽)
  const BW = 0.19, BH = 0.28;
  const bagGroup = new THREE.Group(); bagGroup.position.set(0.58, 0.3, 0.5); bagGroup.scale.setScalar(1.2); bed.add(bagGroup);
  const bagTex = labelTexture((g, w, h) => {
    g.clearRect(0, 0, w, h);
    const B = '#2a49b0';
    g.strokeStyle = 'rgba(120,135,150,0.7)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); // 열접착 테두리
    g.fillStyle = B; g.font = 'bold 30px sans-serif'; g.textAlign = 'left';
    g.fillText('URINE', 24, 92); g.fillText('DRAINAGE', 24, 126); g.fillText('BAG', 24, 160);
    g.font = '15px sans-serif'; g.fillText('REF  U-2000', 24, 196); g.fillText('(2000 mL)', 24, 216);
    g.strokeStyle = B; g.lineWidth = 2; g.font = '13px sans-serif';
    g.strokeRect(24, 250, 118, 26); g.fillText('NAME', 28, 245);
    g.strokeRect(24, 308, 118, 26); g.fillText('ROOM / DATE', 28, 303);
    // 눈금 (가운데)
    const gx = 218; g.lineWidth = 2;
    g.beginPath(); g.moveTo(gx, 70); g.lineTo(gx, h - 70); g.stroke();
    for (let i = 0; i <= 20; i++) {
      const y = h - 70 - (i / 20) * (h - 140);
      g.beginPath(); g.moveTo(gx, y); g.lineTo(gx + (i % 4 === 0 ? 26 : 14), y); g.stroke();
      if (i % 4 === 0 && i > 0) { g.font = '14px sans-serif'; g.fillText(String(i * 100), gx + 32, y + 5); }
    }
    // 오른쪽 위 타원 안내 라벨
    g.fillStyle = B; g.beginPath(); g.roundRect(306, 70, 62, 190, 31); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center';
    ['소변', '배액', '주머니', '', '용량', '2000', 'mL'].forEach((t, i) => g.fillText(t, 337, 110 + i * 22));
  }, 384, 576);
  const bagPlastic = std(0xeaf1f5, { transparent: true, opacity: 0.45, roughness: 0.2, side: THREE.DoubleSide });
  bagGroup.add(rbox(BW, BH, 0.014, bagPlastic, 0.006));
  const urine = rbox(BW - 0.016, 1, 0.01, std(0xe6c53a, { transparent: true, opacity: 0.85, roughness: 0.2 }), 0.003); urine.position.set(0, -0.13, 0.002); bagGroup.add(urine);
  const bagScale = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshBasicMaterial({ map: bagTex.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); bagScale.position.z = 0.0085; bagGroup.add(bagScale);
  // 걸이 탭 + 고리
  const hangTab = rbox(0.05, 0.018, 0.012, std(0xf2f5f7, { roughness: 0.6 }), 0.004); hangTab.position.set(0, BH / 2 + 0.008, 0); bagGroup.add(hangTab);
  const bagHook = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 14, Math.PI), metal); bagHook.position.set(0, BH / 2 + 0.028, 0); bagGroup.add(bagHook);
  // 위쪽 투명 유입관(우측 파란 클램프) — Foley 관이 여기에 연결된다
  const inlet = tube([[0.075, BH / 2 + 0.03, 0.004], [0.075, BH / 2 - 0.01, 0.01], [0.04, BH / 2 - 0.035, 0.012], [-0.04, BH / 2 - 0.035, 0.012], [-0.07, BH / 2 - 0.06, 0.012]], 0.0042, tubeM, 24); bagGroup.add(inlet);
  const clamp = rbox(0.03, 0.012, 0.012, std(0x2a49b0, { roughness: 0.5 }), 0.003); clamp.position.set(0.075, BH / 2 - 0.02, 0.012); bagGroup.add(clamp);
  // 아래쪽 흰색 T자 배출구(왼쪽)
  const white = std(0xf4f6f7, { roughness: 0.5 });
  const valveV = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.04, 10), white); valveV.position.set(-0.07, -BH / 2 - 0.018, 0.004); bagGroup.add(valveV);
  const valveH = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 10), white); valveH.rotation.z = Math.PI / 2; valveH.position.set(-0.062, -BH / 2 - 0.036, 0.004); bagGroup.add(valveH);
  let urineLevel = 0.02;
  let ubag = null; // GLB 소변백이 로드되면 { urine, floor, h(level) }

  // ============================================================ 수액 폴대·펌프
  const pole = new THREE.Group(); pole.position.set(-0.86, 0, 0.1); root.add(pole);
  const poleHW = new THREE.Group(); pole.add(poleHW); // GLB 폴대·수액백이 로드되면 숨기는 절차적 부품
  // 낙상주의 표지: 폴대 중간(펌프 위)에 고리로 걸어 둔다 (정면 = +z, 펌프와 같은 방향)
  {
    const SW = 0.15; const SH = SW * 451 / 320; const SY = 1.66; const SZ = 0.03;
    const sign = new THREE.Group(); sign.position.set(0, SY, SZ); pole.add(sign);
    const tex = new THREE.TextureLoader().load(new URL('../assets/fall-sign.png', import.meta.url).href);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.6 }));
    sign.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.6, color: 0xd8c000 }));
    back.rotation.y = Math.PI; back.position.z = -0.002; sign.add(back);
    // 표지 위 구멍을 지나 폴대를 감는 고리
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0035, 8, 24), metal);
    ring.rotation.x = Math.PI / 2; ring.position.set(0, SH / 2 - 0.012, -SZ); sign.add(ring);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 8), metal);
    strap.rotation.x = Math.PI / 2; strap.position.set(0, SH / 2 - 0.012, -SZ / 2); sign.add(strap);
  }
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.85, 12), metal); stand.position.y = 0.95; poleHW.add(stand);
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.Group(); arm.rotation.y = (i / 5) * Math.PI * 2; poleHW.add(arm);
    const leg = rbox(0.28, 0.025, 0.04, metal, 0.01); leg.position.set(0.14, 0.05, 0); arm.add(leg);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), darkM); w.rotation.x = Math.PI / 2; w.position.set(0.27, 0.03, 0); arm.add(w);
  }
  const hookBar = rbox(0.34, 0.02, 0.02, metal, 0.008); hookBar.position.y = 1.86; poleHW.add(hookBar);
  function ivBag(x, w, h, color) {
    const g = new THREE.Group(); g.position.set(x, 1.86 - h / 2 - 0.04, 0.0); poleHW.add(g);
    g.add(rbox(w, h, 0.035, std(0xeaf4fb, { transparent: true, opacity: 0.55, roughness: 0.15 }), 0.012));
    const fluid = rbox(w * 0.86, h * 0.78, 0.028, std(color, { transparent: true, opacity: 0.8, roughness: 0.2 }), 0.01); fluid.position.y = -h * 0.06; g.add(fluid);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.22), new THREE.MeshBasicMaterial({ color: 0xffffff })); label.position.set(0, h * 0.22, 0.019); g.add(label);
  }
  ivBag(-0.08, 0.13, 0.24, 0xcfe8ff); // NS
  ivBag(0.09, 0.1, 0.17, 0xfff3c4); // ceftriaxone
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 12), std(0xdff0ff, { transparent: true, opacity: 0.5, roughness: 0.1 }));
  chamber.position.set(-0.08, 1.5, 0.0); poleHW.add(chamber);
  const chamberDrop = ball(0.006, std(0xbfe3ff, { roughness: 0.1 })); pole.add(chamberDrop);
  const dropAt = { x: -0.08, y: 1.52 };
  // 펌프
  const pump = new THREE.Group(); pump.position.set(0, 1.18, 0.03); pole.add(pump);
  pump.add(rbox(0.15, 0.2, 0.1, std(0xdfe5e8, { roughness: 0.5 }), 0.015));
  const pumpTex = labelTexture(() => {}, 160, 100);
  function drawPump(running) {
    const g = pumpTex.ctx; g.fillStyle = '#0b1b12'; g.fillRect(0, 0, 160, 100);
    g.textAlign = 'center';
    g.fillStyle = running ? '#53f08a' : '#ff8a7a'; g.font = 'bold 30px monospace';
    g.fillText('40 mL/h', 80, 34); // 주입 속도는 정지 중에도 계속 보인다
    g.font = 'bold 17px monospace'; g.fillStyle = running ? '#9ff0bb' : '#ff5a4a';
    g.fillText(running ? 'RUNNING' : '■ STOPPED', 80, 60);
    g.font = '13px monospace'; g.fillStyle = running ? '#7fcf9b' : '#e0a09a';
    g.fillText('VTBI 500 mL', 80, 84);
    pumpTex.tex.needsUpdate = true;
  }
  drawPump(true);
  const pumpScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.07), new THREE.MeshBasicMaterial({ map: pumpTex.tex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); pumpScreen.position.set(0, 0.04, 0.052); pump.add(pumpScreen);
  const ledM = new THREE.MeshBasicMaterial({ color: 0x40ff80 });
  const led = ball(0.007, ledM); led.position.set(0.05, -0.06, 0.052); pump.add(led);
  let pumpState = true;
  // 튜브 (펌프 → 환자): 끝점이 바뀔 때만 다시 만든다
  const ivTube = new THREE.Mesh(tubeGeo([[0, 0, 0], [0, -0.1, 0], [0, -0.2, 0.1]], 0.0042), std(0xdff0ff, { transparent: true, opacity: 0.8, roughness: 0.2 })); root.add(ivTube);
  const ivFreeEnd = new THREE.Object3D(); ivFreeEnd.position.set(-0.36, MATTRESS_TOP + 0.012, 0.12); bed.add(ivFreeEnd);
  const ivFreeHub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.03, 8), std(0x2d7fd6)); ivFreeHub.rotation.z = Math.PI / 2; ivFreeEnd.add(ivFreeHub);
  const pumpOut = new THREE.Vector3(pole.position.x, 1.07, pole.position.z + 0.04);
  const drip = ball(0.008, std(0xbfe3ff, { roughness: 0.1 })); root.add(drip);
  const lastEnd = new THREE.Vector3(1e9, 0, 0);
  const tmpV = new THREE.Vector3(); const tmpV2 = new THREE.Vector3(); const yellow = new THREE.Color(0xf3e08a); const clear = new THREE.Color(0xe7eef1);

  function retubeIV(end) {
    if (end.distanceToSquared(lastEnd) < 1e-6) return;
    lastEnd.copy(end);
    // 펌프 아래에서 곧게 내려오다가 중력에 따라 완만하게 늘어져 손으로 — 꺾임 없이 한 줄
    const at = (t, sag) => { const q = pumpOut.clone().lerp(end, t); q.y -= sag * Math.sin(Math.PI * t); return q; };
    const p1 = pumpOut.clone(); p1.y -= 0.06;
    const pts = [pumpOut, p1, at(0.3, 0.14), at(0.55, 0.12), at(0.8, 0.06), end];
    const geo = tubeGeo(pts, 0.0042, 28);
    ivTube.geometry.dispose(); ivTube.geometry = geo;
  }

  // ============================================================ 환시 (환자에게만 보이는 벌레)
  const bugs = new THREE.Group();
  const bugM = std(0x1c1c1c, { transparent: true, opacity: 0.75 });
  for (let i = 0; i < 9; i++) { const b = ball(0.03, bugM, 1.3, 0.6, 1); b.userData.ph = i * 1.7; bugs.add(b); }
  bugs.position.set(1.7, 2.45, -1.05); // root 기준 (월드 x 1.7, y 2.45, z -2.35)
  bugs.visible = false; root.add(bugs);

  // ============================================================ 출혈이 시트에 번지는 자국
  // 데칼: 진한 핏덩이 + 둘레로 스며든 연한 분홍 얼룩 (불규칙한 모양, 시트 위에 납작하게 깔린다)
  const stainTexs = [0, 1, 2].map((seed) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    let r = 1234 + seed * 777; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const blob = (x, y, rad, a0, col) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${col},${a0})`); gr.addColorStop(0.6, `rgba(${col},${a0 * 0.75})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    };
    for (let i = 0; i < 9; i++) blob(128 + (rnd() - 0.5) * 70, 128 + (rnd() - 0.5) * 70, 55 + rnd() * 40, 0.32, '196,64,70'); // 스며든 가장자리
    for (let i = 0; i < 7; i++) blob(128 + (rnd() - 0.5) * 46, 128 + (rnd() - 0.5) * 46, 32 + rnd() * 26, 0.7, '150,18,26');
    for (let i = 0; i < 4; i++) blob(128 + (rnd() - 0.5) * 24, 128 + (rnd() - 0.5) * 24, 20 + rnd() * 14, 0.9, '88,6,14'); // 가운데 진한 핏덩이
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.28; const d = 70 + rnd() * 40; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 6 + rnd() * 8, 0.8, '140,14,22'); } // 튄 방울
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  const stainMat = (i) => new THREE.MeshStandardMaterial({ map: stainTexs[i % 3], transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const sheetStains = []; // { m, size, grow, at }
  let sheetY = null;
  function addStain(x, z, size, i, rot = 0, ar = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), stainMat(i));
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0, z); m.renderOrder = 3; m.visible = false; bed.add(m);
    const st = { m, size, ar, shown: 0 }; sheetStains.push(st); return st;
  }
  let bloodAmt = 0.45; let wasBleeding = false; let dripT = 0; let dripN = 0;
  let bloodSite = null; // 오른 손등 정맥주사 부위 (GLB 환자가 로드되면 지정)
  let bloodMat = null;
  const fixedStains = [ // 환자 오른쪽(-x) 엉덩이·허벅지 옆 시트: [x, z, 크기, 나타나는 번짐 정도]
    [addStain(-0.29, 0.02, 0.11, 0, 0.3, 1.5), 0.0], [addStain(-0.27, 0.26, 0.12, 1, 2.2, 1.7), 0.3], [addStain(-0.31, 0.5, 0.10, 2, 0.9, 1.4), 0.5], [addStain(-0.28, 0.72, 0.08, 1, 1.6, 1.3), 0.7],
  ];

  // ============================================================ 상태
  let talk = 0; let blink = 0; let nextBlink = 2;
  let bedY = -0.22; const railY = [0, -0.36]; // 시작 상태: 침대 최저, 오른쪽(rails[0]) 난간만 올림
  const HEAD_UP = Math.PI / 6;   // 침대 상체 올림 30°
  const cur = { a: HEAD_UP, torso: -(Math.PI / 2 - HEAD_UP), yaw: 0, knee: 0, hx: 0, hz: -0.15 };
  const T = {
    half: { a: HEAD_UP, torso: -(Math.PI / 2 - HEAD_UP), yaw: 0, knee: 0, hx: 0, hz: -0.15 },
    lying: { a: 0.12, torso: -(Math.PI / 2 - 0.12), yaw: 0, knee: 0, hx: 0, hz: -0.02 },
    edge: { a: 0.4, torso: -0.03, yaw: Math.PI / 2, knee: Math.PI / 2, hx: 0.2, hz: 0.4 },
  };
  const ARM_OUT = 0.72;
  const RAIL_IN = 0.43; const _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(); // 팔끝이 넘지 말아야 할 x(침대 난간 안쪽 면에서 팔 두께만큼 안쪽) // 양팔을 몸통에서 바깥으로 벌려 팔이 몸통과 겹치지 않게
  const state = { time: 0, frame: 0 };
  let hipY = MATTRESS_TOP + 0.115;
  let footBlanket = null;

  // ============================================================ GLB 에셋 (로드되면 절차적 모델을 대체)
  const ASSET_URL = new URL('../assets/', import.meta.url);
  const qs = new URLSearchParams(location.search);
  let man = null; let manGroup = null; let backrest = null; let glbBags = false;
  let cuffObj = null; let cuffHose = null; let cuffHoseSrc = null; let hoseT = 0; let spoT = 0; let spoHose = null; let spoHoseSrc = null;
  const MON_PORT = new THREE.Vector3(1.22, 1.22, -0.16); const MON_PORT_SPO = new THREE.Vector3(1.22, 1.16, -0.22); // 활력징후 모니터 옆면 포트 (root 좌표)
  const HQ = (side) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side > 0 ? -Math.PI / 2 : Math.PI / 2); // 팔을 아래로 늘어뜨리는 회전
  const qSh = new THREE.Quaternion(); const qEl = new THREE.Quaternion(); const eul = new THREE.Euler();
  const handLoader = new GLTFLoader();
  // 환경맵이 없으므로 금속성은 끄고(검게 보임) 텍스처 질감만 쓴다
  const matte = (scene) => scene.traverse((o) => { if (o.isMesh) { const m = o.material; m.metalness = 0; m.metalnessMap = null; m.roughness = 0.75; m.needsUpdate = true; } });
  const loadGLB = (name) => handLoader.loadAsync(new URL(name, ASSET_URL).href).then((g) => { matte(g.scene); return g; });

  async function upgrade() {
    const tasks = [];
    // 병상
    tasks.push(loadGLB('bed.glb').then((g) => {
      const m = g.scene; m.scale.setScalar(1.06); m.rotation.y = Math.PI / 2; m.position.y = 0.53;
      bed.add(m); bedHW.visible = false;
      // 침대: 에나멜처럼 번쩍이지 않게, 면(코튼) 시트처럼 광택 없는 질감으로
      m.traverse((o) => { if (!o.isMesh) return; for (const mt of [].concat(o.material)) {
        mt.roughness = 1; mt.roughnessMap = null; mt.metalness = 0; mt.metalnessMap = null;
        if ('clearcoat' in mt) { mt.clearcoat = 0; mt.clearcoatMap = null; }
        if ('specularIntensity' in mt) mt.specularIntensity = 0.15;
        if ('envMapIntensity' in mt) mt.envMapIntensity = 0.25;
        if ('sheen' in mt) mt.sheen = 0;
        mt.needsUpdate = true; } });
      try { // 매트리스 윗면 높이(침대 좌표): 위에서 아래로 쏜 광선으로 잰다
        root.updateMatrixWorld(true);
        const rc = new THREE.Raycaster(bed.localToWorld(new THREE.Vector3(-0.25, 2.5, 0.3)), new THREE.Vector3(0, -1, 0));
        const hit = rc.intersectObject(m, true)[0];
        if (hit) sheetY = bed.worldToLocal(hit.point.clone()).y;
      } catch (e) { /* 실패하면 MATTRESS_TOP 사용 */ }
      backrest = new THREE.Group(); backrest.visible = false; bed.add(backrest);
      const wedge = rbox(0.36, 0.46, 0.1, std(0xcfdbe3, { roughness: 0.75 }), 0.04); wedge.position.set(0, 0.25, -0.31); backrest.add(wedge); // 환자 등 뒤에 완전히 가려지는 좁은 받침(옆·뒤에서 판이 보이지 않게)
    }));
    // 거치형 손소독제(A 병실과 같은 방식): 침대 발치 풋보드 바깥면 오른쪽 끝(발치에서 봤을 때 오른쪽)에 철제 거치대로 고정
    tasks.push(loadGLB('sanitizer_bed.glb').then((gl) => {
      root.updateMatrixWorld(true);
      const g = new THREE.Group(); g.name = 'bedSanitizer';
      const KS = 0.5;                       // 크기: 병 높이 약 0.15 m (이전 1/3 크기의 1.5배)
      const FACE_Z = -0.215, TOP_Y = 1.02;  // 풋보드 바깥면 z(이 면보다 안쪽으로 조금 파고들게 붙인다), 풋보드 윗선 y (월드)
      g.scale.setScalar(KS);
      const sc = gl.scene, box = new THREE.Box3().setFromObject(sc), k = 0.30 / (box.max.y - box.min.y), c = box.getCenter(new THREE.Vector3());
      // 펌프 머리(노즐 포함)를 위로 들어 올려 '펌핑 전' 상태로: 목(기둥)이 길게 드러나고 머리는 높이 떠 있다
      const HEAD_Y0 = 0.77, HEAD_Y1 = 0.855, DY = 0.17;
      sc.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry = o.geometry.clone();
        const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i);
          if (y >= HEAD_Y1) P.setY(i, y + DY);
          else if (y > HEAD_Y0) P.setY(i, HEAD_Y0 + (y - HEAD_Y0) * (HEAD_Y1 + DY - HEAD_Y0) / (HEAD_Y1 - HEAD_Y0));
        }
        P.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
      });
      const topG = 0.222 + DY * k;           // 머리 윗끝 높이(g 좌표)
      const BR = 0.051, PT = 0.006;          // 병 몸통 반지름, 고정판 두께(g 좌표)
      g.position.copy(bed.worldToLocal(new THREE.Vector3(0.40, TOP_Y - topG * KS, FACE_Z + (BR + PT + 0.001) * KS))); // 머리 윗끝 = 풋보드 윗선, 고정판 뒷면 = 풋보드 면
      const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4aa, metalness: 0.55, roughness: 0.35 });
      const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
      add(new THREE.BoxGeometry(0.13, 0.13, PT + 0.004), steel, 0, -0.012, -(BR + PT / 2 + 0.001 + 0.002)); // 풋보드에 대는 고정판(병 뒷면에 밀착)
      for (const sx of [-0.05, 0.05]) add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0x4f5a60 }), sx, 0.03, -(BR + PT + 0.004)).rotation.x = Math.PI / 2;
      add(new THREE.TorusGeometry(BR + 0.003, 0.004, 8, 28), steel, 0, 0.012, 0).rotation.x = Math.PI / 2;      // 병을 잡는 링(몸통 바깥)
      add(new THREE.BoxGeometry(0.02, 0.008, 0.006), steel, 0, 0.012, -(BR + 0.003));                          // 링-고정판 연결대
      add(new THREE.CylinderGeometry(BR + 0.003, BR + 0.003, 0.004, 24), steel, 0, -0.08, 0);                  // 병 받침
      for (const sa of [-1, 1]) add(new THREE.CylinderGeometry(0.0025, 0.0025, 0.093, 6), steel, sa * (BR + 0.003), -0.034, 0);
      sc.scale.setScalar(k); sc.position.set(-c.x * k, -box.min.y * k - 0.078, -c.z * k);   // 바닥 가운데가 원점
      const mdl = new THREE.Group(); mdl.add(sc); g.add(mdl);
      bed.add(g);
    }));
    // 침상 난간: 실물 병원 침대처럼 크림색 플라스틱 판 2장(머리 쪽 큰 판 + 발 쪽 손잡이 판), 둥근 손잡이 구멍, 바깥면에 침대 조작 리모컨 패널
    rails.forEach((r, i) => {
      r.clear();
      const side = i === 0 ? -1 : 1;                       // rails[0]: x -0.5(환자 오른쪽), rails[1]: x +0.5
      const holder = new THREE.Group(); holder.rotation.y = side * Math.PI / 2; r.add(holder);
      r.position.z = 0.05;
      // 판 좌표: x = 길이 방향(홀더 회전 후 월드 z와 -side 비례), y = 높이(매트리스 기준)
      const lx = (z) => -side * (z - 0.05);
      const plate = (z0, z1, yb, yt, hole) => {
        const x0 = Math.min(lx(z0), lx(z1)), x1 = Math.max(lx(z0), lx(z1));
        const sh = roundedShape(x0, yb, x1 - x0, yt - yb, 0.07);
        sh.holes.push(roundedPath(x0 + hole[0], yb + hole[1], hole[2], hole[3], Math.min(hole[2], hole[3]) / 2 - 0.001));
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 5, curveSegments: 28 });
        geo.translate(0, 0, -0.009);
        const m = new THREE.Mesh(geo, railM); holder.add(m); return { x0, x1 };
      };
      // 실물 비율: 낮고 길쭉한 판. 머리 쪽은 크게 뚫린 고리형(루프) 난간, 발 쪽은 길쭉한 손잡이 홈이 난 판
      plate(-0.72, 0.12, -0.12, 0.27, [0.10, 0.075, 0.64, 0.19]);
      const ft = plate(0.36, 0.95, -0.12, 0.23, [0.07, 0.115, 0.45, 0.075]); // 머리 쪽 판과의 사이(0.12~0.36)를 비워 소변백을 걸 자리로 쓴다
      holder.position.y = 0; // 판 아래쪽이 매트리스 옆면을 덮는다
    });
    // 수액 폴대 + 수액백(튜브 일체형) + 주입 펌프
    tasks.push(Promise.all([Promise.resolve(null), loadGLB('bag2.glb'), loadGLB('pump.glb')]).then(([pg, bg, pu]) => {
      // 수액 폴대: 실물처럼 가는 크롬 기둥 + 끝이 말린 4갈래 걸이 + 슬라이드 고정 칼라/나사 + 회색 5발 받침(바퀴). 전부 매끈한 곡면
      pole.add(buildIVPole()); poleHW.visible = false;
      glbBags = true;
      const plasticTube = std(0xe9f3f7, { transparent: true, opacity: 0.8, roughness: 0.25 });
      // 수액백: 폴대 갈고리에 걸고, 백에 붙은 줄 끝(루어)에서 펌프 입구까지 짧게 이어 준다
      const hookY = IVP_TOP - 0.03;   // 걸이 갈고리 높이
      const sP = 0.16; const pcx = 0.30 * sP; const pcy = 1.20; // 펌프: 크기 2/3, 화면 높이가 앉은 환자 어깨(약 1.27 m) 정도 // 펌프 크기·위치 (모델 클램프가 -x쪽)
      const pumpIn = new THREE.Vector3(pcx + 0.24 * sP, pcy + 0.74 * sP, -0.0145); // 펌프 윗면(본체 안쪽) 입구
      [[IVP_AX + 0.113, 0.277]].forEach(([x, sc], i) => {
        const b = bg.scene.clone(true); b.scale.setScalar(sc);
        const y = hookY - 0.93 * sc; b.position.set(x, y, 0); pole.add(b);
        // 백에 붙은 줄 끝의 연결부(루어)를 잘라 내고, 같은 굵기의 줄 하나로 곧장 펌프 윗면까지 이어 준다 (중간 연결잭 없음)
        root.updateMatrixWorld(true);
        const CUT_Y = 1.43; const endW = new THREE.Vector3(); let endN = 0; const v = new THREE.Vector3();
        b.traverse((o) => {
          if (!o.isMesh || !o.geometry.index) return;
          const pos = o.geometry.attributes.position, idx = o.geometry.index.array, wy = new Float32Array(pos.count);
          for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); wy[k] = v.y; if (v.y >= CUT_Y && v.y < CUT_Y + 0.012) { endW.add(v); endN++; } }
          const keep = [];
          for (let k = 0; k < idx.length; k += 3) if ((wy[idx[k]] + wy[idx[k + 1]] + wy[idx[k + 2]]) / 3 >= CUT_Y) keep.push(idx[k], idx[k + 1], idx[k + 2]);
          o.geometry = o.geometry.clone(); o.geometry.setIndex(keep);
        });
        if (endN) endW.multiplyScalar(1 / endN); else endW.set(0, CUT_Y, 0);
        const e = pole.worldToLocal(endW);
        const pts = [e, new THREE.Vector3(e.x, e.y - 0.035, e.z), new THREE.Vector3((e.x + pumpIn.x) / 2, (e.y + pumpIn.y) / 2 + 0.005, (e.z + pumpIn.z) / 2), new THREE.Vector3(pumpIn.x, pumpIn.y + 0.035, pumpIn.z), pumpIn];
        pole.add(tube(pts, 0.0042, plasticTube, 24));
        if (i === 0) { dropAt.x = x; dropAt.y = y + 0.12 * sc; }
      });
      // 펌프: 폴대에 클램프로 고정 (모델 클램프가 -x쪽)
      pu.scene.scale.setScalar(sP);
      pump.position.set(pcx, pcy, 0.0);
      pu.scene.updateMatrixWorld(true); // 부모 없이 계산해서 펌프 로컬 좌표로 화면 깊이를 구한다
      const rc = new THREE.Raycaster(new THREE.Vector3(0.23 * sP, 0.42 * sP, 5), new THREE.Vector3(0, 0, -1));
      const hit = rc.intersectObject(pu.scene, true)[0];
      const zF = hit ? hit.point.z : 0.33 * sP;
      // 펌프 본체에 붙어 있던 위·아래 줄 토막(연결잭처럼 보이던 부분)을 없애고, 줄이 본체에서 바로 나오게 한다
      pu.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry.index) return;
        const M = new THREE.Matrix4(); for (let n = o; n && n !== pu.scene; n = n.parent) { n.updateMatrix(); M.premultiply(n.matrix); }
        const pos = o.geometry.attributes.position, idx = o.geometry.index.array, my = new Float32Array(pos.count), vv = new THREE.Vector3();
        for (let k = 0; k < pos.count; k++) { vv.fromBufferAttribute(pos, k).applyMatrix4(M); my[k] = vv.y; }
        const keep = [];
        for (let k = 0; k < idx.length; k += 3) { const cy = (my[idx[k]] + my[idx[k + 1]] + my[idx[k + 2]]) / 3; if (cy <= 0.81 && cy >= -0.46) keep.push(idx[k], idx[k + 1], idx[k + 2]); }
        o.geometry = o.geometry.clone(); o.geometry.setIndex(keep);
      });
      pump.children.forEach((c) => { c.visible = false; }); pump.add(pu.scene);
      pumpScreen.geometry.dispose(); pumpScreen.geometry = new THREE.PlaneGeometry(0.36 * sP, 0.3 * sP);
      pumpScreen.position.set(0.23 * sP, 0.42 * sP, zF + 0.004); pumpScreen.visible = true; pump.add(pumpScreen);
      led.position.set(0.0, 0.66 * sP, zF + 0.002); led.scale.setScalar(0.6); led.visible = true; pump.add(led);
      pumpOut.set(pole.position.x + pcx + 0.24 * sP, pcy - 0.38 * sP, pole.position.z + 0.0125);
      lastEnd.set(1e9, 0, 0);
    }));
    // 소변백: 걸이·유입관·배출구·표본채취구가 일체형인 2000 mL 모델. 절차형 소변주머니를 대체하고 Foley를 유입관 끝에 이어 준다
    tasks.push(loadGLB('ubag.glb').then((g) => {
      const S = 0.58; const C = [-0.11, 0.035, 0]; // 모델 몸통 중심(모델 좌표)과 배율. 몸통 높이 약 0.34 m
      let src = null; g.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      const geo = src.geometry; const pos = geo.attributes.position; const idx = geo.index.array;
      // 몸통(반투명 비닐)과 나머지(걸이·관·클램프·배출구, 불투명)로 삼각형을 나눈다
      const bodyI = []; const restI = [];
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i], b = idx[i + 1], c = idx[i + 2];
        const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3; const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
        const inBody = cx < 0.062 && cy > -0.262 && cy < 0.33;
        if (!inBody && cx > 0.10 && cy > -0.3) continue; // 자체 유입관 루프 제거
        if (!inBody && cx > -0.03 && cy > 0.28 && cy < 0.5) continue; // 윗면 유입구 쪽 꺾인 관 토막 제거(걸이는 x<-0.04라 유지)
        if (!inBody && cx > 0.058 && cy > -0.27 && cy <= 0.28) continue; // 몸통 옆면을 따라 내려오던 유입관 제거
        (inBody ? bodyI : restI).push(a, b, c);
      }
      const part = (list, mat) => {
        const pg = new THREE.BufferGeometry();
        for (const k of Object.keys(geo.attributes)) pg.setAttribute(k, geo.attributes[k]);
        pg.setIndex(new THREE.BufferAttribute(new Uint16Array(list), 1));
        return new THREE.Mesh(pg, mat);
      };
      const mBody = src.material.clone(); mBody.transparent = true; mBody.opacity = 0.5; mBody.depthWrite = false; mBody.side = THREE.DoubleSide; mBody.roughness = 0.35;
      const mRest = src.material.clone(); mRest.side = THREE.DoubleSide;
      const body = part(bodyI, mBody); body.renderOrder = 2;
      const rest = part(restI, mRest);
      // 몸통 안쪽의 소변(노란색): 수위에 따라 차오른다
      const urine2 = rbox(0.24, 1, 0.06, std(0xe6c53a, { transparent: true, opacity: 0.9, roughness: 0.2, depthWrite: false }), 0.004);
      urine2.position.x = -0.111; urine2.renderOrder = 1;
      const inner = new THREE.Group(); inner.position.set(-C[0], -C[1], -C[2]); inner.add(urine2, body, rest);
      // 걸이가 침대 난간 하단 봉(x 0.5, y 0.54)에 걸리도록 위치를 잡는다
      const grp = new THREE.Group(); grp.position.set(0.5, 0.316, 0.24); grp.rotation.y = Math.PI / 2; grp.scale.setScalar(S); grp.add(inner); bed.add(grp); // 두 난간 판 사이 빈 자리에, 옆에서 볼 때 정면이 보이도록 돌려서 건다
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x9aa4aa, metalness: 0.55, roughness: 0.35 })); peg.rotation.z = Math.PI / 2; peg.position.set(0.455, 0.316 + S * (0.43 - C[1]), 0.24); bed.add(peg); // 침대 옆면에서 나온 걸이 봉
      bagGroup.visible = false;
      ubag = { urine: urine2, floor: -0.215, h: (lv) => 0.04 + ((lv * 1.6) / BH) * 0.42 };
      // Foley: 소변백의 자체 유입관(중간 연결부가 생기던 부분)을 없애고, 한 줄로 백 윗면 유입구까지 곧바로 이어 준다
      const end = [grp.position.x, grp.position.y + S * (0.336 - C[1]), grp.position.z - S * (0.03 - C[0])]; // 백이 y축으로 90° 돌아 있어 모델 x가 침대 -z 방향
      // 소변줄은 매트리스 위를 따라 두 난간 판 사이의 틈(z 0.12~0.36)까지 간 뒤 그 틈으로만 난간 밖으로 나가 소변백 유입구로 내려간다(난간 판을 뚫지 않게)
      const tail = [[0.36, 0.855, -0.12], [0.405, 0.815, 0.0], [0.44, 0.775, 0.1], [0.468, 0.735, 0.185], [0.497, 0.67, 0.21], [end[0] + 0.004, end[1] + 0.08, end[2] + 0.03], [end[0] + 0.001, end[1] + 0.03, end[2] + 0.004], end];
      foleyOk.geometry.dispose(); foleyOk.geometry = tubeGeo(foleyPts(tail), 0.0055, 40);
      foleyKink.geometry.dispose(); foleyKink.geometry = tubeGeo(foleyKinkPts(tail), 0.0055, 40);
    }));
    // 환자 (남편 모델)
    tasks.push(loadMan(new URL('man.glb', ASSET_URL).href, { gown: qs.get('clothes') !== '1' }).then((m) => {
      man = m; manGroup = new THREE.Group(); manGroup.scale.setScalar(0.9); manGroup.add(m.mesh); bed.add(manGroup);
      footBlanket = buildFootBlanket(new THREE.MeshStandardMaterial({ color: 0xa9c6da, roughness: 1, metalness: 0, side: THREE.DoubleSide })); manGroup.add(footBlanket);
      patient.visible = false; hipY = MATTRESS_TOP + 0.15;
      // 정맥주사 부위: 오른 손등 (소매가 아래팔을 덮고 있어서)
      const hf = new THREE.Group(); hf.position.set(-0.235, 0, 0); hf.quaternion.copy(HQ(+1)); m.bones.rElbow.add(hf);
      const site = new THREE.Group(); site.position.set(0, -0.085, 0.036); site.scale.setScalar(0.7); hf.add(site);
      // 혈압 커프: 왼쪽 위팔 (활력징후 모니터는 환자 왼쪽)
      cuffObj = new THREE.Group();
      const cuffM = std(0x2f6f9a, { roughness: 0.8 });
      // 팔 단면(소매 포함)을 실측해 맞춘 값: 위팔 중심이 커프 원점에서 (y -0.034, z -0.027) 옆에 있고 반지름 0.082~0.092 → 소매 바로 위에 딱 붙도록 +0.008 두께
      const cuffFit = new THREE.Group(); cuffFit.position.set(0, -0.034, -0.027); cuffObj.add(cuffFit);
      const cuffBody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.15, 36, 1, true), cuffM); cuffBody.rotation.z = Math.PI / 2; cuffBody.material.side = THREE.DoubleSide; cuffFit.add(cuffBody);
      const cuffEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.0905, 0.0905, 0.012, 36, 1, true), std(0x1d4a68, { roughness: 0.8, side: THREE.DoubleSide })); cuffEdge.rotation.z = Math.PI / 2; cuffEdge.position.x = 0.07; cuffFit.add(cuffEdge);
      const velcro = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.002, 0.05), std(0xd8dde0, { roughness: 1 })); velcro.position.set(0, 0.096, 0); cuffFit.add(velcro);
      const cuffPort = new THREE.Object3D(); cuffPort.position.set(0.07, 0.0, 0.092); cuffFit.add(cuffPort); cuffHoseSrc = cuffPort;
      cuffObj.position.set(0.17, -0.045, -0.012); cuffObj.rotation.z = -0.26; m.bones.lShoulder.add(cuffObj);
      cuffHose = new THREE.Mesh(tubeGeo([[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0]], 0.006), std(0x2b2f33, { roughness: 0.6 })); root.add(cuffHose);
      // SpO₂ 센서: 왼쪽 손 검지(혈압 커프 쪽 팔과 같은 쪽, 모니터 쪽)에 끼운 집게형 프로브 + 케이블이 모니터 SpO₂ 포트로 연결된다
      {
        // 손가락 끝(검지)에 끼운 집게형 프로브: 위·아래 턱 + 뒤쪽 힌지, 케이블은 뒤(손목 쪽)로 나간다
        const spo = new THREE.Group(); spo.name = 'spo2Probe';
        const shell = std(0xeef2f4, { roughness: 0.4 }); const shellD = std(0xb9c2c8, { roughness: 0.5 }); const pad = std(0x2c3136, { roughness: 0.9 });
        const up = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.011, 0.03, 3, 0.0045), shell); up.position.set(0, 0.0185, 0); spo.add(up);
        const lo = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.011, 0.03, 3, 0.0045), shellD); lo.position.set(0, -0.0185, 0); spo.add(lo);
        const upPad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.003, 0.02), pad); upPad.position.set(0.004, 0.0115, 0); spo.add(upPad);
        const loPad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.003, 0.02), pad); loPad.position.set(0.004, -0.0115, 0); spo.add(loPad);
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.03, 16), shell); hinge.rotation.x = Math.PI / 2; hinge.position.set(-0.03, 0, 0); spo.add(hinge);
        const nose = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.02, 0.026, 3, 0.006), std(0x2a6fb8, { roughness: 0.4 })); nose.position.set(-0.04, 0, 0); spo.add(nose); // 케이블 연결부(파란 커넥터)
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 1.2 })); led.position.set(0.012, 0.0245, 0); spo.add(led);
        const port = new THREE.Object3D(); port.position.set(-0.05, 0, 0); spo.add(port); spoHoseSrc = port;
        spo.position.set(0.378, -0.028, -0.021); m.bones.lElbow.add(spo);   // 모델 좌표: 팔꿈치 뼈 기준 손가락 끝 쪽
        spoHose = new THREE.Mesh(tubeGeo([[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0]], 0.0032), std(0xd7dcdf, { roughness: 0.5 })); root.add(spoHose);
      }
      const put = (o, x, y, z) => { o.position.set(x, y, z); site.add(o); };
      bloodSite = site; bloodMat = m.mesh.material;
      put(blood, 0, 0, 0); put(smear, 0.012, -0.035, -0.004); put(gauze, 0, 0, 0.006); put(tape, 0, 0, 0.007);
      put(film, 0, -0.015, 0.006); put(hub, 0, -0.025, 0.02); put(ivPort, 0, -0.025, 0.035);
    }));
    const res = await Promise.allSettled(tasks);
    res.forEach((r) => { if (r.status === 'rejected') console.warn('GLB 로드 실패:', r.reason); });
    return { man: !!man, bed: !!backrest, bags: glbBags };
  }
  const ready = upgrade();

  function driveMan(dt, s, k) {
    const B = man.bones;
    manGroup.position.set(cur.hx, hipY, cur.hz); manGroup.rotation.y = cur.yaw;
    B.pelvis.rotation.set(-Math.PI / 2, 0, 0);
    const bend = (cur.torso + Math.PI / 2) / 2;
    B.spine1.rotation.set(bend, 0, 0); B.spine2.rotation.set(bend, 0, torsoPivot.rotation.z);
    const tilt = 0.14 * Math.min(1, Math.max(0, (cur.a - 0.12) / (HEAD_UP - 0.12)));
    B.neck.rotation.set(tilt * 0.5, 0, 0);
    B.head.rotation.set(head.rotation.x + tilt * 0.5, head.rotation.y, 0);
    B.jaw.rotation.set(jaw.rotation.x * 0.15, 0, 0);
    for (const [side, arm, sh, el] of [[-1, rArm, B.rShoulder, B.rElbow], [+1, lArm, B.lShoulder, B.lElbow]]) {
      const h = HQ(side); // 팔을 아래로 늘어뜨리는 기준 회전
      const sgn = side < 0 ? -1 : 1; // 팔이 있는 쪽 난간의 x 부호(환자 오른쪽 = -x)
      const railUp = railY[side < 0 ? 0 : 1] > -0.18;
      let zz = arm.shoulder.rotation.z;
      for (let it = 0; it < 4; it++) {
        eul.set(arm.shoulder.rotation.x, 0, zz);
        sh.quaternion.setFromEuler(eul).multiply(h);
        eul.set(arm.elbow.rotation.x, 0, 0);
        qEl.setFromEuler(eul); el.quaternion.copy(h).invert().multiply(qEl).multiply(h);
        if (!railUp || !bed) break;
        // 난간이 올라가 있으면 팔끝(손)이 난간 안쪽 면(x≈±0.485)을 넘지 않게 어깨 벌림을 줄인다
        manGroup.updateMatrixWorld(true);
        sh.getWorldPosition(_a1); el.getWorldPosition(_a2); bed.worldToLocal(_a1); bed.worldToLocal(_a2);
        const shX = _a1.x * sgn, tipX = (_a2.x + (_a2.x - _a1.x) * 1.15) * sgn;
        if (tipX <= RAIL_IN) break;
        const f = Math.max(0.3, (RAIL_IN - shX) / (tipX - shX));
        zz = Math.sign(zz || 1) * Math.max(0.2, Math.abs(zz) * f);
      }
    }
    B.lKnee.rotation.set(cur.knee, 0, 0); B.rKnee.rotation.set(cur.knee, 0, 0);
    if (backrest) {
      backrest.visible = s.posture !== 'edge' && cur.a > 0.3;
      backrest.position.copy(manGroup.position); backrest.rotation.set(cur.torso, 0, 0);
    }
  }

  function speak(text) { talk = Math.min(8, 0.5 + text.length * 0.085); }

  function update(dt, s, opts = {}) {
    state.time += dt; state.frame++;
    const t = state.time;
    const e = Math.max(0, (s.emotion - 3) / 7);
    const k = 1 - Math.exp(-dt * 4);

    // 침대 높이·난간
    bedY += ((s.bedLow ? -0.22 : 0) - bedY) * k;
    bed.position.y = bedY;
    const edge = s.posture === 'edge';
    rails.forEach((r, i) => {
      const wantUp = (s.railUp || (i === 0 && s.railOne)) && !(edge && i === 1);
      railY[i] += ((wantUp ? 0 : -0.36) - railY[i]) * k;
      r.position.y = 0.73 + railY[i];
    });

    // 자세 보간
    const tg = T[s.posture] || T.half;
    for (const key of Object.keys(cur)) cur[key] += (tg[key] - cur[key]) * k * 0.7;
    backDeck.rotation.x = cur.a;
    torsoPivot.rotation.x = cur.torso;
    patient.rotation.y = cur.yaw;
    patient.position.set(cur.hx, hipY, cur.hz);
    legs.forEach((l) => { l.knee.rotation.x = cur.knee; });
    if (footBlanket) footBlanket.visible = s.posture !== 'edge';
    if (man) { if (!man.toes) { man.toes = []; man.mesh.traverse((o) => { if (/^toes_/.test(o.name)) man.toes.push(o); }); } man.toes.forEach((t) => { t.visible = !(footBlanket && footBlanket.visible); }); } // 담요로 덮인 동안엔 발가락이 비쳐 나오지 않게 숨김
    blanket.visible = false; sheetFold.visible = false; pile.visible = false; // 담요는 치웠다 (시연 장면에서 환자·소변줄이 잘 보이도록)

    // 팔 움직임: 흥분할수록 크게
    const amp = 0.25 + e * 0.75;
    const calm = s.emotion <= 3.5 || s.posture === 'lying';
    const pointing = s.started && !s.done.has('stopIV');
    const hallu = s.hallucinating && !pointing;
    const rT = pointing ? -1.15 : hallu ? -1.2 + Math.sin(t * 2.6) * 0.2 : calm ? -0.12 : -0.5 + Math.sin(t * 3.1) * 0.35 * amp;
    rArm.shoulder.rotation.x += (rT - rArm.shoulder.rotation.x) * k;
    rArm.elbow.rotation.x += ((pointing ? -0.6 : hallu ? -0.9 + Math.sin(t * 2.6 + 1) * 0.1 : -0.2) - rArm.elbow.rotation.x) * k;
    rArm.shoulder.rotation.z += ((hallu ? -(0.5 + Math.sin(t * 3.4) * 0.1) : -ARM_OUT) - rArm.shoulder.rotation.z) * k;
    const lT = calm ? -0.08 : -0.35 + Math.sin(t * 4.3) * 0.18 * amp;
    lArm.shoulder.rotation.x += (lT - lArm.shoulder.rotation.x) * k;
    lArm.elbow.rotation.x += ((calm ? -0.1 : -0.6) - lArm.elbow.rotation.x) * k;
    lArm.shoulder.rotation.z += ((calm ? ARM_OUT : 0.08 + ARM_OUT) - lArm.shoulder.rotation.z) * k;
    torsoPivot.rotation.z = calm ? 0 : Math.sin(t * 2.4) * 0.04 * amp;
    head.rotation.y = calm ? 0 : Math.sin(t * 1.7) * 0.5 * amp;
    head.rotation.x = s.posture === 'lying' ? 0.05 : 0.12;

    // 얼굴: 입·눈썹·눈 깜빡임
    talk = Math.max(0, talk - dt);
    jaw.rotation.x = talk > 0 ? 0.08 + Math.abs(Math.sin(t * 14)) * 0.32 : (s.emotion > 5 ? 0.12 : 0.03);
    browL.rotation.z = Math.PI / 2 + 0.28 * e; browR.rotation.z = Math.PI / 2 - 0.28 * e;
    blink -= dt; nextBlink -= dt;
    if (nextBlink <= 0) { blink = 0.12; nextBlink = 1.5 + Math.random() * 3; }
    lids.forEach((l) => { l.scale.y = blink > 0 ? 1.5 : 0.55; });

    if (man) driveMan(dt, s, k);

    // 출혈이 옷·시트에 번진다: 처음부터 어느 정도 젖어 있고(피 묻은 오른팔), 출혈이 계속되는 동안 점점 번진다. 지혈해도 젖은 자국은 남는다
    if (s.bleeding && !wasBleeding) { bloodAmt = 0.45; sheetStains.forEach((st) => { st.shown = 0; st.m.visible = false; }); dripN = 0; }
    wasBleeding = s.bleeding;
    if (s.bleeding) bloodAmt = Math.min(1, bloodAmt + dt * 0.012);
    if (bloodMat && bloodMat.userData.blood) bloodMat.userData.blood.value = bloodAmt;
    {
      const y0 = (sheetY != null ? sheetY : MATTRESS_TOP + 0.01) + 0.004;
      fixedStains.forEach(([st, at], i) => {
        const want = Math.max(0, Math.min(1, (bloodAmt - at) / (1 - at + 0.15)));
        st.shown += (want - st.shown) * Math.min(1, dt * 1.5);
        st.m.visible = st.shown > 0.02; { const k2 = Math.max(0.01, st.size * (0.35 + 0.65 * st.shown)); st.m.scale.set(k2, k2 * st.ar, 1); } st.m.position.y = y0 + i * 0.0006;
      });
      // 손에서 시트 위로 떨어진 핏방울 자국 (손이 침대 위에 있을 때만)
      if (s.bleeding && bloodSite) {
        dripT += dt;
        if (dripT > 1.6) {
          dripT = 0; bloodSite.getWorldPosition(tmpV); bed.worldToLocal(tmpV);
          if (Math.abs(tmpV.x) < 0.42 && tmpV.z > -0.9 && tmpV.z < 0.95 && tmpV.y > y0 && tmpV.y < y0 + 1.2) {
            const dst = sheetStains[3 + (dripN % 6)] || addStain(0, 0, 1, dripN);
            const sz = 0.02 + Math.random() * 0.018;
            dst.shown = 1; dst.m.visible = true; dst.m.rotation.z = Math.random() * 6;
            dst.m.position.set(tmpV.x, y0 + 0.0012 * (3 + (dripN % 6)), tmpV.z); dst.m.scale.setScalar(sz);
            dripN++;
          }
        }
      }
    }

    // 출혈·거즈·필름
    blood.visible = s.bleeding; smear.visible = s.bleeding;
    if (s.bleeding) blood.scale.y = 1.8 + Math.sin(t * 6) * 0.1;
    gauze.visible = !!s.gauze && !s.ivBack; tape.visible = gauze.visible;
    film.visible = !!s.ivBack; hub.visible = !!s.ivBack;

    // Foley
    foleyOk.visible = !s.kinked; foleyKink.visible = s.kinked;
    kinkMark.visible = s.kinked && s.done.has('assessBladder');
    tubeM.color.lerp(s.urineFlowing ? yellow : clear, k * 0.5);
    if (s.urineFlowing) urineLevel = Math.min(0.15, urineLevel + dt * 0.006); else urineLevel = 0.02;
    if (ubag) {
      const h = ubag.h(urineLevel); ubag.urine.scale.y = h; ubag.urine.position.y = ubag.floor + h / 2;
    } else {
      urine.scale.y = urineLevel * 1.6;
      urine.position.y = -BH / 2 + 0.01 + (urineLevel * 1.6) / 2;
    }

    if (cuffHose && cuffHoseSrc) {
      hoseT += dt;
      if (hoseT > 0.08) {
        hoseT = 0; cuffHoseSrc.getWorldPosition(tmpV); root.worldToLocal(tmpV);
        const a = tmpV.clone(); const b = MON_PORT;
        // 호스는 난간 판을 뚫지 않도록 난간 윗선 위로 넘겨서 모니터 포트로 간다(난간을 내리면 매트리스 위를 지난다)
        const railTop = bed.position.y + rails[1].position.y + 0.30;
        const yOver = Math.max(railTop + 0.05, bed.position.y + MATTRESS_TOP + 0.03);
        const a2 = a.clone(); a2.y += 0.03; a2.x += 0.05;
        const pIn = new THREE.Vector3(a.x + (0.47 - a.x) * 0.6, Math.max(a.y - 0.01, yOver - 0.01), a.z + (b.z - a.z) * 0.3);
        const pOver = new THREE.Vector3(0.52, yOver, a.z + (b.z - a.z) * 0.5);
        const pOut = new THREE.Vector3(0.82, Math.max(yOver - 0.03, (yOver + b.y) / 2 - 0.1), a.z + (b.z - a.z) * 0.8);
        cuffHose.geometry.dispose(); cuffHose.geometry = tubeGeo([a, a2, pIn, pOver, pOut, b], 0.006, 40);
      }
    }

    if (spoHose && spoHoseSrc) {
      spoT += dt;
      if (spoT > 0.08) {
        spoT = 0; spoHoseSrc.getWorldPosition(tmpV); root.worldToLocal(tmpV);
        const a = tmpV.clone(); const b = MON_PORT_SPO;
        const railTop = bed.position.y + rails[1].position.y + 0.30;
        const yOver = Math.max(railTop + 0.05, bed.position.y + MATTRESS_TOP + 0.03);
        const a2 = a.clone(); a2.y += 0.025; a2.x += 0.04;
        const pIn = new THREE.Vector3(a.x + (0.47 - a.x) * 0.6, Math.max(a.y - 0.005, yOver - 0.012), a.z + (b.z - a.z) * 0.25);
        const pOver = new THREE.Vector3(0.52, yOver + 0.004, a.z + (b.z - a.z) * 0.5);
        const pOut = new THREE.Vector3(0.82, Math.max(yOver - 0.04, (yOver + b.y) / 2 - 0.12), a.z + (b.z - a.z) * 0.8);
        spoHose.geometry.dispose(); spoHose.geometry = tubeGeo([a, a2, pIn, pOver, pOut, b], 0.0032, 40);
      }
    }

    // 수액: 펌프 표시·튜브·점적
    if (pumpState !== s.ivRunning) { pumpState = s.ivRunning; drawPump(pumpState); ledM.color.set(pumpState ? 0x40ff80 : 0xff4a3a); }
    if (state.frame % 2 === 0) {
      const src = s.ivBack ? ivPort : ivFreeEnd;
      src.getWorldPosition(tmpV); root.worldToLocal(tmpV); retubeIV(tmpV);
    }
    ivFreeEnd.visible = !s.ivBack;
    chamberDrop.visible = s.ivRunning && !glbBags;
    if (s.ivRunning) chamberDrop.position.set(dropAt.x, dropAt.y - ((t * 1.4) % 1) * 0.05, 0);
    drip.visible = s.ivRunning && !s.ivBack;
    if (drip.visible) { ivFreeEnd.getWorldPosition(tmpV2); root.worldToLocal(tmpV2); drip.position.set(tmpV2.x, tmpV2.y - ((t * 1.3) % 1) * 0.25, tmpV2.z); }

    // 환시
    bugs.visible = opts.showHallucination !== false && s.hallucinating;
    if (bugs.visible) {
      bugs.children.forEach((b) => {
        const p = b.userData.ph;
        b.position.set(Math.sin(t * 1.3 + p) * 0.2, Math.cos(t * 1.1 + p * 1.3) * 0.15, Math.sin(t * 0.9 + p * 2) * 0.1);
      });
    }
  }

  return { group: root, update, speak, ready, parts: { rArm, lArm }, get man() { return man; }, get bloodAmt() { return bloodAmt; }, set bloodAmt(v) { bloodAmt = v; } };
}
