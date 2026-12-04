const soundKey = 'nursync-sounds';
let audioContext;

export function soundEnabled() {
  try { return localStorage.getItem(soundKey) === 'on'; } catch { return false; }
}

export function setSound(enabled) {
  try { localStorage.setItem(soundKey, enabled ? 'on' : 'off'); } catch { return; }
  if (enabled) {
    unlockSound();
    playSound();
  }
}

export function unlockSound() {
  if (!soundEnabled() || !window.AudioContext) return;
  audioContext ??= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume().catch(() => {});
}

export function playSound(success = false) {
  if (!soundEnabled() || audioContext?.state !== 'running') return;
  const now = audioContext.currentTime;
  for (const [index, frequency] of (success ? [523,659,784] : [659,880]).entries()) {
    const start = now + index * .075;
    const note = audioContext.createOscillator();
    const volume = audioContext.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(.0001,start);
    volume.gain.exponentialRampToValueAtTime(.045,start + .02);
    volume.gain.exponentialRampToValueAtTime(.0001,start + .14);
    note.connect(volume).connect(audioContext.destination);
    note.start(start);
    note.stop(start + .15);
  }
}

export function alertKind(entry) {
  if (entry.category === 'calendar') return 'calendar';
  if (entry.message.startsWith('Interview invitation')) return 'interview';
  return entry.message.match(/ is now (hired|declined)$/i)?.[1]?.toLowerCase() ?? 'application';
}

export function alertTitle(entry) {
  return {calendar:'Calendar reminder',interview:'Interview invitation',hired:'You were hired!',declined:'Application declined',
    application:'Application update'}[alertKind(entry)];
}

export function celebrateHire() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('.hire-confetti')) return;
  const overlay = document.createElement('div');
  overlay.className = 'hire-confetti';
  overlay.setAttribute('aria-hidden','true');
  for (let index = 0; index < 32; index++) {
    const piece = document.createElement('span');
    piece.style.setProperty('--left', (index * 19 % 100) + 'vw');
    piece.style.setProperty('--drift', ((index * 17 % 36) - 18) + 'vw');
    piece.style.setProperty('--delay', (index % 8) * .09 + 's');
    piece.style.background = ['#23b79b','#f5c251','#438be2','#ed787d'][index % 4];
    overlay.append(piece);
  }
  document.body.append(overlay);
  setTimeout(() => overlay.remove(), 2050);
}
