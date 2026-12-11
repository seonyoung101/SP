// 시연 영상 모드 — 메뉴 없이 시나리오를 자동 재생하고, SP의 촉진 cue·정서 강도 조절을 자막으로 설명한다.
// 발표(시뮬레이션 운영)에서 화면을 녹화해 보여 주는 용도. 간호 수행은 "학습자"가 하는 것으로 보여 주고,
// 환자(김두두) 역할은 SP가 수행하는 상호작용이라는 점을 강조한다.
import { voicePause, voiceResume } from './voice.js';
import { META } from './scenario-data.js';

const NUDESC = { orientation: 1, behavior: 1, communication: 1, hallucination: 1, psychomotor: 0 };
const SBAR_OK = ['s1', 's2', 'b1', 'b2', 'a1', 'a2', 'a3', 'r1', 'r2'];

// 카메라 위치(눈높이 기준 world 좌표). 침대는 (0, 0, -1.3), 머리 쪽이 -z.
const SHOTS = {
  wide: { eye: [0.0, 1.62, 0.95], at: [0, 0.95, -1.7] },
  foot: { eye: [0.0, 1.55, 0.15], at: [0, 0.95, -1.7] },
  right: { eye: [-0.62, 1.45, -0.55], at: [-0.15, 1.1, -1.55] }, // 환자 오른팔(정맥주사 쪽)
  face: { eye: [0.55, 1.45, -1.0], at: [0, 1.25, -1.9] },
  pump: { eye: [-0.15, 1.35, -0.45], at: [-0.72, 1.12, -1.2] },
  foley: { eye: [1.1, 1.15, -0.1], at: [0.5, 0.75, -0.85] },
  bugs: { eye: [-1.1, 1.75, 0.9], at: [1.0, 1.6, -1.7] },
  side: { eye: [1.3, 1.5, -0.7], at: [0, 1.0, -1.5] },
  wall: { eye: [0.0, 1.55, -0.55], at: [0, 1.5, -2.5] }, // 침상 머리 벽 패널
  rail: { eye: [1.75, 1.35, 0.25], at: [0.55, 0.3, -0.8] }, // 내려간 왼쪽 난간(환자 왼쪽) + 그쪽 바닥의 슬리퍼
  cuff: { eye: [1.05, 1.15, -1.65], at: [0.3, 0.75, -1.8] }, // 왼쪽 위팔에 감긴 혈압 커프·손가락 SpO₂ 센서
  monitor: { eye: [0.5, 1.45, 0.3], at: [1.4, 1.25, -1.45] }, // 활력징후 모니터(환자 왼쪽)
  tv: { eye: [0.0, 1.5, -0.7], at: [0, 1.95, 2.05] }, // 천장 TV (환자 정면)
  sofa: { eye: [0.2, 1.5, 0.9], at: [-2.2, 1.1, -0.2] }, // 큰 창·보호자 소파·수납장
  sink: { eye: [0.5, 1.5, 0.55], at: [2.3, 1.15, -0.15] }, // 손 위생 코너
};

const CUE = {
  env: '환경·장비',
  say: 'SP 촉진 cue',
  obs: 'Nu-DESC 관찰 단서',
  emo: 'SP 정서 강도 조절',
  call: '전화 cue (당직의)',
  time: '시간 관리 cue',
  safe: '개입 기준',
  end: '종료 cue',
};

