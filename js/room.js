// 임시 병실 — 직접 만든 방(glTF 등)이 있으면 buildRoom()만 바꿔 끼우면 됩니다.
// 좌표 규칙: 간호사 시작 위치 (0, 0, 0.9)에서 -z 방향을 봄, 침대 머리는 -z 벽, 환자 오른쪽 = -x.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const ROOM = { w: 4.6, d: 5.0, h: 2.7, zMin: -2.5, zMax: 2.5 };

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts });
}
function box(w, h, d, m, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildRoom() {
  const g = new THREE.Group();
  g.name = 'room';
  const { w, d, h } = ROOM;

  // 바닥: 흰색 바탕에 회색·베이지 점무늬가 흩어진 병원용 비닐 장판
  {
    const S = 512; const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
    c.fillStyle = '#edebe5'; c.fillRect(0, 0, S, S);
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const cols = ['#9b9a95', '#b7aa95', '#7d7c78', '#cfc3ad', '#a8a8a4'];
    for (let i = 0; i < 2600; i++) {
      c.globalAlpha = 0.35 + rnd() * 0.5; c.fillStyle = cols[(rnd() * cols.length) | 0];
      const r = 0.8 + rnd() * 1.8; c.beginPath(); c.ellipse(rnd() * S, rnd() * S, r, r * (0.6 + rnd() * 0.6), rnd() * 3, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
    tex.repeat.set(w / 1.1, d / 1.1);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0 }));
    fl.rotation.x = -Math.PI / 2; fl.position.y = 0.001; g.add(fl);
    g.add(box(w, 0.05, d, mat(0x9aa7a8), 0, -0.025, 0)); // 바닥 슬래브
    // 걸레받이
    const sk = mat(0xd9d6cf, { roughness: 0.6 });
    g.add(box(w, 0.09, 0.012, sk, 0, 0.045, d / 2 - 0.031)); g.add(box(w, 0.09, 0.012, sk, 0, 0.045, -d / 2 + 0.031));
    g.add(box(0.012, 0.09, d, sk, -w / 2 + 0.031, 0.045, 0)); g.add(box(0.012, 0.09, d, sk, w / 2 - 0.031, 0.045, 0));
  }
  g.add(box(w, 0.05, d, mat(0xe8ecee), 0, h + 0.025, 0)); // 천장
  const wall = mat(0xdfe6e6);
  g.add(box(w, h, 0.05, wall, 0, h / 2, -d / 2)); // 머리 쪽 벽
  g.add(box(w, h, 0.05, wall, 0, h / 2, d / 2)); // 뒤 벽
  g.add(box(0.05, h, d, wall, -w / 2, h / 2, 0)); // 왼쪽 벽
  // 오른쪽 벽: 출입문 구멍(z 0.8~1.65, 높이 2.05 m)을 뚫어 둔다
  const DZ0 = 0.8, DZ1 = 1.65, DH = 2.05, DC = (DZ0 + DZ1) / 2, DW = DZ1 - DZ0;
  g.add(box(0.05, h, (DZ0 + d / 2), wall, w / 2, h / 2, (-d / 2 + DZ0) / 2));                 // 침대 쪽 벽
  g.add(box(0.05, h, (d / 2 - DZ1), wall, w / 2, h / 2, (DZ1 + d / 2) / 2));                    // 뒤쪽 벽
  g.add(box(0.05, h - DH, DW, wall, w / 2, DH + (h - DH) / 2, DC));                              // 문 위 벽
  g.add(box(w, 0.9, 0.06, mat(0xbcd3d0), 0, 0.45, -d / 2 + 0.03)); // 하단 패널

  // 캔버스 텍스처 도우미
  const cvTex = (W, H, draw, aniso = 8) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; draw(cv.getContext('2d'), W, H);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
  };
  const FONT = '"Noto Sans KR", "Malgun Gothic", sans-serif';
  const XW = -w / 2 + 0.025; // 왼쪽 벽 안쪽 면 x

  // 큰 창 (왼쪽 벽): 하얀 알루미늄 창틀 + 창턱, 창밖은 밤 도시, 회색 지브라 롤 블라인드
  {
    const Z0 = -0.75, Z1 = 1.75, TOPY = 2.45, BOTY = 0.95;
    const WW = Z1 - Z0, WH = TOPY - BOTY, CZ = (Z0 + Z1) / 2, CY = (TOPY + BOTY) / 2;
    const wg = new THREE.Group(); wg.name = 'window'; wg.position.set(XW, CY, CZ); g.add(wg); // +x = 방 안쪽
    const view = cvTex(1024, 640, (c, W2, H2) => {
      const sky = c.createLinearGradient(0, 0, 0, H2); sky.addColorStop(0, '#070d1f'); sky.addColorStop(0.7, '#16213d'); sky.addColorStop(1, '#2a2f45');
      c.fillStyle = sky; c.fillRect(0, 0, W2, H2);
      let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`; c.fillRect(rnd() * W2, rnd() * H2 * 0.45, 1.5, 1.5); }
      c.fillStyle = '#f2efe0'; c.beginPath(); c.arc(W2 * 0.78, H2 * 0.16, 20, 0, 7); c.fill(); c.fillStyle = '#16213d'; c.beginPath(); c.arc(W2 * 0.78 + 8, H2 * 0.16 - 4, 18, 0, 7); c.fill();
      for (const [col, y0, hh] of [['#10172b', 300, 220], ['#0b1121', 380, 260]]) { // 멀리·가까이 건물 실루엣 두 겹
        let x = -20; while (x < W2) { const bw = 70 + rnd() * 110, bh = hh * (0.5 + rnd() * 0.7); c.fillStyle = col; c.fillRect(x, y0 + (hh - bh) + 60, bw, H2); 
          for (let yy = y0 + (hh - bh) + 80; yy < H2 - 30; yy += 26) for (let xx = x + 10; xx < x + bw - 12; xx += 22) if (rnd() < 0.3) { c.fillStyle = rnd() < 0.7 ? '#f3d98a' : '#9fd0ff'; c.fillRect(xx, yy, 9, 12); }
          x += bw + 6; }
      }
      c.fillStyle = '#0a0f1c'; c.fillRect(0, H2 - 50, W2, 50);
      for (let k = 0; k < 40; k++) { c.fillStyle = k % 3 ? '#ffcf70' : '#ff6a5a'; c.fillRect(k * 27 + rnd() * 10, H2 - 30 + rnd() * 12, 5, 5); } // 도로의 불빛
    });
    const vm = new THREE.Mesh(new THREE.PlaneGeometry(WW, WH), new THREE.MeshBasicMaterial({ map: view, toneMapped: false }));
    vm.rotation.y = Math.PI / 2; vm.position.x = 0.004; wg.add(vm);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(WW - 0.1, WH - 0.1), new THREE.MeshStandardMaterial({ color: 0xdfeff2, transparent: true, opacity: 0.08, roughness: 0.05, depthWrite: false }));
    glass.rotation.y = Math.PI / 2; glass.position.x = 0.02; wg.add(glass);
    const fm = mat(0xf0f3f2, { roughness: 0.45 }); const fw = 0.06;
    const fb = (bx, by, bz, ww, hh, dd) => { const m = box(dd, hh, ww, fm, bx, by, bz); wg.add(m); return m; }; // box(w=깊이(x), h, d=z폭)
    fb(0.035, WH / 2 - fw / 2, 0, WW, fw, 0.07); fb(0.035, -WH / 2 + fw / 2, 0, WW, fw, 0.07);               // 위·아래 틀
    for (const sgn of [-1, 1]) fb(0.035, 0, sgn * (WW / 2 - fw / 2), fw, WH, 0.07);                           // 양옆 틀
    for (const zz of [-WW / 6, WW / 6]) fb(0.035, 0, zz, 0.05, WH - 2 * fw, 0.07);                            // 문설주 2개 (3칸)
    fb(0.035, -WH / 2 + 0.38, 0, WW - 2 * fw, 0.05, 0.07);                                                    // 아래 가로 문설주(환기창 구분)
    wg.add(box(0.15, 0.035, WW + 0.08, mat(0xf7f9f8, { roughness: 0.4 }), 0.075, -WH / 2 - 0.0175, 0)); // 창턱
    // 지브라 롤 블라인드 2폭: 불투명 회색 띠와 반투명 띠가 번갈아 있는 이중 원단, 위 롤 케이스에서 내려옴
    const zebra = cvTex(64, 64, (c, W2, H2) => {   // 한 쌍(약 9 cm): 불투명 회색 띠 + 반투명 띠
      c.clearRect(0, 0, W2, H2);
      c.fillStyle = 'rgba(118,122,127,0.98)'; c.fillRect(0, 0, W2, H2 / 2);
      c.fillStyle = 'rgba(218,221,223,0.38)'; c.fillRect(0, H2 / 2, W2, H2 / 2);
    });
    zebra.wrapS = zebra.wrapT = THREE.RepeatWrapping;
    const bw = WW / 2 - 0.1; const DROPS = [0.78, 0.5];
    [-1, 1].forEach((sgn, i2) => {
      const zc = sgn * (WW / 4); const drop = DROPS[i2];
      const tx = zebra.clone(); tx.needsUpdate = true; tx.repeat.set(1, drop / 0.1);
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(bw, drop), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      bl.rotation.y = Math.PI / 2; bl.position.set(0.09, WH / 2 - 0.07 - drop / 2, zc); wg.add(bl);
      wg.add(box(0.06, 0.06, bw + 0.02, mat(0xe9ebec, { roughness: 0.5 }), 0.09, WH / 2 - 0.045, zc));       // 롤 케이스
      wg.add(box(0.03, 0.024, bw, mat(0x8d9195, { roughness: 0.5 }), 0.095, WH / 2 - 0.07 - drop - 0.012, zc)); // 하단 바
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.55, 6), mat(0xc8ccce, { roughness: 0.4 })); // 조절 줄(비드 체인)
      ch.position.set(0.1, WH / 2 - 0.07 - 0.27, zc + sgn * (bw / 2 + 0.02)); wg.add(ch);
    });
  }

  // 문 (오른쪽 뒤): 병실용 미닫이문 — 연한 분홍 문짝 + 세로로 긴 작은 유리창 + 세로 손잡이, 벽 앞쪽 레일을 따라 뒤쪽(+z)으로 스르륵 열린다
  const doorLeaf = new THREE.Group(); doorLeaf.name = 'slidingDoor'; g.add(doorLeaf);
  const doorSlide = { open: 0, want: 0, openDist: DW + 0.04 };
  {
    const pink = mat(0xd9a8a4, { roughness: 0.55 }), pinkDk = mat(0xc4908c, { roughness: 0.55 });
    const LX = w / 2 + 0.025 + 0.02 + 0.004; // 문짝·레일은 벽 바깥(복도 쪽)에 있어 방 안에서는 보이지 않는다 (벽 두께만큼 안쪽으로 들어간 문틀 안에 문짝이 보인다)
    const LW = DW + 0.06, T = 0.04, WH0 = 1.3525, WH1 = 1.7875, WW = 0.105;  // 문짝 폭, 두께, 창 아래·위 높이, 창 폭
    const wzc = LW / 2 - 0.17;      // 창 중심(손잡이 쪽 = 닫히는 쪽(+z) 모서리 가까이; 문짝은 -z로 열리고 +z로 닫힌다)
    const dpart = (dz, dy, z0, y0, m = pink) => { const o = box(T, dy, dz, m, LX, y0, z0); doorLeaf.add(o); return o; };
    // 문짝: 창 구멍 둘레를 네 장으로 구성(위·아래·창 양옆)
    dpart(LW, WH0, 0, WH0 / 2);                                                  // 창 아래
    dpart(LW, DH - WH1, 0, WH1 + (DH - WH1) / 2);                               // 창 위
    dpart(wzc - WW / 2 + LW / 2, WH1 - WH0, (wzc - WW / 2 - LW / 2) / 2, (WH0 + WH1) / 2);   // 창 왼쪽
    dpart(LW / 2 - (wzc + WW / 2), WH1 - WH0, (wzc + WW / 2 + LW / 2) / 2, (WH0 + WH1) / 2); // 창 오른쪽
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.008, WH1 - WH0, WW), new THREE.MeshStandardMaterial({ color: 0xbfd3d8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35 })); glass.position.set(LX, (WH0 + WH1) / 2, wzc); doorLeaf.add(glass);
    doorLeaf.add(box(T + 0.006, WH1 - WH0 + 0.03, 0.012, pinkDk, LX, (WH0 + WH1) / 2, wzc - WW / 2 - 0.006)); doorLeaf.add(box(T + 0.006, WH1 - WH0 + 0.03, 0.012, pinkDk, LX, (WH0 + WH1) / 2, wzc + WW / 2 + 0.006)); // 창틀
    // 세로 스테인리스 손잡이(방 안쪽 면)
    const steel = mat(0xc3c9cc, { metalness: 0.6, roughness: 0.3 });
    const hz = LW / 2 - 0.1;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.62, 16), steel); bar.position.set(LX - T / 2 - 0.045, 1.0, hz); doorLeaf.add(bar);
    for (const hy of [0.74, 1.26]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 10), steel); st.rotation.z = Math.PI / 2; st.position.set(LX - T / 2 - 0.02, hy, hz); doorLeaf.add(st); }
    // 손잡이 위 작은 잠금 구멍
    const lk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 16), steel); lk.rotation.z = Math.PI / 2; lk.position.set(LX - T / 2 - 0.003, 1.2, LW / 2 - 0.2); doorLeaf.add(lk);
    // 위 레일(문짝 걸이)
    g.add(box(0.06, 0.05, LW + doorSlide.openDist, mat(0xb7bfc2, { metalness: 0.5, roughness: 0.4 }), LX, DH + 0.04, DC - doorSlide.openDist / 2)); // 복도 쪽 위 레일: 문짝은 -z(침대 머리 쪽) 방향으로 밀려 벽 뒤로 들어간다
    // 문틀: 문 구멍 둘레의 분홍 틀
    const fr = (dz, dy, z0, y0) => g.add(box(0.07, dy, dz, pinkDk, w / 2 - 0.02, y0, z0));
    fr(0.05, DH, DZ0 - 0.025, DH / 2); fr(0.05, DH, DZ1 + 0.025, DH / 2); fr(DW + 0.1, 0.05, DC, DH + 0.025);
    // 문 밖 복도: 문이 열리면 밝게 켜진 병원 복도(바닥·벽·천장·조명)가 보이도록 간단히 만든다 (조명 영향을 받지 않는 재질 = 야간에도 복도 등은 켜져 있음)
    const cor = new THREE.Group(); cor.name = 'corridor'; g.add(cor);
    const CX0 = w / 2 + 0.03, CWD = 2.1, CZ0 = -1.6, CZ1 = 4.2, CH = h;
    const bm = (c) => new THREE.MeshBasicMaterial({ color: c });
    const flT = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#c9cfcb'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#b3bab6'; c.lineWidth = 2; c.strokeRect(1, 1, 126, 126); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(CWD / 0.6, (CZ1 - CZ0) / 0.6); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const cfl = new THREE.Mesh(new THREE.PlaneGeometry(CWD, CZ1 - CZ0), new THREE.MeshBasicMaterial({ map: flT })); cfl.rotation.x = -Math.PI / 2; cfl.position.set(CX0 + CWD / 2, 0.002, (CZ0 + CZ1) / 2); cor.add(cfl);
    const cce = new THREE.Mesh(new THREE.PlaneGeometry(CWD, CZ1 - CZ0), bm(0xe9ecea)); cce.rotation.x = Math.PI / 2; cce.position.set(CX0 + CWD / 2, CH - 0.02, (CZ0 + CZ1) / 2); cor.add(cce);
    for (let k = 0; k < 4; k++) { const lt = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.9), bm(0xffffff)); lt.rotation.x = Math.PI / 2; lt.position.set(CX0 + CWD / 2, CH - 0.025, CZ0 + 0.9 + k * 1.5); cor.add(lt); }       // 복도 형광등
    const cfar = new THREE.Mesh(new THREE.PlaneGeometry(CZ1 - CZ0, CH), bm(0xdde3df)); cfar.rotation.y = -Math.PI / 2; cfar.position.set(CX0 + CWD, CH / 2, (CZ0 + CZ1) / 2); cor.add(cfar);    // 맞은편 벽
    const cband = new THREE.Mesh(new THREE.PlaneGeometry(CZ1 - CZ0, 0.12), bm(0x9fb7a3)); cband.rotation.y = -Math.PI / 2; cband.position.set(CX0 + CWD - 0.004, 0.92, (CZ0 + CZ1) / 2); cor.add(cband);   // 손잡이(핸드레일) 띠
    const cbase = new THREE.Mesh(new THREE.PlaneGeometry(CZ1 - CZ0, 0.1), bm(0xb7beba)); cbase.rotation.y = -Math.PI / 2; cbase.position.set(CX0 + CWD - 0.004, 0.05, (CZ0 + CZ1) / 2); cor.add(cbase);
    [CZ0, CZ1].forEach((zz, q) => { const e = new THREE.Mesh(new THREE.PlaneGeometry(CWD, CH), bm(q ? 0xd2d8d4 : 0xd2d8d4)); e.rotation.y = q ? Math.PI : 0; e.position.set(CX0 + CWD / 2, CH / 2, zz); cor.add(e); });  // 복도 양 끝
    for (const zz of [DC - 1.6, DC + 1.9]) { const dr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.05), bm(0xc9b69a)); dr.rotation.y = -Math.PI / 2; dr.position.set(CX0 + CWD - 0.006, 1.025, zz); cor.add(dr); }    // 맞은편 병실 문
    doorLeaf.position.z = DC;
  }
  // 문 위 피난구 유도등 (초록 바탕 + 달리는 사람 픽토그램). 밤에도 보이도록 조명 영향을 받지 않는 재질로 그린다
  {
    const S = 256; const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#12b866'; c.fillRect(0, 0, S, S);
    c.fillStyle = '#f4fff8'; c.fillRect(70, 26, 150, 204); // 열린 문
    c.fillStyle = '#12b866'; c.beginPath(); c.moveTo(70, 26); c.lineTo(70, 230); c.lineTo(40, 230); c.lineTo(40, 26); c.fill(); // 문틀 쪽 여백
    c.fillStyle = '#12b866'; c.strokeStyle = '#12b866'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.save(); c.translate(128, 128); c.scale(1.22, 1.22); c.translate(-128, -132);
    c.beginPath(); c.arc(128, 62, 17, 0, 7); c.fill(); // 머리
    c.lineWidth = 22; c.beginPath(); c.moveTo(124, 90); c.lineTo(140, 138); c.stroke(); // 몸통
    c.lineWidth = 18;
    c.beginPath(); c.moveTo(126, 98); c.lineTo(98, 126); c.moveTo(130, 98); c.lineTo(168, 112); c.stroke(); // 팔
    c.beginPath(); c.moveTo(140, 138); c.lineTo(112, 186); c.lineTo(88, 206); c.moveTo(140, 138); c.lineTo(172, 160); c.lineTo(190, 156); c.stroke(); // 다리
    c.restore();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const SZ = 0.3; const sy = 2.33, sz = DC;
    g.add(box(0.06, SZ + 0.04, SZ + 0.04, mat(0xc9cfd1, { roughness: 0.6 }), w / 2 - 0.055, sy, sz));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.rotation.y = -Math.PI / 2; face.position.set(w / 2 - 0.0865, sy, sz); g.add(face); // 방 안쪽(-x)을 향함
  }

  // 보호자 침상/의자, 협탁
  g.add(box(0.5, 0.75, 0.45, mat(0xc9b79a), 0.75, 0.375, -2.05)); // 협탁
  g.add(box(0.5, 0.03, 0.45, mat(0xe8dcc4), 0.75, 0.765, -2.05));
  // 협탁 위: 종이컵 1개 + 충전 중인 핸드폰(윗 콘센트의 충전기와 케이블로 연결)
  {
    const TOP = 0.78;
    const cup = new THREE.Group(); cup.name = 'paperCup'; cup.position.set(0.86, TOP, -1.97);
    const H1 = 0.092, R1 = 0.034, R0 = 0.024;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R1, R0, H1, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.85, side: THREE.DoubleSide })); body.position.y = H1 / 2; cup.add(body);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(R0, 24), mat(0xe9e8e2)); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.002; cup.add(bot);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(R0 + (R1 - R0) * 0.66 + 0.0004, R0 + (R1 - R0) * 0.36 + 0.0004, 0.026, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x3f7fc4, roughness: 0.8, side: THREE.DoubleSide })); band.position.y = H1 * 0.5; cup.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R1, 0.0016, 8, 32), mat(0xfbfbf8, { roughness: 0.7 })); rim.rotation.x = Math.PI / 2; rim.position.y = H1; cup.add(rim);
    g.add(cup);
    // 핸드폰: 화면을 위로 누워 충전 중 (아래쪽 단자 = 벽 쪽 -z)
    const ph = new THREE.Group(); ph.name = 'chargingPhone'; ph.position.set(0.575, TOP + 0.005, -2.1); g.add(ph);
    const pbody = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.009, 0.15, 3, 0.004), mat(0x23272b, { roughness: 0.35, metalness: 0.4 })); ph.add(pbody);
    const stex = cvTex(256, 530, (c, W2, H2) => {
      c.fillStyle = '#05080c'; c.fillRect(0, 0, W2, H2);
      const gr = c.createRadialGradient(W2 / 2, H2 * 0.55, 10, W2 / 2, H2 * 0.55, 220); gr.addColorStop(0, 'rgba(60,200,120,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      c.fillStyle = '#e8eef2'; c.font = `bold 34px ${FONT}`; c.textAlign = 'center'; c.fillText('충전 중', W2 / 2, 120);
      c.strokeStyle = '#6fe0a0'; c.lineWidth = 7; c.strokeRect(W2 / 2 - 58, 230, 112, 62); c.fillStyle = '#6fe0a0'; c.fillRect(W2 / 2 + 54, 247, 10, 28); c.fillRect(W2 / 2 - 50, 238, 62, 46);
      c.fillStyle = '#e8eef2'; c.font = `bold 40px ${FONT}`; c.fillText('62%', W2 / 2, 360);
    }, 4);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.142), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false })); scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0047; ph.add(scr);
    const conn = box(0.012, 0.004, 0.012, mat(0xd8dcde, { metalness: 0.7, roughness: 0.3 }), 0, 0, -0.081); ph.add(conn);
    ph.rotation.y = 0;
  }

  // 각티슈: 핸드폰 옆 협탁 위 — 연한 연두색 직육면체 상자 + 윗면 타원 구멍에서 뽑혀 나온 휴지
  {
    const TOP = 0.78; const tb = new THREE.Group(); tb.name = 'tissueBox'; tb.position.set(0.74, TOP, -2.17); tb.rotation.y = 0.06; g.add(tb);
    const BL = 0.23, BW = 0.115, BH = 0.085;
    const face = cvTex(512, 192, (c, W2, H2) => {
      c.fillStyle = '#d9e8a2'; c.fillRect(0, 0, W2, H2);
      const gr = c.createLinearGradient(0, 0, W2, H2); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(120,170,90,0.18)'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 5; c.beginPath(); c.moveTo(40, 150); c.bezierCurveTo(120, 20, 240, 190, 330, 90); c.bezierCurveTo(400, 30, 470, 110, 500, 80); c.stroke();
      c.fillStyle = '#3f8f6a'; c.font = `bold 46px ${FONT}`; c.textAlign = 'center'; c.fillText('Soft Tissue', W2 / 2, 96);
      c.fillStyle = '#5d8f76'; c.font = `22px ${FONT}`; c.fillText('클래식 소프트 · 숲속향', W2 / 2, 132);
    });
    const sideM = new THREE.MeshStandardMaterial({ color: 0xd9e8a2, roughness: 0.8 });
    const frontM = new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 });
    // 앞·뒤(긴 면)에는 무늬, 나머지는 단색
    const bx = new THREE.Mesh(new THREE.BoxGeometry(BL, BH, BW), [sideM, sideM, sideM, sideM, frontM, frontM]); bx.position.y = BH / 2; tb.add(bx);
    const opening = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), mat(0x1c2a1c, { roughness: 0.9 })); opening.rotation.x = -Math.PI / 2; opening.scale.set(0.15, 0.04, 1); opening.position.y = BH + 0.0008; tb.add(opening);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 36), mat(0xbfd48a, { roughness: 0.8 })); frame.rotation.x = -Math.PI / 2; frame.scale.set(0.15, 0.04 / 0.04 * 0.04 / 0.04, 0.04); frame.scale.set(0.15, 0.04, 0.04); frame.position.y = BH + 0.001; tb.add(frame);
    // 뽑혀 나온 휴지: 흰 주름 덩어리 2~3겹
    const tM = new THREE.MeshStandardMaterial({ color: 0xfbfbf9, roughness: 0.95, side: THREE.DoubleSide });
    [[0, 0.0, 0.06, 0.05, 0.0], [0.012, 0.012, 0.05, 0.04, 0.5], [-0.014, 0.008, 0.045, 0.035, -0.6]].forEach(([dx, dz, hh, rr, rz], i) => {
      const t = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), tM); t.scale.set(rr * 0.7, hh, rr * 0.3); t.position.set(dx, BH + 0.004 + i * 0.002, dz); t.rotation.set(0.12 * (i - 1), 0, rz * 0.4); tb.add(t);
    });
  }

  // 손 위생 코너 (뒤 벽, 왼쪽): GLB가 로드되기 전/실패 시에는 단순 상자로 대체
  const station = new THREE.Group(); station.name = 'handStation'; station.position.z = -0.45; g.add(station); // 문 바로 옆이라 부딪힐 위험 → 환자 쪽으로 0.45 m 이동
  const stationFallback = new THREE.Group(); station.add(stationFallback);
  stationFallback.add(box(0.4, 0.85, 0.6, mat(0xd8dfe0), 2.05, 0.425, 0.35));
  stationFallback.add(box(0.1, 0.2, 0.1, mat(0x3a8dde), 2.2, 1.3, 0.52));

  // 침상 머리 벽 패널: 콘센트 · 조명 · 호출 · 산소 · 흡인
  {
    const W = 1280, H = 220;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
    const grad = c.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#f6f8f8'); grad.addColorStop(1, '#e3e8e9');
    c.fillStyle = grad; c.fillRect(0, 0, W, H);
    c.fillStyle = '#c9d0d2'; c.fillRect(0, 0, W, 6); c.fillRect(0, H - 8, W, 8);
    const plug = (cx) => {
      c.fillStyle = '#d4dadc'; rr(cx - 42, 50, 84, 84, 14); c.fill();
      c.strokeStyle = '#b9c1c3'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#eef1f1'; c.beginPath(); c.arc(cx, 92, 31, 0, 7); c.fill();
      c.fillStyle = '#333'; c.beginPath(); c.arc(cx - 10, 92, 5, 0, 7); c.arc(cx + 10, 92, 5, 0, 7); c.fill();
    };
    [1148, 1232].forEach(plug); // 220V 콘센트 2구: 오른쪽 끝(협탁 위)
    c.fillStyle = '#6b7476'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
    c.fillText('220V', 1190, 170);
    // 낙상주의 표지: 침대에서 떨어지는 사람 그림 + 문구 (직접 그린 단순 픽토그램)
    {
      const X = 372, Y = 30, PW2 = 228, PH2 = 150;
      c.fillStyle = '#fbfcfc'; rr(X, Y, PW2, PH2, 12); c.fill();
      c.strokeStyle = '#b9c1c3'; c.lineWidth = 3; c.stroke();
      c.lineCap = 'round'; c.lineJoin = 'round';
      // 침대(옆모습)
      c.strokeStyle = '#3d4648'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(X + 16, Y + 52); c.lineTo(X + 16, Y + 112); c.moveTo(X + 16, Y + 96); c.lineTo(X + 88, Y + 96); c.moveTo(X + 88, Y + 96); c.lineTo(X + 88, Y + 112); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(X + 16, Y + 84); c.lineTo(X + 78, Y + 84); c.stroke();
      // 떨어지는 사람(빨강)
      c.strokeStyle = '#c0392b'; c.fillStyle = '#c0392b'; c.lineWidth = 5;
      c.beginPath(); c.arc(X + 92, Y + 52, 9, 0, 7); c.fill();
      c.beginPath(); c.moveTo(X + 86, Y + 66); c.lineTo(X + 76, Y + 90); c.lineTo(X + 98, Y + 104); c.lineTo(X + 100, Y + 128); // 몸통·다리
      c.moveTo(X + 84, Y + 70); c.lineTo(X + 104, Y + 76); // 팔
      c.stroke();
      // 충격 표시
      c.lineWidth = 3; [[X + 70, Y + 132, X + 62, Y + 142], [X + 82, Y + 136, X + 80, Y + 148], [X + 116, Y + 134, X + 126, Y + 142]].forEach(([x1, y1, x2, y2]) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); });
      // 문구
      c.fillStyle = '#c0392b'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center';
      c.fillText('낙상주의', X + 168, Y + 62);
      c.fillStyle = '#c0392b'; c.fillRect(X + 126, Y + 74, 84, 3);
      c.fillStyle = '#4b5557'; c.font = '13px sans-serif';
      c.fillText('낙상 위험 환자', X + 168, Y + 98); c.fillText('침상 난간을 올려 주세요', X + 168, Y + 118);
      c.textAlign = 'center'; c.lineCap = 'butt';
    }
    // 조명 스위치
    c.fillStyle = '#cfd6d8'; rr(680, 50, 92, 84, 10); c.fill();
    [692, 728].forEach((x) => { c.fillStyle = '#f7f9f9'; rr(x, 58, 32, 68, 6); c.fill(); c.strokeStyle = '#aab3b5'; c.lineWidth = 2; c.stroke(); });
    c.fillStyle = '#6b7476'; c.fillText('조명', 726, 170);
    // OXYGEN
    c.fillStyle = '#1f8a4d'; rr(24, 24, 152, 30, 4); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.fillText('OXYGEN · O₂', 100, 47);
    c.fillStyle = '#2c3b35'; c.beginPath(); c.arc(100, 100, 36, 0, 7); c.fill();
    c.fillStyle = '#1c8a4d'; c.beginPath(); c.arc(100, 100, 29, 0, 7); c.fill();
    c.fillStyle = '#1a2a22'; c.beginPath(); c.arc(100, 100, 12, 0, 7); c.fill();
    // SUCTION
    c.fillStyle = '#f2b400'; rr(209, 24, 126, 30, 4); c.fill();
    c.fillStyle = '#5a4300'; c.font = 'bold 20px sans-serif'; c.fillText('SUCTION', 272, 47);
    c.fillStyle = '#4a3a10'; c.beginPath(); c.arc(272, 100, 36, 0, 7); c.fill();
    c.fillStyle = '#d29d00'; c.beginPath(); c.arc(272, 100, 29, 0, 7); c.fill();
    c.fillStyle = '#3a2d08'; c.beginPath(); c.arc(272, 100, 12, 0, 7); c.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const PW = 1.3, PH = PW * H / W;
    const body = box(PW, PH, 0.04, mat(0xdfe5e6, { roughness: 0.6 }), 0, 1.55, -d / 2 + 0.045);
    g.add(body);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0 }));
    face.position.set(0, 1.55, -d / 2 + 0.0655);
    g.add(face);
    // 콘센트에 꽂힌 것들: 오른쪽 콘센트 ① 핸드폰 충전기(협탁 위 핸드폰으로 연결), ② 활력징후 모니터 전원 플러그
    {
      const zP = -d / 2 + 0.0655, yO = 1.55 + (0.5 - 92 / 220) * PH;
      const xO = (px) => (px / 1280 - 0.5) * PW;
      const tubeAt = (pts, r, m) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pts.length * 12, r, 10), m); g.add(o); return o; };
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      // ① 충전기(흰색 어댑터): 콘센트에 꽂혀 벽면에서 튀어나옴, 아래쪽 USB 포트에서 케이블이 내려와 협탁 위 핸드폰으로 간다
      const x1 = xO(1148);
      const adM = mat(0xf4f5f5, { roughness: 0.4 });
      const ad = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.046, 0.032, 3, 0.006), adM); ad.position.set(x1, yO, zP + 0.016); g.add(ad);
      for (const dx of [-0.0095, 0.0095]) g.add(box(0.003, 0.012, 0.005, mat(0xb9bdc0, { metalness: 0.7, roughness: 0.3 }), x1 + dx, yO, zP + 0.002));
      g.add(box(0.014, 0.006, 0.01, mat(0x2a2e31), x1, yO - 0.025, zP + 0.016)); // 아래 USB 포트 + 케이블 커넥터
      const cabM = mat(0xf0f1f1, { roughness: 0.6 });
      const CZ = -2.1;                      // 협탁 위 핸드폰 위치(아래 참조)
      tubeAt([V(x1, yO - 0.028, zP + 0.016), V(x1 - 0.004, yO - 0.1, zP + 0.03), V(x1 - 0.01, yO - 0.45, zP + 0.05), V(x1 - 0.015, 1.0, zP + 0.06), V(x1 - 0.03, 0.83, zP + 0.1), V(0.585, 0.786, -2.26), V(0.575, 0.786, CZ - 0.083)], 0.0036, cabM);   // 굵기 3.6 mm: 너무 가늘면 멀리서 픽셀보다 가늘어져 선이 깜빡인다
      // ② 활력징후 모니터 전원: 오른쪽 둘째 콘센트에 검은 플러그를 꽂고, 전원선은 아래로 처졌다가 바닥 쪽 스탠드로 이어진다
      const x2 = xO(1232);
      const plM = mat(0x1d2022, { roughness: 0.5 });
      g.add(box(0.044, 0.05, 0.036, plM, x2, yO, zP + 0.018));
      for (const dx of [-0.0095, 0.0095]) g.add(box(0.003, 0.012, 0.005, mat(0xb9bdc0, { metalness: 0.7, roughness: 0.3 }), x2 + dx, yO, zP + 0.002));
      g.add(box(0.03, 0.03, 0.012, plM, x2, yO - 0.035, zP + 0.03)); // 플러그 아래로 나가는 케이블 보호부
      const cordM = mat(0x16181a, { roughness: 0.55 });
      const mon = V(1.464, 1.22, -1.55);     // 활력징후 모니터(스탠드) 뒷면의 전원 입구 근처
      tubeAt([V(x2, yO - 0.04, zP + 0.034), V(x2 + 0.01, yO - 0.12, zP + 0.07), V(0.78, 1.22, -2.28), V(1.05, 1.08, -2.05), V(1.33, 1.1, -1.73), V(mon.x - 0.03, mon.y, mon.z - 0.02), mon], 0.0032, cordM);
    }
    // 패널 위·아래 조명: 위쪽 띠등은 아래로, 아래쪽 띠등은 위로 패널 면을 비춘다 (항상 켜져 있는 야간 보조등)
    const stripM = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
    const zS = -d / 2 + 0.085;
    [1, -1].forEach((dir) => {
      const yS = 1.55 + dir * (PH / 2 + 0.035);
      const strip = box(PW * 0.96, 0.016, 0.03, stripM, 0, yS, zS); g.add(strip);
      const hood = box(PW * 0.98, 0.026, 0.045, mat(0xc9d0d2, { roughness: 0.5 }), 0, yS + dir * 0.016, zS + 0.004); g.add(hood);
      for (const x of [-0.42, 0.42]) { // 좌우에서 패널 면을 훑어 비추는 스포트라이트
        const sp = new THREE.SpotLight(0xfff0d8, 0.55, 2.2, 1.15, 1.0, 1.2);
        sp.position.set(x, yS - dir * 0.0, zS + 0.38);
        sp.target.position.set(x * 0.7, 1.55 - dir * 0.06, -d / 2 + 0.0655); g.add(sp, sp.target);
      }
    });
  }

  // 머리 쪽 모서리의 낮은 수납장: 나무결 시트지 + 가운데 오목한 개방 칸(niche) + 흰 상판 (옷장·냉장고 없음)
  {
    const woodTex = cvTex(256, 256, (c, W2, H2) => {
      const gr = c.createLinearGradient(0, 0, W2, 0); gr.addColorStop(0, '#b98f63'); gr.addColorStop(0.5, '#c59b6d'); gr.addColorStop(1, '#b58a5e');
      c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      for (let k = 0; k < 160; k++) { c.strokeStyle = `rgba(105,70,38,${0.05 + Math.random() * 0.08})`; c.lineWidth = 0.6 + Math.random() * 1.6; const y = Math.random() * H2; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(W2 * 0.3, y + (Math.random() - 0.5) * 6, W2 * 0.7, y + (Math.random() - 0.5) * 6, W2, y + (Math.random() - 0.5) * 4); c.stroke(); }
    });
    const woodM = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 });
    const woodDk = mat(0x9c7449, { roughness: 0.65 });
    const white = mat(0xf2f1ec, { roughness: 0.4 });
    const D = 0.55, L = 1.5, H0 = 0.86;
    const cab = new THREE.Group(); cab.name = 'cabinet';
    cab.position.set(XW + D / 2 + 0.002, 0, -2.5 + 0.025 + L / 2 + 0.01); // 머리 쪽 모서리, 앞면 = +x
    const part = (zc, zl, y0, hh, dep, xo, m) => { const o = box(dep, hh, zl, m, xo, y0 + hh / 2, zc); cab.add(o); return o; };
    const sec = L / 3; // 3구간: 왼쪽 서랍·문 / 가운데 오목 칸 / 오른쪽 문
    const zA = -L / 2 + sec / 2, zB = 0, zC = L / 2 - sec / 2;
    // 좌·우 구간: 속이 찬 몸통 + 문 분할선 + 손잡이 홈
    for (const zc of [zA]) {
      part(zc, sec, 0.08, H0 - 0.08, D, 0, woodM);
      const f = D / 2 + 0.002;
      cab.add(box(0.004, 0.004, sec - 0.02, woodDk, f, 0.08 + (H0 - 0.08) * 0.62, zc)); // 서랍과 문 사이 분할선
      cab.add(box(0.004, (H0 - 0.08) * 0.62 - 0.02, 0.004, woodDk, f, 0.08 + (H0 - 0.08) * 0.31, zc)); // 아래 문 가운데 틈(두 짝)
      cab.add(box(0.012, 0.012, 0.16, mat(0xd8d4cb, { metalness: 0.3, roughness: 0.4 }), f + 0.004, 0.08 + (H0 - 0.08) * 0.62 + 0.04, zc)); // 서랍 손잡이
      cab.add(box(0.012, 0.16, 0.012, mat(0xd8d4cb, { metalness: 0.3, roughness: 0.4 }), f + 0.004, 0.08 + (H0 - 0.08) * 0.34, zc + 0.03));
    }
    // 가운데: 오목 칸 — 뒤쪽으로 0.27 들어간 개방 선반 (바닥·천장·뒷판은 밝은 색, 선반 1장)
    part(zB, sec, 0.08, 0.03, D, 0, woodM);                    // 칸 바닥판
    part(zB, sec, H0 - 0.03, 0.03, D, 0, woodM);               // 칸 윗판
    part(zB, 0.01, 0.11, H0 - 0.14, D - 0.28, -0.14, white);   // 뒷판 (앞면에서 0.28 안쪽)
    cab.add(box(D - 0.26, 0.022, sec - 0.04, woodM, -0.01, 0.08 + (H0 - 0.11) / 2, zB)); // 가운데 선반
    // 칸 안 소품: 위 칸에 물컵 2개·티슈, 아래 칸에 소형 냉장고
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.09, 16), mat(0xe9eef0, { roughness: 0.3, transparent: true, opacity: 0.9 })); cup.position.set(0.02, 0.08 + (H0 - 0.11) / 2 + 0.056, zB - 0.12); cab.add(cup);
    const cup2 = cup.clone(); cup2.position.z = zB - 0.05; cab.add(cup2);
    cab.add(box(0.11, 0.06, 0.1, mat(0xf4eef6, { roughness: 0.9 }), 0.0, 0.08 + (H0 - 0.11) / 2 + 0.042, zB + 0.12));
    // 왼쪽 끝 구간(zC): 서랍장 대신 나무 수납장 틀(양옆 판·바닥판·윗판·뒷판)을 짜 넣고, 그 안에 한 칸짜리(1도어) 소형 냉장고를 끼워 둔다 (앞면은 방 안쪽 +x)
    {
      part(zC - sec / 2 + 0.01, 0.02, 0.08, H0 - 0.08, D, 0, woodM);   // 양옆 판
      part(zC + sec / 2 - 0.01, 0.02, 0.08, H0 - 0.08, D, 0, woodM);
      part(zC, sec, 0.08, 0.03, D, 0, woodM);                          // 바닥판
      part(zC, sec, H0 - 0.04, 0.04, D, 0, woodM);                     // 윗판(냉장고 위 가로대)
      part(zC, sec - 0.04, 0.11, H0 - 0.15, 0.01, -D / 2 + 0.012, white); // 뒷판
      const IH = H0 - 0.04 - 0.11;                                       // 틀 안쪽 높이
      const fr = new THREE.Group(); fr.name = 'miniFridge'; fr.position.set(0, 0.11, zC); cab.add(fr);
      const FW = 0.44, FH = IH - 0.012, FL = sec - 0.04 - 0.012;      // 깊이(x), 높이(y), 폭(z)
      const fx = D / 2 - 0.045 - FW / 2;                                 // 앞면이 장 앞면보다 4.5 cm 안쪽으로 들어가게
      const fm = new THREE.Mesh(new RoundedBoxGeometry(FW, FH, FL, 3, 0.012), mat(0xf1f3f3, { roughness: 0.35 })); fm.position.set(fx, FH / 2 + 0.003, 0); fr.add(fm);
      const door = cvTex(380, 600, (c, W3, H3) => {
        c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, W3, H3);
        c.strokeStyle = '#c3cacc'; c.lineWidth = 6; c.strokeRect(6, 6, W3 - 12, H3 - 12);
        c.fillStyle = '#9aa6aa'; c.fillRect(W3 - 70, 120, 10, 280);                                  // 손잡이(세로 홈)
      });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(FL - 0.016, FH - 0.016), new THREE.MeshStandardMaterial({ map: door, roughness: 0.35 })); front.rotation.y = Math.PI / 2; front.position.set(fx + FW / 2 + 0.0015, FH / 2 + 0.003, 0); fr.add(front);
      const hm = mat(0xaab4b8, { metalness: 0.6, roughness: 0.3 });
      fr.add(box(0.02, 0.28, 0.014, hm, fx + FW / 2 + 0.014, FH * 0.6, -FL / 2 + 0.05));          // 세로 손잡이
      fr.add(box(0.004, 0.008, 0.008, mat(0x3be07a, { emissive: 0x3be07a, emissiveIntensity: 0.9 }), fx + FW / 2 + 0.003, FH * 0.93, FL / 2 - 0.05)); // 작동 표시등
    }
    // 걸레받이 + 흰 상판(앞으로 3 cm 튀어나옴)
    cab.add(box(D - 0.04, 0.08, L - 0.02, mat(0x4a3e33, { roughness: 0.8 }), -0.02, 0.04, 0));
    cab.add(box(D + 0.03, 0.04, L + 0.03, white, 0.015, H0 + 0.02, 0));
    // 환자 병실 전화기: 상판 위 벽 모서리(머리 쪽 벽·왼쪽 벽이 만나는 구석), 앞(+x)을 향한 검은 유선 전화기 (본체 + 경사진 키패드 + 송수화기 + 코일선)
    {
      const ph = new THREE.Group(); ph.name = 'roomPhone'; ph.position.set(-0.1, H0 + 0.04, -0.57); cab.add(ph);
      const blk = mat(0x1b1d1f, { roughness: 0.4 }), blk2 = mat(0x2b2e31, { roughness: 0.45 }), key = mat(0xd9dcdd, { roughness: 0.5 });
      const base = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.05, 0.22, 4, 0.012), blk); base.position.y = 0.025; ph.add(base);
      const padTex = cvTex(256, 320, (c, W2, H2) => {
        c.fillStyle = '#1b1d1f'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#d9dcdd'; c.font = `bold 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        '123456789*0#'.split('').forEach((ch, i) => { const x = 54 + (i % 3) * 74, y = 56 + ((i / 3) | 0) * 66; c.fillStyle = '#3b3f42'; c.beginPath(); c.roundRect(x - 28, y - 24, 56, 48, 10); c.fill(); c.fillStyle = '#e9ecec'; c.fillText(ch, x, y + 2); });
      });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.145), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.5 })); pad.rotation.set(-Math.PI / 2 + 0.0, 0, 0); pad.rotation.order = 'YXZ'; pad.rotation.y = Math.PI / 2; pad.rotation.x = -Math.PI / 2 + 0.22; pad.position.set(0.03, 0.0525, 0.015); pad.rotation.z = 0; ph.add(pad);
      // 송수화기: 본체 위 양쪽 받침(앞뒤)에 얹힌 긴 손잡이
      const hs = new THREE.Group(); hs.position.set(-0.035, 0.07, 0); ph.add(hs);
      const hc = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.17, 6, 14), blk2); hc.rotation.x = Math.PI / 2; hs.add(hc);
      for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.03, 0.03, 20), blk2); e.position.set(0, 0.0, sz * 0.095); e.rotation.z = 0; hs.add(e); }
      // 코일선: 송수화기 → 본체 옆면
      const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const base2 = new THREE.CatmullRomCurve3([V3(-0.045, 0.07, 0.1), V3(-0.07, 0.05, 0.14), V3(-0.02, 0.02, 0.17), V3(0.03, 0.02, 0.145), V3(0.0, 0.03, 0.112)]);
      const pts = []; const N = 420;
      for (let k = 0; k <= N; k++) { const t = k / N, c0 = base2.getPoint(t), tg = base2.getTangent(t).normalize(); const nrm = new THREE.Vector3().crossVectors(tg, V3(0, 1, 0)).normalize(); const bn = new THREE.Vector3().crossVectors(tg, nrm).normalize(); const a = k * 0.9; pts.push(c0.clone().addScaledVector(nrm, Math.cos(a) * 0.006).addScaledVector(bn, Math.sin(a) * 0.006)); }
      ph.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 840, 0.0013, 5), blk2));
    }
    g.add(cab);
  }

  // 보호자용 갈색 인조가죽 소파 — 큰 창 아래, 왼쪽 벽
  {
    const sofa = new THREE.Group(); sofa.name = 'sofa';
    const vinyl = mat(0x6a4731, { roughness: 0.42 });
    const vinylDk = mat(0x573a29, { roughness: 0.5 });
    const rb = (w2, h2, d2, m, x, y, z, r = 0.04) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w2, h2, d2, 4, r), m); o.position.set(x, y, z); sofa.add(o); return o; };
    const SW = 1.6, SD = 0.88;
    rb(SD, 0.2, SW, vinylDk, 0, 0.2, 0, 0.03); // 하부 프레임
    rb(SD - 0.2, 0.17, SW / 2 - 0.1, vinyl, 0.09, 0.39, -SW / 4 + 0.0, 0.06); // 좌석 쿠션 2
    rb(SD - 0.2, 0.17, SW / 2 - 0.1, vinyl, 0.09, 0.39, SW / 4 + 0.0, 0.06);
    rb(0.2, 0.46, SW - 0.3, vinyl, -SD / 2 + 0.12, 0.58, 0, 0.07); // 등받이
    rb(0.16, 0.26, SW / 2 - 0.1, vinyl, -SD / 2 + 0.3, 0.55, -SW / 4, 0.06); // 등 쿠션
    rb(0.16, 0.26, SW / 2 - 0.1, vinyl, -SD / 2 + 0.3, 0.55, SW / 4, 0.06);
    rb(SD - 0.04, 0.2, 0.14, vinylDk, 0, 0.5, -SW / 2 + 0.07, 0.05); // 팔걸이
    rb(SD - 0.04, 0.2, 0.14, vinylDk, 0, 0.5, SW / 2 - 0.07, 0.05);
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b2]) => { const leg = box(0.05, 0.1, 0.05, mat(0x2a2d30), a * (SD / 2 - 0.06), 0.05, b2 * (SW / 2 - 0.06)); sofa.add(leg); });
    sofa.position.set(-w / 2 + 0.025 + SD / 2 + 0.01, 0, 0.5); // 큰 창 아래
    g.add(sofa);
  }

  // 천장 매달린 TV — 환자 정면(발치 쪽), 화면은 침대를 향함
  {
    const tv = new THREE.Group(); tv.name = 'ceilingTV';
    const metalM = mat(0xb9bec2, { roughness: 0.4, metalness: 0.3 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 16), metalM); rod.position.set(0, h - 0.275, 0.1); tv.add(rod);
    tv.add(box(0.2, 0.03, 0.2, metalM, 0, h - 0.015, 0.1)); // 천장 플랜지
    tv.add(box(0.12, 0.1, 0.14, metalM, 0, h - 0.58, 0.07)); // 하단 브라켓
    const tvBody = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.66, 0.06, 4, 0.02), mat(0x15181b, { roughness: 0.5 })); tvBody.position.set(0, h - 0.68, 0); tv.add(tvBody);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 600;
    const c = cv.getContext('2d');
    const gr = c.createLinearGradient(0, 0, 1024, 600); gr.addColorStop(0, '#0b1018'); gr.addColorStop(1, '#16202c');
    c.fillStyle = gr; c.fillRect(0, 0, 1024, 600);
    c.fillStyle = 'rgba(120,150,190,0.10)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(520, 0); c.lineTo(180, 600); c.lineTo(0, 600); c.fill(); // 반사광
    c.fillStyle = 'rgba(180,200,225,0.35)'; c.font = '28px sans-serif'; c.textAlign = 'center'; c.fillText('병실 TV · 대기 화면', 512, 310);
    const stex = new THREE.CanvasTexture(cv); stex.colorSpace = THREE.SRGBColorSpace; stex.anisotropy = 4;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.6), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }));
    scr.rotation.y = Math.PI; scr.position.set(0, h - 0.68, -0.032); tv.add(scr);
    tv.position.set(0, 0, 2.05);
    g.add(tv);
  }

  // 천장 설비 — 라인형 천장 에어컨(왼쪽·오른쪽 한 대씩 대신 한 대), 환풍구(원형 디퓨저), 연기감지기
  {
    const cg = new THREE.Group(); cg.name = 'ceilingHVAC'; g.add(cg);
    const white = mat(0xf1f3f4, { roughness: 0.45 });
    const grey = mat(0x6f777b, { roughness: 0.6 });
    const dark = mat(0x23282b, { roughness: 0.7 });
    // 1) 천장형 에어컨(사진): 넓고 납작한 흰 본체 + 한쪽 긴 변의 은색 알루미늄 테두리 + 가는 이음선 + 아래쪽 가는 루버 그릴 + 우측 하단 표시창
    const ac = new THREE.Group(); ac.name = 'ceilingAircon';
    const L = 1.5, Wd = 0.4, Ht = 0.012;   // 천장에 매립: 본체가 천장 면에서 1.2 cm만 나온다(턱 없음)
    const silver = mat(0xcfd3d6, { roughness: 0.3, metalness: 0.65 });
    const panelM = mat(0xf4f5f4, { roughness: 0.42 });
    ac.add(box(L + 0.014, 0.003, Wd + 0.014, mat(0x8a9195, { roughness: 0.8 }), 0, h - 0.0015, 0));   // 천장 개구부 틈(얇은 그림자 선)
    ac.add(box(L, Ht, Wd, panelM, 0, h - Ht / 2 - 0.001, 0));                                // 본체
    ac.add(box(L, 0.013, 0.026, silver, 0, h - 0.0065, Wd / 2 - 0.013));                // 뒤쪽(벽쪽) 긴 변 은색 알루미늄 몰딩
    
    ac.add(box(L - 0.02, 0.0016, 0.0035, mat(0x7a8084, { roughness: 0.6 }), 0, h - Ht - 0.0008, Wd / 2 - 0.085)); // 패널 이음선(얇은 검은 선)
    // 아래쪽 가는 루버 그릴: 어두운 오목판 + 가는 슬랫 다수
    const GL = L * 0.86, GW = 0.115, gz = -Wd / 2 + 0.085, gx = -0.02;
    ac.add(box(GL, 0.003, GW, mat(0x6b7276, { roughness: 0.7 }), gx, h - Ht - 0.0025, gz));
    for (let k = 0; k < 11; k++) ac.add(box(GL - 0.01, 0.003, 0.0042, panelM, gx, h - Ht - 0.0035, gz - GW / 2 + 0.008 + k * (GW - 0.016) / 10));
    ac.add(box(0.03, 0.002, 0.012, mat(0xdfe3e5, { roughness: 0.4 }), L / 2 - 0.07, h - Ht - 0.001, -Wd / 2 + 0.2));  // 우측 하단 작은 표시창
    ac.position.set(1.35, 0, -0.55); ac.rotation.y = Math.PI / 2;                                // 침대 오른쪽(모니터 쪽) 천장, 침대와 나란히, 그릴이 침대 쪽
    cg.add(ac);
    // 2) 환풍구: 원형 디퓨저(동심원 링 + 격자 구멍)
    const vent = (x, z, r) => {
      const v = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 40), white); ring.position.y = h - 0.006; v.add(ring);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.014, 40), grey); inner.position.y = h - 0.007; v.add(inner);
      [0.7, 0.55, 0.4].forEach((k, i) => {
        const rg = new THREE.Mesh(new THREE.TorusGeometry(r * k, 0.004, 6, 40), white); rg.rotation.x = Math.PI / 2; rg.position.y = h - 0.016 - i * 0.002; v.add(rg);
      });
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.02, 24), white); hub.position.y = h - 0.012; v.add(hub);
      v.position.set(x, 0, z); return v;
    };
    cg.add(vent(-1.2, 0.2, 0.16));      // 환풍기 1 (왼쪽 벽 쪽)
    cg.add(vent(1.2, 1.9, 0.13));       // 환풍기 2 (문 쪽, 작은 것)
    // 3) 연기감지기 + 스프링클러 헤드
    const det = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.03, 28), white); det.position.set(-1.2, h - 0.015, -1.4); cg.add(det);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), mat(0xff3a2a, { emissive: 0xff3a2a, emissiveIntensity: 1 })); led.position.set(-1.2 + 0.03, h - 0.031, -1.4); cg.add(led);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), mat(0xc9ced1, { metalness: 0.5, roughness: 0.35 })); sp.position.set(0.9, h - 0.006, 0.9); cg.add(sp);
  }

  // 활력징후 모니터 화면(캔버스): 측정 전에는 '--'
  const monCanvas = document.createElement('canvas'); monCanvas.width = 640; monCanvas.height = 420;
  const monTex = new THREE.CanvasTexture(monCanvas); monTex.colorSpace = THREE.SRGBColorSpace; monTex.anisotropy = 4;
  let monMeasured = null; let monPhase = 0;
  function drawMonitor(measured, t = 0) {
    // A 병실 모니터와 같은 배치: 상단 환자 줄 + 큰 NIBP + 맥박 + 체온. 혈압 커프 + 손가락 SpO₂ 센서가 연결되어 있다
    const c = monCanvas.getContext('2d'); const W = 640, H = 420; const F = 'sans-serif';
    c.fillStyle = '#050a0d'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0f1a20'; c.fillRect(0, 0, W, 40);
    c.fillStyle = '#8fa3ad'; c.font = `20px ${F}`; c.textAlign = 'left'; c.fillText('SP 환자 (M/80) · 성인', 16, 28);
    const v = measured ? { bp: '148/86', map: '(107)', hr: '106', bt: '38.4' } : { bp: '--/--', map: '(--)', hr: '--', bt: '--.-' };
    const dim = measured ? 1 : 0.4;
    c.fillStyle = `rgba(255,255,255,${dim})`; c.font = `bold 26px ${F}`; c.fillText('NIBP', 22, 90);
    c.fillStyle = '#8fa3ad'; c.font = `18px ${F}`; c.fillText('mmHg · 수동 측정', 96, 90);
    c.fillStyle = `rgba(255,255,255,${dim})`; c.font = `bold 104px ${F}`; c.fillText(v.bp, 22, 200);
    c.font = `bold 38px ${F}`; c.fillText(v.map, 22, 248);
    c.fillStyle = `rgba(61,255,122,${dim})`; c.font = `bold 26px ${F}`; c.fillText('PR', 440, 90);
    c.fillStyle = '#8fa3ad'; c.font = `18px ${F}`; c.fillText('bpm', 486, 90);
    c.fillStyle = `rgba(61,255,122,${dim})`; c.font = `bold 92px ${F}`; c.fillText(v.hr, 440, 180);
    // SpO₂: 환자 손가락 센서가 연결되어 있으므로 측정하면 수치와 맥파가 나온다
    c.fillStyle = `rgba(111,211,255,${dim})`; c.font = `bold 26px ${F}`; c.fillText('SpO₂', 340, 330);
    c.fillStyle = '#8fa3ad'; c.font = `18px ${F}`; c.fillText('%', 410, 330);
    c.fillStyle = `rgba(111,211,255,${dim})`; c.font = `bold 72px ${F}`; c.fillText(measured ? '95' : '--', 340, 400);
    if (measured) { c.strokeStyle = 'rgba(111,211,255,0.9)'; c.lineWidth = 3; c.beginPath(); for (let x = 450; x <= 620; x += 2) { const ph = ((x - 450) / 42 + t * 1.8) % 1; const y = 392 - 46 * (Math.exp(-(((ph - 0.22) / 0.1) ** 2)) + 0.35 * Math.exp(-(((ph - 0.55) / 0.12) ** 2))); if (x === 450) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = `rgba(255,209,102,${dim})`; c.font = `bold 24px ${F}`; c.fillText('TEMP', 22, 330);
    c.font = `bold 56px ${F}`; c.fillText(`${v.bt} ℃`, 22, 392);
    monTex.needsUpdate = true;
  }
  drawMonitor(false);
  function setMonitor(measured) { if (measured !== monMeasured) { monMeasured = measured; drawMonitor(measured, monPhase); } }

  // GLB 로드: 손 위생 코너(오른쪽 벽, 문 오른쪽) + 모니터·거치대
  const loadFixtures = async () => {
    const base = new URL('../assets/', import.meta.url);
    const L = new GLTFLoader();
    const get = async (n) => {
      const gl = await L.loadAsync(new URL(n, base).href);
      gl.scene.traverse((o) => { if (o.isMesh) { const m = o.material; m.metalness = Math.min(m.metalness || 0, 0.25); m.metalnessMap = null; m.roughness = Math.max(m.roughness ?? 0.6, 0.45); m.needsUpdate = true; } });
      return gl.scene;
    };
    const place = (obj, scale, x, y, z, ry) => { obj.scale.setScalar(scale); obj.position.set(x, y, z); obj.rotation.y = ry; station.add(obj); };
    try {
      const [sink, towel, san, soap] = await Promise.all([get('sink.glb'), get('towel.glb'), get('sanitizer.glb'), get('soap.glb')]);
      const wall = w / 2 - 0.025; // 오른쪽 벽 안쪽 면 x
      const toRoom = -Math.PI / 2; // 모델 앞(+z)을 방 안쪽(-x)으로
      const sS = 0.28; // 세면대 길이 약 0.53 m
      // 문(z 0.73~1.68)을 열고 들어온 간호사의 오른쪽 = 문보다 -z쪽(침대 쪽)
      place(sink, sS, wall - 1.07 * sS / 2 - 0.01, 0.86 - 0.57 * sS, 0.35, Math.PI);
      place(towel, 0.2, wall - 0.59 * 0.2 / 2, 1.42, -0.04, toRoom);   // 거울(z 0.35) 왼쪽
      place(san, 0.13, wall - 1.27 * 0.13 / 2, 1.30, 0.66, toRoom);   // 거울 오른쪽(문 쪽)
      place(soap, 0.115, wall - 0.05, 0.86 + 0.95 * 0.115, 0.15, toRoom);
      stationFallback.visible = false;
    } catch (e) { console.warn('세면 코너 GLB 로드 실패(기본 상자로 대체):', e); }
    try {
      const [mon, stand] = await Promise.all([get('monitor.glb'), get('mstand.glb')]);
      const grp = new THREE.Group(); grp.name = 'vitalMonitor';
      // 환자 왼쪽(+x) 머리 쪽, 간호사 쪽(+z)을 향하게
      grp.position.set(1.4, 0, -1.45); grp.rotation.y = -0.55;
      const sSt = 0.58; stand.scale.setScalar(sSt); stand.position.y = 0.951 * sSt; grp.add(stand);
      const sM = 0.2; mon.scale.setScalar(sM); mon.position.set(0, 0.951 * sSt * 2 + 0.951 * sM + 0.02, 0); grp.add(mon);
      // 화면 위치: 정면(+z)에서 화면 중앙으로 광선을 쏴서 표면 깊이를 찾는다
      mon.updateMatrixWorld(true);
      const rc = new THREE.Raycaster(new THREE.Vector3(0.02 * sM, mon.position.y + 0.1 * sM, 5), new THREE.Vector3(0, 0, -1));
      const hit = rc.intersectObject(mon, true)[0];
      const zFront = hit ? hit.point.z - mon.position.z : 0.5 * sM; // 월드(스케일 적용) 기준 깊이
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.2 * sM, 0.76 * sM), new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false }));
      screen.position.set(0.02 * sM, mon.position.y + 0.1 * sM, mon.position.z + zFront + 0.003);
      grp.add(screen);
      // 스탠드 바구니 정리 (A 병실과 동일): 모니터 옆 포트에서 나온 회색 심전도(ECG) 케이블이 바구니에 둥글게 감겨 있고,
      // 리드선 3개(흰·검·빨) 끝 집게, 심전도 전극 패치 봉투 + 낱개 전극 1장, 일회용 SpO₂ 센서 봉투 1개 (상품명 없는 일반 포장)
      {
        const V = (x, y, z) => new THREE.Vector3(x, y, z);
        const bk = new THREE.Group(); bk.name = 'monitorBasketItems'; bk.scale.setScalar(sSt / 0.568); grp.add(bk); // A 스탠드(높이 1.08 m)와 같은 배율로 맞춤
        const addM = (par, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
        const CYL = (r, h, n = 12) => new THREE.CylinderGeometry(r, r, h, n);
        const tubeM = (pts, r, col) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 5, r, 8), mat(col, { roughness: 0.55 }));
        const BX = 0.035, BY = 0.797, BZ = -0.1;
        const port = V(-0.165, 1.13, 0.02);
        const plug = addM(bk, CYL(0.009, 0.03), mat(0x7d858b, { roughness: 0.45 }), port.x - 0.012, port.y, port.z); plug.rotation.z = Math.PI / 2;
        const pts = [V(port.x - 0.025, port.y, port.z), V(port.x - 0.05, port.y - 0.05, port.z + 0.01), V(-0.12, 0.96, -0.13), V(-0.095, 0.905, -0.125), V(-0.06, 0.845, -0.11)];
        const RX = 0.06, RZ = 0.05, TURN = 2.4;
        for (let i = 1; i <= 44; i++) { const t = i / 44, a = Math.PI + t * TURN * Math.PI * 2, k = 1 - t * 0.25;
          pts.push(V(BX + Math.cos(a) * RX * k, BY + 0.03 - t * 0.016 + 0.003 * Math.sin(a * 3), BZ + Math.sin(a) * RZ * k)); }
        const yoke = pts[pts.length - 1].clone();
        bk.add(tubeM(pts, 0.0034, 0x8f979d));
        addM(bk, CYL(0.007, 0.022, 10), mat(0x6f777c, { roughness: 0.5 }), yoke.x, yoke.y, yoke.z).rotation.x = Math.PI / 2;
        [[0xf3f3f0, 0.0, -0.04], [0x2a2a2a, 0.03, -0.02], [0xd8282f, 0.045, 0.01]].forEach(([col, dx, dz]) => {
          const end = V(Math.min(0.14, yoke.x + 0.05 + dx), BY + 0.02, Math.max(-0.155, Math.min(-0.05, yoke.z + dz)));
          bk.add(tubeM([yoke.clone().add(V(0, 0, 0.012)), yoke.clone().lerp(end, 0.5).add(V(0, 0.012, 0)), end], 0.0018, 0x9aa1a6));
          const clip = new THREE.Group(); clip.position.set(end.x + 0.012, end.y, end.z); clip.rotation.y = -Math.atan2(dz, dx); bk.add(clip);
          addM(clip, new THREE.BoxGeometry(0.026, 0.009, 0.013), mat(col, { roughness: 0.4 }), 0.008, 0, 0);
          addM(clip, CYL(0.0035, 0.006, 8), mat(0xc0c5c8, { metalness: 0.6, roughness: 0.3 }), 0.018, -0.004, 0);
        });
        const pouch = (w2, h2, draw, x, y, z, rx, ry) => {
          const tex = cvTex(256, Math.round(256 * h2 / w2), draw, 2);
          const side = mat(0xf2f4f5);
          const m = new THREE.Mesh(new THREE.BoxGeometry(w2, 0.004, h2), [side, side, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }), mat(0xe6eaec), side, side]);
          m.position.set(x, y, z); m.rotation.set(rx, ry, 0); bk.add(m); return m;
        };
        pouch(0.1, 0.115, (c, W2, H2) => {   // 심전도 전극 패치 봉투
          c.fillStyle = '#f7f8f9'; c.fillRect(0, 0, W2, H2);
          c.fillStyle = '#1d4f9e'; c.beginPath(); c.moveTo(0, H2 * 0.2); c.lineTo(W2 * 0.75, H2 * 0.2); c.lineTo(W2 * 0.62, H2 * 0.62); c.lineTo(0, H2 * 0.62); c.fill();
          c.fillStyle = '#fff'; c.font = `bold 30px ${FONT}`; c.fillText('ECG', 14, H2 * 0.34); c.font = `bold 17px ${FONT}`; c.fillText('Electrodes', 14, H2 * 0.43);
          c.font = `13px ${FONT}`; c.fillText('심전도 전극 · 성인용', 14, H2 * 0.53);
          c.fillStyle = '#1d4f9e'; c.font = `bold 15px ${FONT}`; c.fillText('Foam · Adult · 50ea', 14, H2 * 0.72);
          for (const [x, y] of [[W2 * 0.68, H2 * 0.86], [W2 * 0.86, H2 * 0.86]]) { c.fillStyle = '#fff'; c.strokeStyle = '#c9ced2'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 22, 18, 0, 0, 7); c.fill(); c.stroke(); }
          c.fillStyle = '#d33'; c.fillRect(14, H2 * 0.82, 90, 3);
        }, -0.035, BY + 0.004, -0.105, 0.03, 0.25);
        { const e = new THREE.Group(); e.position.set(-0.07, BY + 0.01, -0.06); e.rotation.y = 0.5; bk.add(e);   // 낱개 전극 1장
          const pad = addM(e, CYL(0.022, 0.0025, 24), mat(0xfafafa, { roughness: 0.8 })); pad.scale.set(1, 1, 0.82);
          addM(e, CYL(0.0045, 0.005, 12), mat(0xbfc5c9, { metalness: 0.6, roughness: 0.3 }), 0, 0.003, 0); }
        pouch(0.09, 0.125, (c, W2, H2) => {  // 일회용 SpO₂ 센서 봉투 (바구니 벽에 비스듬히)
          c.fillStyle = '#f5f7f8'; c.fillRect(0, 0, W2, H2);
          c.fillStyle = '#1e5aa8'; c.fillRect(0, H2 * 0.14, W2 * 0.78, H2 * 0.46);
          c.fillStyle = '#fff'; c.font = `bold 26px ${FONT}`; c.fillText('SpO₂', 14, H2 * 0.27); c.font = `bold 16px ${FONT}`; c.fillText('Sensor · Adult', 14, H2 * 0.36);
          c.font = `13px ${FONT}`; c.fillText('일회용 산소포화도 센서', 14, H2 * 0.45);
          c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(20, H2 * 0.53); c.quadraticCurveTo(70, H2 * 0.49, 120, H2 * 0.53); c.stroke();
          c.fillStyle = '#f2c9a0'; c.beginPath(); c.ellipse(W2 * 0.62, H2 * 0.8, 40, 14, -0.2, 0, 7); c.fill();
          c.fillStyle = '#2f62b0'; c.fillRect(W2 * 0.66, H2 * 0.76, 22, 18);
          c.fillStyle = '#7a8288'; c.font = `11px ${FONT}`; c.fillText('LOT 2611 · EXP 2028-10', 14, H2 * 0.95);
        }, 0.115, BY + 0.058, 0.01, Math.PI / 2 - 0.28, 0);
      }
      g.add(grp);
    } catch (e) { console.warn('모니터 GLB 로드 실패:', e); }
  };
  const fixturesReady = loadFixtures();

  // 벽시계 (수납장 위 왼쪽 벽): 둥근 아날로그 시계, setClock('HH:MM')으로 시각이 바뀜
  const clockHands = {};
  {
    const R = 0.16;
    const cg = new THREE.Group(); cg.name = 'wallClock'; cg.position.set(XW + 0.004, 2.0, -1.45); cg.rotation.y = Math.PI / 2; g.add(cg);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.014, R + 0.014, 0.016, 40), mat(0x25292d, { roughness: 0.4, metalness: 0.3 })); rim.rotation.x = Math.PI / 2; rim.position.z = 0.008; cg.add(rim);
    const ft = cvTex(512, 512, (c, W2, H2) => {
      c.fillStyle = '#fdfdfb'; c.beginPath(); c.arc(W2 / 2, H2 / 2, W2 / 2, 0, 7); c.fill();
      for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2, big = k % 5 === 0, r1 = W2 / 2 - (big ? 44 : 26), r2 = W2 / 2 - 12;
        c.strokeStyle = '#25292d'; c.lineWidth = big ? 9 : 3; c.beginPath(); c.moveTo(W2 / 2 + Math.sin(a) * r1, H2 / 2 - Math.cos(a) * r1); c.lineTo(W2 / 2 + Math.sin(a) * r2, H2 / 2 - Math.cos(a) * r2); c.stroke(); }
      c.fillStyle = '#25292d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold 52px ${FONT}`;
      for (let n = 1; n <= 12; n++) { const a = n / 12 * Math.PI * 2; c.fillText(String(n), W2 / 2 + Math.sin(a) * 176, H2 / 2 - Math.cos(a) * 176 + 2); }
    });
    const face = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.5 })); face.position.z = 0.0165; cg.add(face);
    const hand = (len, wd, col, z) => { const pv = new THREE.Group(); pv.position.z = z; cg.add(pv); const m = box(wd, len, 0.003, mat(col, { roughness: 0.4 }), 0, len * 0.4, 0); pv.add(m); return pv; };
    clockHands.h = hand(R * 0.5, 0.011, 0x1c1f22, 0.0185); clockHands.m = hand(R * 0.78, 0.007, 0x1c1f22, 0.0205);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 16), mat(0xd32f2f)); cap.rotation.x = Math.PI / 2; cap.position.z = 0.0225; cg.add(cap);
  }
  function setClock(text) {
    const m = /(\d+):(\d+)/.exec(text); if (!m || !clockHands.h) return;
    const hh = +m[1] % 12, mm = +m[2];
    clockHands.m.rotation.z = -(mm / 60) * Math.PI * 2;
    clockHands.h.rotation.z = -((hh + mm / 60) / 12) * Math.PI * 2;
  }
  setClock('02:00');

  // 벽 달력 (수납장 위, 머리 쪽 모서리): A 병실과 같은 3단 달력 — 2026년 11월 · 12월 · 2027년 1월 (가운데가 이번 달)
  {
    const CW = 0.3, CH = 0.66, K = 5 / 3;
    const cg = new THREE.Group(); cg.name = 'wallCalendar'; cg.position.set(XW + 0.006, 1.78, -2.02); cg.rotation.y = Math.PI / 2; cg.scale.setScalar(K); g.add(cg);
    cg.add(box(CW + 0.01, CH + 0.01, 0.006, mat(0xf4f4f0, { roughness: 0.7 }), 0, 0, 0));
    const tex = cvTex(600, 1320, (c, W2, H2) => {
      c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, W2, H2);
      c.save(); c.beginPath(); c.rect(0, 0, W2, 300); c.clip();
      const sky = c.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#9ec9e6'); sky.addColorStop(1, '#e8f3fa'); c.fillStyle = sky; c.fillRect(0, 0, W2, 300);
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0, 270); c.quadraticCurveTo(200, 205, 360, 255); c.quadraticCurveTo(480, 290, 600, 232); c.lineTo(600, 300); c.lineTo(0, 300); c.fill();
      for (const [tx, ty, sc] of [[190, 130, 0.95], [330, 170, 0.66], [440, 158, 0.52]]) {
        c.fillStyle = '#2f6b4a';
        for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(tx, ty - 70 * sc + k * 38 * sc); c.lineTo(tx - (42 + k * 18) * sc, ty - 10 * sc + k * 38 * sc); c.lineTo(tx + (42 + k * 18) * sc, ty - 10 * sc + k * 38 * sc); c.fill(); }
        c.fillStyle = '#6b4a2e'; c.fillRect(tx - 7 * sc, ty + 100 * sc, 14 * sc, 22 * sc); c.fillStyle = '#e8c547'; c.beginPath(); c.arc(tx, ty - 78 * sc, 7 * sc, 0, 7); c.fill();
      }
      c.fillStyle = '#ffffff'; for (let k = 0; k < 40; k++) { c.beginPath(); c.arc((k * 97) % 600, (k * 53) % 230, 2 + (k % 3), 0, 7); c.fill(); }
      c.restore();
      const names = ['일', '월', '화', '수', '목', '금', '토'], x0 = 36, cw = (W2 - 72) / 7;
      const dayCol = (col, hol) => hol || col === 0 ? '#d64541' : col === 6 ? '#3b6fb6' : '#2b343a';
      const month = (ko, en, ty, ny, dy, rh, fs, nfs, first, days, hols, big) => {
        c.textAlign = big ? 'center' : 'left'; c.textBaseline = 'alphabetic';
        c.fillStyle = big ? '#c0392b' : '#39444b'; c.font = `bold ${big ? 78 : 42}px ${FONT}`; c.fillText(ko, big ? W2 / 2 : x0, ty);
        c.fillStyle = '#6b7780'; c.font = `bold ${big ? 26 : 20}px Arial, Helvetica, sans-serif`;
        if (big) c.fillText(en, W2 / 2, ty + 37); else c.fillText(en, x0 + 104, ty);
        c.textAlign = 'center'; c.font = `bold ${nfs}px ${FONT}`;
        names.forEach((n, k) => { c.fillStyle = k === 0 ? '#d64541' : k === 6 ? '#3b6fb6' : '#39444b'; c.fillText(n, x0 + cw * (k + 0.5), ny); });
        c.strokeStyle = '#cfd6da'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, ny + 12); c.lineTo(W2 - x0, ny + 12); c.stroke();
        c.font = `${fs}px ${FONT}`;
        for (let d2 = 1; d2 <= days; d2++) {
          const idx = first + d2 - 1, col = idx % 7, row = Math.floor(idx / 7), hol = hols[d2];
          c.fillStyle = dayCol(col, hol); c.fillText(String(d2), x0 + cw * (col + 0.5), dy + row * rh);
          if (hol) { c.fillStyle = '#d64541'; c.font = `${big ? 18 : 13}px ${FONT}`; c.fillText(hol, x0 + cw * (col + 0.5), dy + row * rh + (big ? 22 : 14)); c.font = `${fs}px ${FONT}`; }
        }
      };
      month('11월', 'NOVEMBER 2026', 346, 386, 424, 31, 23, 19, 0, 30, {}, false);
      c.fillStyle = '#eef3f6'; c.fillRect(0, 566, W2, 6); c.fillStyle = '#f2f5f4'; c.fillRect(0, 572, W2, 456);
      month('12월', 'DECEMBER 2026', 636, 702, 752, 54, 34, 28, 2, 31, { 25: '성탄절' }, true);
      c.fillStyle = '#eef3f6'; c.fillRect(0, 1028, W2, 6);
      month('1월', 'JANUARY 2027', 1078, 1118, 1156, 31, 23, 19, 5, 31, { 1: '신정' }, false);
    }, 8);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); sheet.position.z = 0.0045; cg.add(sheet);
    cg.add(box(0.045, 0.012, 0.012, mat(0x333a3f, { metalness: 0.4, roughness: 0.4 }), 0, CH / 2 + 0.002, 0.004));
  }

  // 침상 머리 위 벽: 병실 전등 스위치 · 전등 리모컨 거치대(코일선) · 에어컨 리모컨 거치대
  {
    const WZ = -d / 2 + 0.025; // 머리 벽 안쪽 면 z
    const hg = new THREE.Group(); hg.name = 'headControls'; hg.position.set(0, 1.18, WZ + 0.002); hg.scale.setScalar(0.8); g.add(hg); // 누운 환자·간호사 손이 닿는 낮은 위치(머리 쪽 패널 아래) // 앞면 = +z
    const plate = mat(0xf1f1ed, { roughness: 0.45 });
    // 전등 스위치 (2구 + 표지)
    hg.add(box(0.09, 0.13, 0.012, plate, 0.72, 0, 0.006));
    for (const dy of [0.03, -0.03]) { hg.add(box(0.032, 0.046, 0.008, mat(0xfbfbf8, { roughness: 0.35 }), 0.72, dy, 0.014)); hg.add(box(0.034, 0.002, 0.004, mat(0xb7b7b0), 0.72, dy + 0.0, 0.019)); }
    const lbl = (txt, w2, h2, fg = '#4b5557', bg = '#ffffffcc', fs = 34) => { const t = cvTex(256, Math.round(256 * h2 / w2), (c, W2, H2) => { c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.fillStyle = fg; c.font = `bold ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W2 / 2, H2 / 2 + 2); }); return new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); };
    const l1 = lbl('병실 조명', 0.09, 0.03); l1.position.set(0.72, -0.092, 0.013); hg.add(l1);
    const AX = -1.0; // 침대 라인(난간 x≈±0.5) 바깥쪽 벽(hg 배율 0.8 → 월드 x -0.8)
    // 에어컨 리모컨 거치대
    hg.add(box(0.085, 0.2, 0.03, plate, AX, 0, 0.015));
    hg.add(box(0.064, 0.17, 0.012, mat(0xe3e3de, { roughness: 0.5 }), AX, -0.005, 0.034));
    const acr = box(0.05, 0.16, 0.016, mat(0xf5f5f2, { roughness: 0.4 }), AX, 0.012, 0.044); hg.add(acr);
    hg.add(box(0.034, 0.03, 0.004, mat(0x2d3b44), AX, 0.07, 0.054));
    hg.add(box(0.012, 0.012, 0.004, mat(0x3a8dde), AX, 0.03, 0.054)); hg.add(box(0.012, 0.012, 0.004, mat(0xd9534f), AX + 0.02, 0.03, 0.054));
    for (let k = 0; k < 3; k++) for (let m2 = 0; m2 < 3; m2++) hg.add(box(0.011, 0.011, 0.004, mat(0xb9c2c4), AX - 0.016 + m2 * 0.016, 0.003 - k * 0.022, 0.054));
    const l3 = lbl('에어컨 리모컨', 0.115, 0.032, '#2a2f31', '#ffffff', 30); l3.position.set(AX, -0.12, 0.031); hg.add(l3);

    // 간호사 호출기(인터폰): 흰 본체 + 스피커 그릴 + 통화·해제·호출 버튼 + 마이크 + 송수화기(코일선으로 연결)
    {
      const ng = new THREE.Group(); ng.name = 'nurseCallStation'; ng.position.set((960 / 1280 - 0.5) * 1.3, 1.5565, -d / 2 + 0.0655); ng.scale.setScalar(0.5); g.add(ng); // 헤드월 패널 안: 조명 스위치와 220V 콘센트 사이(옛 빨간 호출 버튼 자리)
      const white = mat(0xf3f4f3, { roughness: 0.45 }), grey = mat(0xc9cfd0, { roughness: 0.5 });
      ng.add(box(0.36, 0.19, 0.018, white, 0, 0, 0.009));
      ng.add(box(0.36, 0.012, 0.02, grey, 0, 0.1, 0.01)); ng.add(box(0.36, 0.012, 0.02, grey, 0, -0.1, 0.01));
      const face = cvTex(512, 280, (c, W2, H2) => {
        c.fillStyle = '#f7f8f7'; c.fillRect(0, 0, W2, H2);
        c.fillStyle = '#2a2f31'; c.font = `bold 26px ${FONT}`; c.textAlign = 'center'; c.fillText('간 호 사 호 출 기', W2 * 0.44, 32);
        c.fillStyle = '#5b6567'; for (let r = 0; r < 7; r++) for (let q = 0; q < 8; q++) { c.beginPath(); c.arc(86 + q * 20, 70 + r * 19, 5.4, 0, 7); c.fill(); }   // 스피커 그릴
        const btn = (x, col, t) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, 70, 56, 46, 6); c.fill(); c.fillStyle = '#2a2f31'; c.font = `bold 15px ${FONT}`; c.fillText(t, x + 28, 140); };
        btn(274, '#2f8f55', '통화'); btn(342, '#e1932b', '해제'); btn(410, '#d6403a', '호출');
        c.fillStyle = '#2a2f31'; c.beginPath(); c.arc(300, 205, 5, 0, 7); c.fill(); c.font = `bold 14px ${FONT}`; c.fillText('MIC', 300, 232);
      });
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.164), new THREE.MeshBasicMaterial({ map: face, toneMapped: false })); fp.position.set(0.03, 0, 0.0195); ng.add(fp);
      // 송수화기: 왼쪽에 세로로 걸려 있음
      const hs = new THREE.Group(); hs.position.set(-0.152, 0.005, 0.03); ng.add(hs);
      const hm = mat(0xf7f7f5, { roughness: 0.35 });
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.12, 16), hm); hs.add(grip);
      for (const sy of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 16, 12), hm); e.position.y = sy * 0.065; e.scale.set(1, 0.9, 0.8); hs.add(e); }
      hs.add(box(0.012, 0.014, 0.01, mat(0x3a3f41), 0, 0.045, 0.012));
      // 단자(오른쪽 아래) + 코일선
      const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 14), mat(0xb9c0c3, { metalness: 0.7, roughness: 0.3 })); jack.rotation.x = Math.PI / 2; jack.position.set(0.15, -0.04, 0.026); ng.add(jack);
      const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
      const base = new THREE.CatmullRomCurve3([V3(-0.152, -0.07, 0.034), V3(-0.158, -0.16, 0.08), V3(-0.14, -0.27, 0.15), V3(-0.12, -0.42, 0.16), V3(-0.03, -0.58, 0.165), V3(0.07, -0.53, 0.16), V3(0.15, -0.33, 0.15), V3(0.152, -0.2, 0.12), V3(0.152, -0.09, 0.06), V3(0.15, -0.045, 0.034)]);   // 길이 1.5배, 아래 조명 후드(앞면 z≈0.11)보다 앞으로 늘어져 가려지지 않는다
      const pts = []; const N = 1050; const up = V3(0, 0, 1);
      for (let k = 0; k <= N; k++) { const t = k / N, c0 = base.getPoint(t), tg = base.getTangent(t).normalize(); const nrm = new THREE.Vector3().crossVectors(tg, up).normalize(); const bn = new THREE.Vector3().crossVectors(tg, nrm).normalize(); const a = k * 0.85; pts.push(c0.clone().addScaledVector(nrm, Math.cos(a) * 0.0095).addScaledVector(bn, Math.sin(a) * 0.0095)); }
      ng.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 2100, 0.0032, 6), mat(0xf1f2f0, { roughness: 0.5 })));
    }
  }

  // 병실 전등 소등 스위치: 비상대피안내도 바로 아래 (오른쪽 벽)
  {
    const sg2 = new THREE.Group(); sg2.name = 'roomLightSwitch'; sg2.position.set(w / 2 - 0.025 - 0.004, 1.04, 0.5); sg2.rotation.y = -Math.PI / 2; g.add(sg2);  // 앞면이 방 안쪽(-x)을 향함
    const pl = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.1, 0.014, 3, 0.006), mat(0xf1f2f0, { roughness: 0.45 })); pl.position.z = 0.007; sg2.add(pl);
    const inner = box(0.082, 0.082, 0.004, mat(0xe2e5e3, { roughness: 0.5 }), 0, 0, 0.0145); sg2.add(inner);
    for (const kx of [-0.022, 0.022]) {
      sg2.add(box(0.03, 0.054, 0.006, mat(0xfafbfa, { roughness: 0.35 }), kx, 0, 0.019));
      sg2.add(box(0.034, 0.058, 0.002, mat(0xbfc5c3, { roughness: 0.5 }), kx, 0, 0.0165));
      sg2.add(box(0.012, 0.004, 0.002, mat(0x3a8dde, { emissive: 0x3a8dde, emissiveIntensity: 0.9 }), kx, 0.02, 0.0225)); // 위치 표시 LED
    }
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.036), new THREE.MeshBasicMaterial({ map: cvTex(480, 144, (c, W3, H3) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, W3, H3); c.strokeStyle = '#8a9093'; c.lineWidth = 6; c.strokeRect(3, 3, W3 - 6, H3 - 6);
      c.fillStyle = '#23292c'; c.font = `bold 52px ${FONT}`; c.textAlign = 'center'; c.fillText('병실 전등 소등', W3 / 2, 70); c.font = `34px ${FONT}`; c.fillStyle = '#5b6567'; c.fillText('복도 · 병실', W3 / 2, 116);
    }), toneMapped: false })); lb.position.set(0, -0.075, 0.001); sg2.add(lb);
  }

  // 비상대피안내도 (오른쪽 벽, 문과 발치 모서리 사이)
  {
    const PW = 0.4, PH = 0.58;
    const sg = new THREE.Group(); sg.name = 'evacMap'; sg.position.set(w / 2 - 0.025 - 0.006, 1.5, 0.5); sg.rotation.y = -Math.PI / 2; g.add(sg); // 앞면이 방 안쪽(-x)
    const tex = cvTex(800, 1160, (c, W2, H2) => {
      const rr = (x, y, ww, hh, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + ww, y, x + ww, y + hh, r); c.arcTo(x + ww, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + ww, y, r); c.closePath(); };
      c.fillStyle = '#6b5a52'; rr(0, 0, W2, H2, 60); c.fill(); c.fillStyle = '#efefee'; rr(26, 26, W2 - 52, H2 - 52, 42); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#2b2b2b'; c.font = `bold 64px ${FONT}`; c.fillText('비상대피안내도', W2 / 2, 120); c.font = `30px ${FONT}`; c.fillText('Emergency Evacuation Route', W2 / 2, 162);
      const MX = 70, MY = 200, MW = 400, MH = 560;
      c.fillStyle = '#5c4a43'; c.fillRect(MX, MY, MW, MH);
      c.fillStyle = '#f4f2f0'; c.fillRect(MX + 110, MY + 10, 80, MH - 20); c.fillRect(MX + 110, MY + 10, 220, 50); c.fillRect(MX + 110, MY + MH - 60, 220, 50);
      c.strokeStyle = '#8a7870'; c.lineWidth = 2; c.strokeRect(MX + 10, MY + 10, 95, MH - 20); c.fillStyle = '#e8e2de'; c.font = `bold 24px ${FONT}`; c.fillText('병실', MX + 57, MY + MH / 2);
      c.strokeRect(MX + 335, MY + 70, 55, 200); c.strokeRect(MX + 335, MY + 290, 55, 200);
      c.fillStyle = '#f4f2f0'; c.fillRect(MX + 200, MY + 250, 125, 70); c.fillStyle = '#3a3a3a'; c.fillText('간호사실', MX + 262, MY + 294);
      const stair = (x, y, n) => { c.fillStyle = '#3f9a4e'; c.fillRect(x, y, 125, 80); c.fillStyle = '#fff'; c.font = `bold 22px ${FONT}`; c.fillText('비상계단 ' + n, x + 62, y + 50); };
      stair(MX + 200, MY + 70, 2); stair(MX + 200, MY + MH - 150, 1);
      const arrow = (x1, y1, x2, y2) => { c.strokeStyle = '#d11f2a'; c.fillStyle = '#d11f2a'; c.lineWidth = 6; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); const a = Math.atan2(y2 - y1, x2 - x1); c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 18 * Math.cos(a - 0.45), y2 - 18 * Math.sin(a - 0.45)); c.lineTo(x2 - 18 * Math.cos(a + 0.45), y2 - 18 * Math.sin(a + 0.45)); c.closePath(); c.fill(); };
      arrow(MX + 150, MY + 380, MX + 150, MY + MH - 75); arrow(MX + 150, MY + MH - 35, MX + 250, MY + MH - 35); arrow(MX + 150, MY + 220, MX + 150, MY + 40); arrow(MX + 150, MY + 35, MX + 250, MY + 35);
      const star = (x, y, R, col) => { c.fillStyle = col; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? R * 0.42 : R, a = k * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); };
      star(MX + 150, MY + 440, 26, '#d11f2a');
      const KX = 500, KY = 210; c.strokeStyle = '#7a7a7a'; c.lineWidth = 3; rr(KX, KY, 240, 250, 22); c.stroke();
      c.fillStyle = '#2b2b2b'; c.font = `bold 26px ${FONT}`; c.fillText('key-plan', KX + 120, KY + 40); c.font = `bold 40px ${FONT}`; c.fillText('1인실', KX + 120, KY + 160); c.font = `20px ${FONT}`; c.fillText('화재신고: 방재센터 (내선 119)', KX + 120, KY + 215);
      const LY = 490; c.strokeStyle = '#7a7a7a'; rr(KX, LY, 240, 270, 22); c.stroke(); c.fillStyle = '#2b2b2b'; c.font = `bold 26px ${FONT}`; c.fillText('범 례', KX + 120, LY + 38);
      c.textAlign = 'left'; c.font = `22px ${FONT}`; star(KX + 34, LY + 78, 16, '#d11f2a'); c.fillStyle = '#2b2b2b'; c.fillText('현위치', KX + 58, LY + 86);
      c.fillStyle = '#d11f2a'; c.fillRect(KX + 18, LY + 124, 34, 6); c.fillStyle = '#2b2b2b'; c.fillText('대피방향', KX + 58, LY + 134); c.fillStyle = '#3f9a4e'; c.fillRect(KX + 18, LY + 160, 34, 24); c.fillStyle = '#2b2b2b'; c.fillText('비상계단', KX + 58, LY + 180);
      c.textAlign = 'center'; c.fillStyle = '#c8202b'; c.fillRect(60, 800, W2 - 120, 58); c.fillStyle = '#fff'; c.font = `bold 32px ${FONT}`; c.fillText('비상(화재·재난) 발생 시 행동요령', W2 / 2, 840);
      c.textAlign = 'left'; c.fillStyle = '#222'; c.font = `24px ${FONT}`;
      ['1. 대피경로: 병실 → 복도 → 계단전실 → 비상계단', '2. 대피장소: 1층(피난층)', '3. 거동 가능 환자: 비상계단으로 대피', '4. 거동 불가 환자: 직원의 도움을 받아 대피', '5. 승강기는 사용하지 않음'].forEach((t, k) => c.fillText(t, 70, 900 + k * 40));
    }, 4);
    sg.add(new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35 })));
  }

  // 세면대 거울 + 손위생 안내문 (오른쪽 벽, 세면대 바로 위)
  {
    const MW = 0.36, MH = 0.62;
    const mg = new THREE.Group(); mg.name = 'sinkMirror'; mg.position.set(w / 2 - 0.025 - 0.012, 1.52, 0.35 - 0.45); mg.rotation.y = -Math.PI / 2; g.add(mg);
    mg.add(box(MW + 0.03, MH + 0.03, 0.02, mat(0xb9c0c5, { metalness: 0.4, roughness: 0.4 }), 0, 0, 0));
    const mt = cvTex(256, 440, (c, W2, H2) => {
      const gr = c.createLinearGradient(0, 0, W2, H2); gr.addColorStop(0, '#e2edf1'); gr.addColorStop(0.5, '#c6d6dd'); gr.addColorStop(1, '#d9e5ea'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
      c.fillStyle = 'rgba(255,255,255,0.38)'; c.beginPath(); c.moveTo(W2 * 0.1, 0); c.lineTo(W2 * 0.34, 0); c.lineTo(W2 * 0.04, H2); c.lineTo(-W2 * 0.2, H2); c.fill(); c.beginPath(); c.moveTo(W2 * 0.45, 0); c.lineTo(W2 * 0.53, 0); c.lineTo(W2 * 0.23, H2); c.lineTo(W2 * 0.15, H2); c.fill();
    });
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshStandardMaterial({ map: mt, metalness: 0.5, roughness: 0.12, emissive: 0x8fa5ae, emissiveIntensity: 0.22 })); mir.position.z = 0.0115; mg.add(mir);
    // 거울 하단에 반듯하게 붙인 '올바른 손위생 6단계' 안내문(가로 배치 3×2)
    const PWd = 0.32, PHt = PWd * 744 / 1007;
    const ptex = new THREE.TextureLoader().load(new URL('../assets/handwash6.png', import.meta.url).href); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 8;
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(PWd, PHt), new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.6, metalness: 0 }));
    poster.name = 'handwashPoster'; poster.position.set(0, -MH / 2 + 0.018 + PHt / 2, 0.0125); mg.add(poster);
  }

  // 쓰레기통 3종 (세면대 옆 바닥, 벽에 붙여): 회색 스윙뚜껑 통 2개 + 주황색 의료폐기물 박스(바이오해저드 비닐)
  {
    const tg = new THREE.Group(); tg.name = 'trashCan'; g.add(tg);
    const grey = new THREE.MeshStandardMaterial({ color: 0xa9a699, roughness: 0.7 });
    const greyD = new THREE.MeshStandardMaterial({ color: 0x8d8a7f, roughness: 0.7 });
    const lab = (W3, H3, draw) => { const cv = document.createElement('canvas'); cv.width = W3; cv.height = H3; draw(cv.getContext('2d'), W3, H3); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const swingBin = (kind) => {
      const b = new THREE.Group(); const Hb = 0.5;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.125, Hb, 32), grey); body.scale.z = 0.82; body.position.y = Hb / 2; b.add(body);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.158, 0.035, 32), greyD); lip.scale.z = 0.86; lip.position.y = Hb + 0.005; b.add(lip);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.158, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), grey); dome.scale.set(1, 0.5, 0.86); dome.position.y = Hb + 0.02; b.add(dome);
      const slot = box(0.2, 0.004, 0.06, mat(0x2d2f30), 0, Hb + 0.065, 0.075); slot.rotation.x = -0.35; b.add(slot);   // 앞쪽 스윙 투입구
      // 통 앞면(곡면)에 밀착해 붙이는 큰 라벨: 몸통과 같은 테이퍼·타원 단면의 원통 조각이라 떠 있거나 파묻히지 않는다
      const rAt = (y) => 0.125 + 0.025 * (y / Hb);
      const sticker = (y0, hh, arc, tex) => {
        const geo = new THREE.CylinderGeometry(rAt(y0 + hh / 2) + 0.0025, rAt(y0 - hh / 2) + 0.0025, hh, 32, 1, true, -arc / 2, arc);
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        m.scale.z = 0.82; m.position.y = y0; b.add(m); return m;
      };
      if (kind === 0) { // 일반 쓰레기: 흰 바탕 + 청록 머리띠
        sticker(0.30, 0.17, 1.25, lab(640, 420, (c, W3, H3) => {
          c.fillStyle = '#f6f7f5'; c.fillRect(0, 0, W3, H3); c.fillStyle = '#1f9ea2'; c.fillRect(0, 0, W3, 160);
          c.fillStyle = '#ffffff'; c.font = `bold 96px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('일반 쓰레기', W3 / 2, 84);
          c.fillStyle = '#2c3a3e'; c.font = `bold 50px ${FONT}`; c.fillText('휴지 · 거즈 · 일회용품', W3 / 2, 240);
          c.fillStyle = '#b3261e'; c.font = `bold 44px ${FONT}`; c.fillText('병 · 캔 · 음식물 금지', W3 / 2, 330);
          c.strokeStyle = '#1f9ea2'; c.lineWidth = 10; c.strokeRect(5, 5, W3 - 10, H3 - 10);
        }));
      } else { // 분리수거: 노란 바탕 + 파란 글씨
        sticker(0.30, 0.17, 1.25, lab(640, 420, (c, W3, H3) => {
          c.fillStyle = '#f5d33a'; c.fillRect(0, 0, W3, H3); c.fillStyle = '#1f4f8f'; c.fillRect(0, 0, W3, 160);
          c.fillStyle = '#ffffff'; c.font = `bold 110px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('분리수거', W3 / 2, 84);
          c.fillStyle = '#1b2a44'; c.font = `bold 56px ${FONT}`; c.fillText('플라스틱 · 캔', W3 / 2, 245); c.fillText('종이 · 비닐', W3 / 2, 330);
          c.strokeStyle = '#1f4f8f'; c.lineWidth = 10; c.strokeRect(5, 5, W3 - 10, H3 - 10);
        }));
      }
      return b;
    };
    const A = swingBin(0); A.position.set(-0.93, 0, 0); tg.add(A);
    const B = swingBin(1); B.position.set(-0.6, 0, 0); tg.add(B);
    // 의료폐기물(적출물) 전용 용기 — A 병실과 같은 모양: 흰 골판지 상자(앞·뒤면에 노란 바이오해저드 + 표) + 밖으로 접힌 주황 비닐 + 투명 아크릴 뚜껑 + 손잡이
    {
      const mw = new THREE.Group(); mw.name = 'medicalWasteBin'; mw.scale.setScalar(0.55); mw.position.set(-1.22, 0, 0); tg.add(mw);
      const side = cvTex(256, 320, (c, W3, H3) => {
        c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, W3, H3);
        c.save(); c.translate(W3 / 2, 120); c.strokeStyle = '#f2c200'; c.fillStyle = '#f2c200'; c.lineWidth = 9;
        for (let i2 = 0; i2 < 3; i2++) { c.save(); c.rotate(i2 * 2 * Math.PI / 3); c.beginPath(); c.arc(0, -26, 26, 0, Math.PI * 2); c.stroke(); c.restore(); }
        c.beginPath(); c.arc(0, 0, 34, 0, Math.PI * 2); c.lineWidth = 6; c.stroke();
        c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fillStyle = '#f7f7f4'; c.fill(); c.restore();
        c.strokeStyle = '#333'; c.lineWidth = 2; c.strokeRect(22, 200, W3 - 44, 104);
        c.fillStyle = '#222'; c.font = `bold 24px ${FONT}`; c.textAlign = 'center'; c.fillText('의료 폐기물 전용 용기', W3 / 2, 230);
        c.font = `15px ${FONT}`;
        c.beginPath(); c.moveTo(22, 242); c.lineTo(W3 - 22, 242); c.moveTo(22, 272); c.lineTo(W3 - 22, 272); c.moveTo(W3 / 2, 242); c.lineTo(W3 / 2, 304); c.stroke();
        c.fillText('용기 용량 4 L', W3 / 4 + 11, 262); c.fillText('봉투: 의료폐기물', W3 * 3 / 4 - 11, 262);
        c.fillText('사용 개시일', W3 / 4 + 11, 293); c.fillText('2026. 10. 31.', W3 * 3 / 4 - 11, 293);
      });
      const boxMat = new THREE.MeshStandardMaterial({ map: side, roughness: 0.9 });
      const plain = mat(0xf2f1ec, { roughness: 0.9 });
      const mbox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.36), [plain, plain, plain, plain, boxMat, boxMat]); mbox.position.y = 0.23; mw.add(mbox);
      mw.add(box(0.38, 0.1, 0.38, new THREE.MeshStandardMaterial({ color: 0xf08a3c, roughness: 0.6, transparent: true, opacity: 0.85 }), 0, 0.43, 0));      // 상자 밖으로 접힌 주황 비닐
      mw.add(box(0.44, 0.012, 0.44, new THREE.MeshStandardMaterial({ color: 0xdfeaf0, roughness: 0.1, transparent: true, opacity: 0.45 }), 0, 0.49, 0));       // 투명 아크릴 뚜껑
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.03, 20), mat(0xbfc7cc, { metalness: 0.5 })); knob.position.set(0, 0.51, 0); mw.add(knob);   // 뚜껑 손잡이
    }
    tg.rotation.y = -Math.PI / 2; tg.position.set(w / 2 - 0.2, 0, 0); // 앞면이 병실 안쪽(-x)을 향하도록, 벽에 바짝
  }

  // 환자 슬리퍼 (침대 환자 왼쪽 바닥 = 난간이 내려가 있는 쪽): 검은 슬라이드형, 난간을 올리지 않고 움직인 흔적처럼 한 짝씩 흩어 둠
  {
    const L2 = 0.27, W2 = 0.1; const blk = mat(0x1d1f22, { roughness: 0.85 });
    const sh = new THREE.Shape();
    sh.moveTo(-L2 / 2, 0); sh.bezierCurveTo(-L2 / 2, W2 * 0.42, -L2 * 0.2, W2 * 0.42, 0, W2 * 0.47); sh.bezierCurveTo(L2 * 0.3, W2 * 0.52, L2 / 2, W2 * 0.4, L2 / 2, 0);
    sh.bezierCurveTo(L2 / 2, -W2 * 0.42, L2 * 0.3, -W2 * 0.5, 0, -W2 * 0.46); sh.bezierCurveTo(-L2 * 0.2, -W2 * 0.42, -L2 / 2, -W2 * 0.42, -L2 / 2, 0);
    const soleGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 20 }); soleGeo.rotateX(-Math.PI / 2);
    const bandGeo = new THREE.CylinderGeometry(1, 1, 0.075, 24, 1, true, 0, Math.PI);
    const sg = new THREE.Group(); sg.name = 'slippers'; g.add(sg);
    [[0.69, -0.27, -1.15], [0.97, -0.63, Math.PI - 0.55]].forEach(([x, z, ry]) => {   // 방금 벗어 둔 것처럼 한 짝씩 제멋대로 흩어 놓는다
      const s1 = new THREE.Group(); s1.position.set(x, 0.002, z); s1.rotation.y = ry; sg.add(s1);
      s1.add(new THREE.Mesh(soleGeo, blk));
      const band = new THREE.Mesh(bandGeo, new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.8, side: THREE.DoubleSide })); band.rotation.z = Math.PI / 2; band.scale.set(0.035, 1, W2 * 0.5); band.position.set(L2 * 0.12, 0.026, 0); s1.add(band);
    });
  }

  // 조명: 야간 상태 ↔ 점등 상태
  const hemi = new THREE.HemisphereLight(0x8aa0c8, 0x202030, 0.35);
  g.add(hemi);
  const night = new THREE.PointLight(0x7f9bff, 0.6, 5);
  night.position.set(-1.5, 1.2, -2.0); // 야간등
  g.add(night);
  const ceiling = new THREE.PointLight(0xffffff, 0, 9, 1.2);
  ceiling.position.set(0, 2.5, -0.8);
  g.add(ceiling);
  const lampMesh = box(0.6, 0.04, 0.3, mat(0xffffff, { emissive: 0x222222 }), 0, 2.68, -0.8);
  g.add(lampMesh);

  let lit = false;
  function setLight(on) {
    lit = on;
  }
  function update(dt, camPos) {
    // 자동문: 사람이 문 앞 1.3 m 안으로 들어오면 열리고, 떠나면 닫힌다
    if (camPos) doorSlide.want = Math.hypot(camPos.x - (w / 2 - 0.9), camPos.z - DC) < 1.35 ? 1 : 0;
    doorSlide.open += (doorSlide.want - doorSlide.open) * Math.min(1, dt * 2.2);
    doorLeaf.position.z = DC - doorSlide.open * doorSlide.openDist;
    if (monMeasured) { monPhase += dt; if (((monPhase * 10) | 0) !== (((monPhase - dt) * 10) | 0)) drawMonitor(true, monPhase); }
    const k = Math.min(1, dt * 3);
    ceiling.intensity += ((lit ? 2.6 : 0) - ceiling.intensity) * k;
    hemi.intensity += ((lit ? 1.0 : 0.35) - hemi.intensity) * k;
    night.intensity += ((lit ? 0.2 : 0.6) - night.intensity) * k;
    lampMesh.material.emissive.setScalar(lit ? 0.9 : 0.1);
  }

  return { group: g, setLight, setClock, setMonitor, update, setDoor: (o) => { doorSlide.want = o ? 1 : 0; }, bounds: ROOM, ready: fixturesReady };
}
