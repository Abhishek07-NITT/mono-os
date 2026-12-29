let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playBellNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain = 0.18
) {
  const now = ctx.currentTime + startOffset;

  // Fundamental + soft harmonic overtone for a warm minimalist bell chime
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, now);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, now);

  const overtoneGain = ctx.createGain();
  overtoneGain.gain.setValueAtTime(0.22, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc1.connect(gain);
  osc2.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + duration + 0.05);
  osc2.stop(now + duration + 0.05);
}

/** Plays a crisp, unmistakable 2-phrase ascending bell alarm when a focus block completes. */
export function playFocusCompleteAlarm() {
  const ctx = getAudioContext();
  if (!ctx) return;

  // Phrase 1: C5 -> E5 -> G5 -> C6
  playBellNote(ctx, 523.25, 0.0, 0.65, 0.2);
  playBellNote(ctx, 659.25, 0.18, 0.65, 0.2);
  playBellNote(ctx, 783.99, 0.36, 0.75, 0.22);
  playBellNote(ctx, 1046.5, 0.56, 1.2, 0.24);

  // Phrase 2 (repeat for clear alarm notice)
  playBellNote(ctx, 523.25, 1.45, 0.65, 0.18);
  playBellNote(ctx, 659.25, 1.63, 0.65, 0.18);
  playBellNote(ctx, 783.99, 1.81, 0.75, 0.2);
  playBellNote(ctx, 1046.5, 2.01, 1.35, 0.22);
}

/** Plays a gentle 2-note chime when the 5-minute break ends. */
export function playBreakCompleteAlarm() {
  const ctx = getAudioContext();
  if (!ctx) return;
  playBellNote(ctx, 659.25, 0.0, 0.7, 0.16);
  playBellNote(ctx, 880.0, 0.22, 1.0, 0.18);
}