// 시연 대본. t = 시나리오 경과 초(앞으로 빨리 감기), act = 학습자 수행, cam = 카메라, cue = 설명 카드
const SCRIPT = [
  // ---- 환경·장비 안내 (시연 시작 전) ----
  { env: true, short: true, cam: 'wide', camDur: 0, hold: 2.5, cue: { kind: CUE.env, title: '시연 환경', text: '야간(02:00) 병실 · 감염내과 입원 첫날 · 보호자 귀가 · 간호사 단독 근무', secs: 5 } },
  { env: true, short: true, cam: 'pump', hold: 3.5, cue: { kind: CUE.env, title: '수액 펌프·폴대', text: 'NS 40 mL/hr + ceftriaxone 2 g. 우측 손등·전완 말초정맥 — 환자가 스스로 제거해 출혈 중', secs: 6 } },
  { env: true, short: true, cam: 'foley', hold: 3.5, cue: { kind: CUE.env, title: 'Foley 카테터·소변주머니', text: '바지 허리에서 나온 소변줄이 꺾여 소변이 나오지 않는 상태 (요폐 → 통증·불안의 원인)', secs: 6 } },
  { env: true, cam: 'rail', hold: 3, cue: { kind: CUE.env, title: '침대 난간', text: '침대는 가장 낮게 두고, 난간은 환자 오른쪽만 올린 상태 — 환자 왼쪽 난간은 내려가 있다', secs: 6 } },
  { env: true, short: true, cam: 'monitor', hold: 3, cue: { kind: CUE.env, title: '활력징후 모니터', text: '환자 왼쪽 머리 쪽, 혈압 커프는 왼쪽 위팔에, SpO₂ 센서는 왼쪽 손가락에 연결되어 있다(오른팔은 정맥주사 부위). 측정 전에는 수치가 비어 있고, 학습자가 활력징후를 측정하면 값이 표시된다', secs: 6 } },
  { env: true, cam: 'cuff', hold: 3, cue: { kind: CUE.env, title: '혈압 커프·SpO₂ 센서', text: '혈압 커프는 환자 왼쪽 위팔을 완전히 감고 있고, SpO₂ 센서는 왼쪽 손가락에 물려 있다', secs: 6 } },
  { env: true, cam: 'sink', hold: 3, cue: { kind: CUE.env, title: '손 위생 코너', text: '문 오른쪽의 세면대·손소독제·페이퍼타월. 시연 첫 행동(손 위생)이 여기서 이루어진다', secs: 6 } },
  { env: true, cam: 'tv', camDur: 2, hold: 1.5 },
  { env: true, cam: 'sofa', hold: 3.5, cue: { kind: CUE.env, title: '보호자 소파', text: '보호자는 귀가한 상태', secs: 4 } },
  { env: true, short: true, cam: 'face', hold: 3, cue: { kind: CUE.env, title: '환자 — 김두두 (80세 남, SP)', text: '입원 시 지남력 정상 → 급성 변화. 좌측 경도 편마비(10년 전 뇌경색), 고혈압', secs: 6 } },

  // ---- 0~3분: 발견·안전 확보 ----
  { t: 0, start: true, cam: 'wide', camDur: 0.1, hold: 1, cue: { kind: CUE.say, title: '① 최초 단서', text: 'SP가 소리를 지르며 학습자를 호출 — 학습자가 병실로 가서 안전부터 확보하는지 관찰', secs: 7 } },
  { t: 12, act: 'handwash', cam: 'foot', camDur: 4, hold: 0.8 },
  { t: 24, act: 'identify', hold: 1, cue: { kind: CUE.emo, title: '정서 강도 7 / 10', text: '시작 강도 7. 학습자의 말과 행동에 따라 SP가 강도를 조절한다 (바람직한 중재 1회에 1단계 하강, 하한 3)', secs: 7 } },
  { t: 40, act: 'intro', hold: 1, cue: { kind: CUE.say, title: '비언어 반응', text: '불이 켜지고 눈높이를 맞춘 소개 → SP는 말 없이 쳐다보기만 한다 (학습자의 태도를 본다)', secs: 6 } },
  { t: 62, act: 'stopIV', cam: 'right', camDur: 3, hold: 1.5, cue: { kind: CUE.say, title: '출혈 호소 · 정서 강도 7 → 6', text: '흥분한 어조로 “피 난다니까!” — 차분히 설명하며 지혈하면 팔을 내맡기고 고함이 잦아든다', secs: 8 } },
  { t: 110, act: 'organizeFoley', cam: 'foley', camDur: 3, hold: 1.2, cue: { kind: CUE.obs, title: '부적절한 행동', text: '소변줄을 만지작거리며 불편 호소 — Nu-DESC 항목 2 관찰 단서', secs: 6 } },
  { t: 150, act: 'bedLow', cam: 'side', camDur: 3, hold: 1.2 },

  // ---- 3~7분: 사정·섬망 선별 ----
  { t: 195, act: 'orientation', cam: 'bugs', camDur: 3, hold: 0.6, cue: { kind: CUE.obs, title: '착각·환각 / 지남력 장애', text: '천장 구석의 벌레를 쫓는 연기 + 장소·시간·사람을 혼동 — 항목 1·4 단서를 한꺼번에 노출', secs: 9 } },
  { t: 205, cam: 'face', camDur: 3, hold: 0.5 },
  { t: 225, act: 'compareRecord', hold: 0.8 },
  { t: 250, act: 'vitals', cam: 'right', camDur: 3, hold: 1, cue: { kind: CUE.obs, title: '부적절한 의사소통', text: '맥락에 맞지 않는 횡설수설 — 항목 3 관찰 단서', secs: 6 } },
  { t: 290, act: 'assessBladder', cam: 'foley', camDur: 3, hold: 1 },
  { t: 330, act: 'fixKink', hold: 2, cue: { kind: CUE.emo, title: '정서 강도 6 → 5', text: '원인(요폐)을 해결하자 SP가 고함을 멈추고 난간을 놓는다 — 학습자 행동에 대한 즉각적 반응', secs: 8 } },
  { t: 365, act: 'neuro', cam: 'face', camDur: 3, hold: 0.8 },
  { t: 400, fn: 'nudesc', cam: 'foot', camDur: 3, hold: 1.5, cue: { kind: CUE.obs, title: '관찰자 체크리스트', text: 'Nu-DESC 5항목 채점 — 총점 2점 이상이면 섬망 선별 양성', secs: 7 } },

  // ---- 7~9분: 비약물적 중재 ----
  { t: 424, wait: true, hold: 0.5, cue: { kind: CUE.time, title: '종료 3분 전 알림', text: '시간 관리 cue — 진행자가 남은 시간을 알린다', secs: 5 } },
  { t: 440, act: 'reorient', cam: 'face', camDur: 3, hold: 1 },
  { t: 470, act: 'validate', hold: 1.5, cue: { kind: CUE.emo, title: '감정 인정 → 반응 완화', text: '환시를 반박하지 않고 감정을 인정하면 SP가 누그러진다 (반박하면 오히려 격해지는 분기)', secs: 8 } },
  { t: 495, act: 'explainUrine', cam: 'foley', camDur: 3, hold: 1 },
  { t: 510, act: 'callWife', cam: 'face', camDur: 3, hold: 1 },
  { t: 525, act: 'explainMed', hold: 1 },
  { t: 543, wait: true, hold: 0.6, cue: { kind: CUE.say, title: '지남력 재확인 cue', text: '9분 시점에 SP가 “여기가 어디라고 했지?” — 학습자가 재안내를 반복하는지 확인', secs: 7 } },

  // ---- 9~10분: 보고·재평가·기록 ----
  { t: 550, fn: 'sbar', cam: 'foot', camDur: 3, hold: 1.2, cue: { kind: CUE.call, title: 'SBAR 전화 보고', text: '운영 보조 1이 당직의 역할 — 학습자는 Nu-DESC 결과·발열·활력징후·소변량을 포함해 보고하고, 당직의가 구두 처방을 준다', secs: 8 } },
  { t: 572, fn: 'readback', hold: 1, cue: { kind: CUE.obs, title: '구두 처방 read-back', text: '약명·용량·경로·시점을 되읽고 처방자 확인을 받는지 관찰', secs: 7 } },
  { t: 596, act: 'reassess', cam: 'side', camDur: 3, hold: 2.5, cue: { kind: CUE.end, title: '종료 신호', text: '중재가 충분하면 SP가 “그래.. 좀 누워있을 게.” (정서 강도 3) — 미흡하면 일어나 집에 가려는 반응으로 마무리', secs: 9 } },
];

