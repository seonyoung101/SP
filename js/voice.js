// 대사 음성 파일 재생(assets/voice). 파일이 없는 대사나 재생이 막힌 환경에서는 호출 쪽이 브라우저 TTS로 대체한다.
// 주소에 ?tts=1 을 붙이면 항상 브라우저 TTS를 쓴다. 자동 녹화(webdriver)에서도 TTS 경로를 유지한다.
const useFiles = new URLSearchParams(location.search).get('tts') !== '1' && !navigator.webdriver;
let manifest = null;
if (useFiles) {
  fetch('assets/voice/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => { manifest = m; }).catch(() => {});
}
let current = null;
let blocked = false; // 브라우저가 자동 재생을 막으면 이후엔 TTS로 대체

export function voiceCancel() {
  if (current) { try { current.pause(); } catch (e) { /* ignore */ } const c = current; current = null; if (c._fin) c._fin(); }
}
export function voicePause() { if (current) { try { current.pause(); } catch (e) { /* ignore */ } } }
export function voiceResume() { if (current) { current.play().catch(() => {}); } }

// 재생을 시작하면 끝날 때 풀리는 Promise를, 시작하지 못하면 null을 돌려준다.
export function playVoice(text, rate = 1) {
  const m = !blocked && manifest && manifest[text];
  if (!m) return null;
  voiceCancel();
  const a = new Audio('assets/voice/' + m.f);
  a.playbackRate = Math.min(2, Math.max(0.5, rate));
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; if (current === a) current = null; resolve(true); } };
    a._fin = fin; a.onended = fin; a.onerror = fin;
    current = a;
    a.play().catch(() => { blocked = true; current = null; done = true; resolve(false); });
  });
}
