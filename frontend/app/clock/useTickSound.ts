"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SOUND_SRC = "/sounds/doomsday-tick.mp3";
const SOUND_PREF_KEY = "yuvaan_clock_sound";
const MIN_TICK_GAP_S = 0.65;
const MAX_SLICE_S = 0.6;
const MIN_SLICE_S = 0.12;
const PEAK_THRESHOLD_RATIO = 0.22;
const ONSET_THRESHOLD_RATIO = 0.03;
const PREROLL_S = 0.002;
const TAIL_GUARD_S = 0.03;
const FADE_IN_S = 0.0015;
const FADE_OUT_S = 0.02;
const MASTER_GAIN = 0.85;

export type TickSoundStatus = "off" | "loading" | "on" | "blocked" | "error";

function readSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

function writeSoundPref(on: boolean) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, on ? "on" : "off");
  } catch {}
}

function sliceTicks(ctx: AudioContext, buffer: AudioBuffer): AudioBuffer[] {
  const sr = buffer.sampleRate;
  const chCount = buffer.numberOfChannels;
  const length = buffer.length;
  if (!length) return [];

  const channels: Float32Array[] = [];
  for (let c = 0; c < chCount; c += 1) channels.push(buffer.getChannelData(c));

  const win = Math.max(1, Math.round(sr * 0.005));
  const bins: number[] = [];
  let maxPeak = 0;
  for (let i = 0; i < length; i += win) {
    const end = Math.min(length, i + win);
    let peak = 0;
    for (let j = i; j < end; j += 1) {
      for (let c = 0; c < chCount; c += 1) {
        const v = Math.abs(channels[c][j]);
        if (v > peak) peak = v;
      }
    }
    bins.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak < 1e-4) return [];

  const peakThreshold = maxPeak * PEAK_THRESHOLD_RATIO;
  const onsetThreshold = maxPeak * ONSET_THRESHOLD_RATIO;
  const minGapSamples = Math.round(sr * MIN_TICK_GAP_S);
  const lookbackSamples = Math.round(sr * 0.045);
  const prerollSamples = Math.round(sr * PREROLL_S);

  const onsets: number[] = [];
  for (let b = 0; b < bins.length; b += 1) {
    if (bins[b] < peakThreshold) continue;
    const approx = b * win;
    if (onsets.length && approx - onsets[onsets.length - 1] < minGapSamples) continue;

    const searchStart = Math.max(0, approx - lookbackSamples);
    const searchEnd = Math.min(length, approx + win);
    let onset = approx;
    for (let s = searchStart; s < searchEnd; s += 1) {
      let amp = 0;
      for (let c = 0; c < chCount; c += 1) {
        const v = Math.abs(channels[c][s]);
        if (v > amp) amp = v;
      }
      if (amp >= onsetThreshold) {
        onset = Math.max(0, s - prerollSamples);
        break;
      }
    }
    if (!onsets.length || onset - onsets[onsets.length - 1] >= minGapSamples) {
      onsets.push(onset);
    }
  }

  const ranges: Array<[number, number]> = [];
  if (!onsets.length) {
    ranges.push([0, Math.min(length, Math.round(sr * MAX_SLICE_S))]);
  } else {
    for (let i = 0; i < onsets.length; i += 1) {
      const start = onsets[i];
      const next = i + 1 < onsets.length ? onsets[i + 1] - Math.round(sr * TAIL_GUARD_S) : length;
      const end = Math.min(next, start + Math.round(sr * MAX_SLICE_S));
      if (end - start >= Math.round(sr * MIN_SLICE_S)) ranges.push([start, end]);
    }
  }

  const fadeIn = Math.max(1, Math.round(sr * FADE_IN_S));
  const fadeOut = Math.max(1, Math.round(sr * FADE_OUT_S));

  return ranges.map(([start, end]) => {
    const sliceLen = end - start;
    const out = ctx.createBuffer(chCount, sliceLen, sr);
    for (let c = 0; c < chCount; c += 1) {
      const src = channels[c];
      const dst = out.getChannelData(c);
      for (let i = 0; i < sliceLen; i += 1) {
        let sample = src[start + i];
        if (i < fadeIn) sample *= i / fadeIn;
        const fromEnd = sliceLen - 1 - i;
        if (fromEnd < fadeOut) sample *= fromEnd / fadeOut;
        dst[i] = sample;
      }
    }
    return out;
  });
}