// 발표용 챕터(시나리오 경과 초 기준) — 하단 진행 막대와 챕터 전환 자막에 쓴다
const CHAPTERS = [
  { from: 0, to: 180, name: '① 발견·안전 확보', range: '0~3분' },
  { from: 180, to: 420, name: '② 사정·섬망 선별', range: '3~7분' },
  { from: 420, to: 540, name: '③ 비약물적 중재', range: '7~9분' },
  { from: 540, to: 600, name: '④ 보고·재평가', range: '9~10분' },
];
// 보고서 'cue 표'의 가장 이른 제공 시점(초) — 진행 막대에 점으로 표시
const CUE_MARKS = [[120, '지혈'], [180, '환시'], [300, 'Foley'], [360, '지남력'], [420, '3분 알림'], [480, '당직의 전화']];

const WHY_SP = [
  ['의사소통·정서가 핵심', '섬망 환자에게는 어조·눈높이·감정 인정 같은 관계 기술이 학습목표입니다. 이는 스크립트가 아니라 사람의 반응으로만 학습됩니다.'],
  ['학습자 말에 실시간 반응', '같은 수행도 말투에 따라 반응이 달라집니다. SP는 학습자의 즉흥 발화에 맞춰 정서 강도를 7 → 3으로 조절합니다 (버튼을 고르는 시뮬레이션은 불가).'],
  ['관찰이 곧 평가 대상', 'Nu-DESC는 지남력·행동·의사소통·환각을 눈과 귀로 알아채야 하는 선별 도구입니다. SP의 표정·목소리·행동이 곧 단서입니다.'],
  ['환자 관점 피드백', '디브리핑에서 SP가 “어떤 말에 안정이 됐는지”를 환자 입장에서 직접 전달합니다.'],
  ['표준화와 안전', '훈련된 SP는 모든 학습자에게 같은 cue와 정서 강도를 제공해 공정하게 평가하며, 실제 환자에게 위험 없이 반복 연습할 수 있습니다.'],
];

