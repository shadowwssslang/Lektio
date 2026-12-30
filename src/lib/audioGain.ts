interface AudioGainGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  gainNode: GainNode;
  compressor: DynamicsCompressorNode;
}

const elementGraphMap = new WeakMap<HTMLAudioElement, AudioGainGraph>();
let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== "closed") return sharedAudioCtx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isCorsSafeForWebAudio(audioEl: HTMLAudioElement): boolean {
  const src = audioEl.currentSrc || audioEl.src || "";
  if (!src) return false;
  if (src.startsWith("blob:") || src.startsWith("data:")) return true;
  if (audioEl.crossOrigin === "anonymous" || audioEl.crossOrigin === "use-credentials") {
    return true;
  }
  if (typeof window === "undefined") return false;
  try {
    const resolved = new URL(src, window.location.href);
    return resolved.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Applies soft-limited gain (GainNode -> DynamicsCompressorNode -> destination)
 * for CORS-safe audio elements. Always falls back silently to native
 * HTMLAudioElement.volume = Math.min(1, gain) if Web Audio or CORS is unavailable.
 */
export function applySoftAudioGain(
  audioEl: HTMLAudioElement,
  targetGain: number,
  options?: { allowCreate?: boolean }
): boolean {
  const clampedGain = Math.min(2, Math.max(0, Number.isFinite(targetGain) ? targetGain : 1));
  const nativeVol = Math.min(1, Math.max(0, clampedGain));

  const existing = elementGraphMap.get(audioEl);
  if (existing) {
    try {
      existing.gainNode.gain.value = clampedGain;
      audioEl.volume = 1.0;
      if (existing.ctx.state === "suspended") {
        void existing.ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      audioEl.volume = nativeVol;
      return false;
    }
  }

  // Always set native volume baseline first so audio is never silenced.
  audioEl.volume = nativeVol;

  if (options?.allowCreate === false) return false;
  if (!isCorsSafeForWebAudio(audioEl)) return false;

  const ctx = getSharedAudioContext();
  if (!ctx) return false;

  try {
    const source = ctx.createMediaElementSource(audioEl);
    const gainNode = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -6;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    gainNode.gain.value = clampedGain;
    source.connect(gainNode);
    gainNode.connect(compressor);
    compressor.connect(ctx.destination);

    elementGraphMap.set(audioEl, { ctx, source, gainNode, compressor });
    audioEl.volume = 1.0;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return true;
  } catch {
    audioEl.volume = nativeVol;
    return false;
  }
}