function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

export function useTickSound() {
  const [status, setStatus] = useState<TickSoundStatus>("off");
  const statusRef = useRef<TickSoundStatus>("off");
  const wantedRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const slicesRef = useRef<AudioBuffer[] | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const loadPromiseRef = useRef<Promise<AudioBuffer[] | null> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const tickIndexRef = useRef(0);
  const mountedRef = useRef(true);
  const unlockAttachedRef = useRef(false);
  const unlockHandlerRef = useRef<((event: Event) => void) | null>(null);
  const stateHandlerRef = useRef<(() => void) | null>(null);

  const commitStatus = useCallback((next: TickSoundStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  }, []);

  const detachUnlock = useCallback(() => {
    if (!unlockAttachedRef.current || !unlockHandlerRef.current) return;
    window.removeEventListener("pointerdown", unlockHandlerRef.current);
    window.removeEventListener("keydown", unlockHandlerRef.current);
    unlockAttachedRef.current = false;
  }, []);

  const attachUnlock = useCallback(() => {
    if (unlockAttachedRef.current || !unlockHandlerRef.current || !mountedRef.current) return;
    window.addEventListener("pointerdown", unlockHandlerRef.current, { passive: true });
    window.addEventListener("keydown", unlockHandlerRef.current, { passive: true });
    unlockAttachedRef.current = true;
  }, []);

  const stopActive = useCallback(() => {
    const current = activeSourceRef.current;
    if (!current) return;
    activeSourceRef.current = null;
    current.onended = null;
    try {
      current.stop();
    } catch {
      // Source may have already finished naturally.
    }
    current.disconnect();
  }, []);

  const ensureContext = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    const ctx = createAudioContext();
    if (!ctx) return null;
    const gain = ctx.createGain();
    gain.gain.value = MASTER_GAIN;
    gain.connect(ctx.destination);
    const onStateChange = () => {
      if (!mountedRef.current || !wantedRef.current || document.hidden) return;
      if (ctx.state === "running" && slicesRef.current?.length) {
        detachUnlock();
        commitStatus("on");
      } else if (ctx.state === "suspended" && statusRef.current === "on") {
        commitStatus("blocked");
        attachUnlock();
      }
    };
    ctx.addEventListener("statechange", onStateChange);
    stateHandlerRef.current = onStateChange;
    ctxRef.current = ctx;
    gainRef.current = gain;
    return ctx;
  }, [attachUnlock, commitStatus, detachUnlock]);

  const ensureSlices = useCallback(async (ctx: AudioContext) => {
    if (slicesRef.current) return slicesRef.current;
    if (!loadPromiseRef.current) {
      const controller = new AbortController();
      abortRef.current = controller;
      loadPromiseRef.current = (async () => {
        const res = await fetch(SOUND_SRC, { cache: "force-cache", signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(raw);
        const slices = sliceTicks(ctx, decoded);
        if (!slices.length) throw new Error("Empty audio buffer");
        slicesRef.current = slices;
        return slices;
      })().catch((err: unknown) => {
        loadPromiseRef.current = null;
        if (err instanceof DOMException && err.name === "AbortError") return null;
        throw err;
      });
    }
    return loadPromiseRef.current;
  }, []);

  const startFromContext = useCallback(async (fromGesture: boolean) => {
    const ctx = ensureContext();
    if (!ctx) {
      wantedRef.current = false;
      detachUnlock();
      commitStatus("error");
      return;
    }

    // Unlock audio directly inside the user gesture before awaiting network/decode.
    const resumeAttempt = ctx.state === "suspended"
      ? ctx.resume().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "NotAllowedError") return;
          throw err;
        })
      : Promise.resolve();

    if (ctx.state === "running") {
      commitStatus(slicesRef.current ? "on" : "loading");
    } else if (fromGesture) {
      commitStatus(slicesRef.current ? "on" : "loading");
    } else {
      // Truthfully reflect autoplay block until the browser actually transitions to running.
      commitStatus("blocked");
      attachUnlock();
    }

    const slicesPromise = ensureSlices(ctx);

    try {
      await resumeAttempt;
      if (!wantedRef.current || !mountedRef.current) return;
      if (ctx.state !== "running") {
        commitStatus("blocked");
        attachUnlock();
        return;
      }
      const slices = await slicesPromise;
      if (!wantedRef.current || !mountedRef.current) return;
      if (!slices?.length) {
        wantedRef.current = false;
        detachUnlock();
        commitStatus("error");
        return;
      }
      if (ctx.state !== "running") {
        commitStatus("blocked");
        attachUnlock();
        return;
      }
      detachUnlock();
      commitStatus("on");
    } catch {
      if (!wantedRef.current || !mountedRef.current) return;
      wantedRef.current = false;
      detachUnlock();
      commitStatus("error");
    }
  }, [attachUnlock, commitStatus, detachUnlock, ensureContext, ensureSlices]);

  const playTick = useCallback(() => {
    if (!wantedRef.current || statusRef.current !== "on" || document.hidden) return;
    const ctx = ctxRef.current;
    const gain = gainRef.current;
    const slices = slicesRef.current;
    if (!ctx || !gain || !slices?.length) return;

    if (ctx.state === "suspended") {
      commitStatus("blocked");
      attachUnlock();
      return;
    }
    if (ctx.state !== "running") return;

    stopActive();
    const slice = slices[tickIndexRef.current % slices.length];
    tickIndexRef.current += 1;

    const source = ctx.createBufferSource();
    source.buffer = slice;
    source.connect(gain);
    source.onended = () => {
      source.disconnect();
      if (activeSourceRef.current === source) activeSourceRef.current = null;
    };
    activeSourceRef.current = source;
    try {
      source.start(ctx.currentTime);
    } catch {
      activeSourceRef.current = null;
      source.disconnect();
    }
  }, [attachUnlock, commitStatus, stopActive]);

  const toggle = useCallback(async () => {
    if (wantedRef.current && (statusRef.current === "on" || statusRef.current === "loading")) {
      wantedRef.current = false;
      writeSoundPref(false);
      detachUnlock();
      stopActive();
      commitStatus("off");
      return;
    }

    wantedRef.current = true;
    writeSoundPref(true);
    await startFromContext(true);
  }, [commitStatus, detachUnlock, startFromContext, stopActive]);

  useEffect(() => {
    mountedRef.current = true;
    unlockHandlerRef.current = (event: Event) => {
      if (!mountedRef.current || !wantedRef.current || statusRef.current !== "blocked") return;
      if ((event.target as Element | null)?.closest?.("[data-sound-toggle]")) return;
      void startFromContext(true);
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopActive();
        return;
      }
      if (wantedRef.current && ctxRef.current?.state === "suspended") {
        void ctxRef.current.resume().then(() => {
          if (!mountedRef.current || !wantedRef.current) return;
          if (ctxRef.current?.state === "running" && slicesRef.current?.length) {
            detachUnlock();
            commitStatus("on");
          } else {
            commitStatus("blocked");
            attachUnlock();
          }
        }).catch(() => {
          if (mountedRef.current && wantedRef.current) {
            commitStatus("blocked");
            attachUnlock();
          }
        });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    if (readSoundPref()) {
      wantedRef.current = true;
      void startFromContext(false);
    }

    return () => {
      mountedRef.current = false;
      wantedRef.current = false;
      detachUnlock();
      unlockHandlerRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      abortRef.current?.abort();
      abortRef.current = null;
      loadPromiseRef.current = null;
      stopActive();
      if (gainRef.current) {
        gainRef.current.disconnect();
        gainRef.current = null;
      }
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx) {
        if (stateHandlerRef.current) {
          ctx.removeEventListener("statechange", stateHandlerRef.current);
          stateHandlerRef.current = null;
        }
        if (ctx.state !== "closed") {
          void ctx.close().catch(() => {});
        }
      }
    };
  }, [attachUnlock, commitStatus, detachUnlock, startFromContext, stopActive]);

  return { status, toggle, playTick, stopTick: stopActive };
}