export function createDemo(ctx) {
  const { sc, app, patient, speakAsync, beep, setView, rig, camera } = ctx;
  const qs = new URLSearchParams(location.search);
  const baseSpeed = Math.max(0.2, parseFloat(qs.get('speed') || '1'));
  let speedMul = baseSpeed;
  // cut=short(기본): 발표용 압축본 — 환경 안내 5곳만, 시연 본편은 1.35배속. cut=full: 전체본(환경 9곳, 1배속)
  const cutQ = qs.get('cut');
  const cut = cutQ === 'full' ? 'full' : (cutQ === '3' || cutQ === '3min') ? 'min3' : 'short';
  // cut=3: 발표용 3분 컷 — 핵심 장면(안전 확보·환시·원인 해결·Nu-DESC·감정 인정·SBAR/read-back·종료)만 남긴다
  const KEEP3 = new Set(['stopIV', 'bedLow', 'orientation', 'vitals', 'fixKink', 'nudesc', 'reorient', 'validate', 'explainUrine', 'callWife', 'sbar', 'readback', 'reassess']);
  const SHORT_FACTOR = 1.5;
  const showClock = qs.get('clock') === '1';
  let vt = 0; let vtRun = false; let lastChap = -1; let lastNowMs = performance.now();
  const showEnv = qs.get('env') !== '0';

  // ---------------- DOM ----------------
  const root = document.createElement('div'); root.id = 'demo';
  root.innerHTML = `
    <div id="d-title"><b>섬망 SP 시뮬레이션 · 시연 영상</b><span id="d-phase"></span></div>
    <div id="d-emo" hidden><span>SP 정서 강도</span><div class="bar"><i></i></div><b id="d-emo-n">7</b></div>
    <div id="d-cue" hidden><small id="d-cue-kind"></small><b id="d-cue-title"></b><span id="d-cue-text"></span></div>
    <div id="d-chap" hidden>${CHAPTERS.map((c) => `<div class="seg" style="flex:${c.to - c.from}"><i></i><span>${c.name} <small>${c.range}</small></span></div>`).join('')}${CUE_MARKS.map(([t, n]) => `<em class="mark" data-t="${t}" style="left:${(t / 600) * 100}%" title="${n}"></em>`).join('')}</div>
    <div id="d-clock" hidden></div>
    <div id="d-chtoast" hidden><small></small><b></b></div>
    <div id="d-sub" hidden><span id="d-who"></span><span id="d-tag" hidden></span><p id="d-text"></p></div>
    <div id="d-start">
      <div class="card">
        <small>시뮬레이션 운영 · 시연 영상</small>
        <h1>${META.title}</h1>
        <p>학습자: 입사 1년 이내 신규간호사 &nbsp;·&nbsp; 환자: 김두두(80세 남, <b>SP</b>)</p>
        <p class="dim">이 영상은 환경·장비 안내와 운영 설명용입니다. 실제 시연에서 환자 역할(대사·표정·정서)은 SP가 정해진 대본과 정서 강도표에 따라 표준화된 방식으로 수행합니다.</p>
        <button id="d-go" disabled>모델 불러오는 중…</button>
        <p class="dim keys">Space 일시정지 · R 처음부터 · 음성이 필요 없으면 주소 뒤에 ?voice=0</p>
      </div>
    </div>
    <div id="d-end" hidden>
      <div class="card wide">
        <small>정리</small>
        <h1>왜 이 시나리오에는 SP가 필요한가</h1>
        <ol>${WHY_SP.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join('')}</ol>
        <p class="dim">영상(가상 환경)은 시연 환경을 보여 주는 보조 자료이며, 학습자와 상호작용하며 반응을 만들어 내는 역할은 SP가 합니다.</p>
      </div>
    </div>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id);
  const el = { phase: $('d-phase'), emo: $('d-emo'), emoBar: $('d-emo').querySelector('i'), emoN: $('d-emo-n'), cue: $('d-cue'), cueKind: $('d-cue-kind'), cueTitle: $('d-cue-title'), cueText: $('d-cue-text'), sub: $('d-sub'), who: $('d-who'), tag: $('d-tag'), text: $('d-text'), chap: $('d-chap'), clock: $('d-clock'), chToast: $('d-chtoast'), start: $('d-start'), go: $('d-go'), end: $('d-end') };

  // ---------------- 재생 제어 ----------------
  let paused = false; let aborted = false;
  const sleep = (sec) => new Promise((res) => {
    let left = (sec * 1000) / speedMul; let last = performance.now();
    const tick = () => {
      const n = performance.now(); if (!paused) left -= n - last; last = n;
      if (aborted || left <= 0) res(); else setTimeout(tick, 40);
    };
    tick();
  });

  // ---------------- 자막 큐 ----------------
  const queue = []; let showing = false; let cueTimer = 0; let chTimer = 0;
  function enqueue(entry) { queue.push(entry); if (!showing) drain(); }
  async function drain() {
    showing = true;
    while (queue.length) {
      const e = queue.shift();
      const who = e.who === 'nurse' ? ['학습자 · 간호사', 'nurse'] : e.who === 'patient' ? ['SP · 김두두', 'patient'] : e.who === 'doctor' ? ['당직의 (전화)', 'doctor'] : ['', 'sys'];
      el.who.textContent = who[0]; el.sub.dataset.k = who[1];
      el.text.textContent = e.who === 'system' ? `※ ${e.text}` : e.text;
      el.tag.hidden = !e.tag; if (e.tag) el.tag.textContent = `Nu-DESC 단서 · ${e.tag}`;
      el.sub.hidden = false;
      if (e.who === 'patient') patient.speak(e.text);
      const minSec = Math.max(2.4, e.text.length * 0.07 + 1.2);
      await Promise.all([sleep(minSec), e.who === 'nurse' || e.who === 'system' ? Promise.resolve() : speakAsync(e.text, e.who, speedMul)]);
      if (e.who === 'nurse') await sleep(0.2);
    }
    showing = false;
    setTimeout(() => { if (!showing) el.sub.hidden = true; }, 600 / speedMul);
  }
  async function drained() { while (showing || queue.length) await sleep(0.2); }

  function showCue(c) {
    if (!c) return;
    el.cueKind.textContent = c.kind; el.cueTitle.textContent = c.title; el.cueText.textContent = c.text;
    el.cue.hidden = false; el.cue.classList.remove('in'); void el.cue.offsetWidth; el.cue.classList.add('in');
    clearTimeout(cueTimer);
    cueTimer = setTimeout(() => { el.cue.hidden = true; }, ((c.secs || 6) * 1000) / speedMul);
  }

  // ---------------- 카메라 ----------------
  const eyeNow = { x: 0, y: 1.62, z: 0.9 }; let yawNow = 0; let pitchNow = 0;
  // 카메라: 고정 시간 이동(정지→가속→정지) 대신 '속도를 이어받는' 임계감쇠(SmoothDamp)로 따라간다 → 이동 도중 다음 장면이 와도 뚝 끊기지 않는다
  let camTarget = null, camSmooth = 1;
  const camVel = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function damp(cur, tgt, key, smoothTime, dt) {
    const w = 2 / smoothTime, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = cur - tgt, temp = (camVel[key] + w * change) * dt;
    camVel[key] = (camVel[key] - w * temp) * e;
    return tgt + (change + temp) * e;
  }
  function aim(shot) {
    const [ex, ey, ez] = shot.eye; const [ax, ay, az] = shot.at;
    const dx = ax - ex; const dz = az - ez;
    return { x: ex, y: ey, z: ez, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ay - ey, Math.hypot(dx, dz)) };
  }
  function go(name, dur = 3) {
    const to = aim(SHOTS[name]);
    if (!dur) { Object.assign(eyeNow, { x: to.x, y: to.y, z: to.z }); yawNow = to.yaw; pitchNow = to.pitch; camTarget = null; Object.keys(camVel).forEach((k) => { camVel[k] = 0; }); apply(); return; }
    camTarget = to; camSmooth = Math.max(0.3, dur / speedMul / 2.8);   // 2.8 ≈ 지정 시간 안에 95% 도달
  }
  function apply() {
    if (camera.parent === rig) rig.position.set(eyeNow.x, eyeNow.y - 1.6, eyeNow.z);
    setView(yawNow, pitchNow);
  }
  const ease = (x) => x * x * (3 - 2 * x);
  function update(dt) {
    if (camTarget && !paused) {
      const d = Math.min(dt, 0.066);   // 프레임이 튀어도 카메라가 한 번에 건너뛰지 않게
      eyeNow.x = damp(eyeNow.x, camTarget.x, 'x', camSmooth, d); eyeNow.y = damp(eyeNow.y, camTarget.y, 'y', camSmooth, d); eyeNow.z = damp(eyeNow.z, camTarget.z, 'z', camSmooth, d);
      yawNow = damp(yawNow, yawNow + wrapPi(camTarget.yaw - yawNow), 'yaw', camSmooth, d);   // 가장 가까운 방향으로 회전(±π 경계에서 거꾸로 돌지 않음)
      pitchNow = damp(pitchNow, camTarget.pitch, 'pitch', camSmooth, d);
    }
    // 아주 작은 흔들림 (핸드헬드 느낌 없이 정지 화면이 죽어 보이지 않게)
    apply();
    const nowMs = performance.now(); if (vtRun && !paused) vt += (nowMs - lastNowMs) / 1000; lastNowMs = nowMs;   // 프레임이 느려도 실제 시간으로 센다
    if (showClock) { el.clock.hidden = !vtRun; el.clock.textContent = `영상 ${Math.floor(vt / 60)}:${String(Math.floor(vt % 60)).padStart(2, '0')}`; }
    if (sc.started) {
      el.chap.hidden = false;
      const segs = el.chap.querySelectorAll('.seg');
      CHAPTERS.forEach((c, i) => { segs[i].firstElementChild.style.width = `${Math.max(0, Math.min(1, (sc.t - c.from) / (c.to - c.from))) * 100}%`; });
      el.chap.querySelectorAll('.mark').forEach((m) => m.classList.toggle('on', sc.t >= +m.dataset.t));
      const ci = CHAPTERS.findIndex((c) => sc.t >= c.from && sc.t < c.to);
      if (ci >= 0 && ci !== lastChap) {
        lastChap = ci; const c = CHAPTERS[ci];
        el.chToast.firstElementChild.textContent = c.range; el.chToast.lastElementChild.textContent = c.name;
        el.chToast.hidden = false; el.chToast.classList.remove('in'); void el.chToast.offsetWidth; el.chToast.classList.add('in');
        clearTimeout(chTimer); chTimer = setTimeout(() => { el.chToast.hidden = true; }, 2600 / speedMul);
        console.info(`[chapter] ${c.name} · 영상 ${Math.floor(vt / 60)}:${String(Math.floor(vt % 60)).padStart(2, '0')}`);
      }
    }
    // 상단 표시
    if (sc.started) {
      el.phase.textContent = `${Math.floor(sc.t / 60)}분 경과 · ${sc.phase.label}`;
      el.emo.hidden = false;
      el.emoBar.style.width = `${(sc.emotion / 10) * 100}%`;
      el.emoN.textContent = (Math.round(sc.emotion * 10) / 10).toString();
    }
  }

  // ---------------- 시나리오 진행 ----------------
  function fastForward(target) {
    while (sc.t < target) {
      const evs = sc.tick(Math.min(1, target - sc.t));
      for (const ev of evs) {
        if (ev.type === 'alert') { app.say({ who: 'system', text: ev.text }); beep(); }
        if (ev.type === 'line') app.say(ev.line);
      }
    }
  }
  const FN = {
    nudesc: () => app.submitNuDesc(NUDESC),
    sbar: () => app.submitSBAR(new Set(SBAR_OK)),
    readback: () => app.submitReadback('rb1'),
  };

  async function run() {
    aborted = false;
    for (const st of SCRIPT) {
      if (aborted) return;
      if (st.env && (!showEnv || (cut !== 'full' && !st.short) || (cut === 'min3' && st.cam !== 'wide'))) continue;
      if (cut === 'min3' && !st.env && !st.start && !st.wait && !KEEP3.has(st.act || st.fn)) continue;
      if (!st.env && cut !== 'full') speedMul = baseSpeed * SHORT_FACTOR;
      if (st.t != null && sc.started) fastForward(st.t);
      const slow = st.env ? 2 : 1; // 처음 환경·장비 설명 구간은 0.5배속(체류·카메라 이동·카드 표시 시간을 2배로)
      if (st.cam) go(st.cam, (st.camDur ?? 3) * slow);
      if (st.cue) showCue(slow === 1 ? st.cue : { ...st.cue, secs: (st.cue.secs || 6) * slow });
      if (st.start) { app.startSim(); }
      if (st.act) app.act(st.act);
      if (st.fn) FN[st.fn]();
      await drained();
      await sleep((st.hold ?? 1) * slow);
    }
    // 마무리: 정리 카드
    el.cue.hidden = true; el.sub.hidden = true;
    await sleep(1.5);
    el.end.hidden = false; vtRun = false;
    console.info(`[end] 영상 길이 ${Math.floor(vt / 60)}:${String(Math.floor(vt % 60)).padStart(2, '0')} (cut=${cut})`);
  }

  function begin() {
    el.start.hidden = true; el.end.hidden = true;
    queue.length = 0; showing = false; vt = 0; vtRun = true; lastChap = -1;
    go('wide', 0);
    run();
  }
  el.go.addEventListener('click', begin);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); paused = !paused; paused ? voicePause() : voiceResume(); if ('speechSynthesis' in window) { paused ? speechSynthesis.pause() : speechSynthesis.resume(); } }
    if (e.key === 'r' || e.key === 'R') { aborted = true; location.reload(); }
  });

  go('wide', 0);
  return {
    update, enqueue,
    ready() { el.go.disabled = false; el.go.textContent = '▶ 시연 시작'; if (qs.get('autostart') === '1') begin(); },
  };
}
