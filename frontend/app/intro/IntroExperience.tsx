"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readWebGLSupport } from "@/app/about/webgl";
import { useItems, usePage } from "@/components/content/ContentProvider";
import { HERO_IMAGES } from "@/lib/data/heroImages";
import { markIntroSeen } from "@/lib/intro";
import type { ComicBookExperience } from "./book/ComicBookExperience.js";
import type { createSound } from "./book/sound.js";
import { preloadHome } from "./preloadHome";
import styles from "./intro.module.css";

type Sound = ReturnType<typeof createSound>;
type SoundState = "off" | "on" | "blocked" | "error";

const SOUND_KEY = "yuvaan_intro_sound";
const MOBILE_LOADER_QUERY = "(max-width: 768px), (max-height: 500px) and (orientation: landscape)";
const MOBILE_LOADER_MIN_MS = 4800;
const SOUND_LABELS: Record<SoundState, { aria: string; title: string }> = {
  off: { aria: "Turn sound on", title: "Sound off" },
  on: { aria: "Turn sound off", title: "Sound on" },
  blocked: { aria: "Tap to enable sound (blocked by browser)", title: "Tap to enable sound" },
  error: { aria: "Sound unavailable", title: "Sound unavailable" },
};
const LOAD_STEPS = 10;
const OBJECTS = [["lamp", "Desk lamp"], ["monitor", "Monitor"], ["mug", "Coffee mug"]] as const;
const STORY = [
  "The Origin. The night before Yuvaan, a student in a hostel at Bongora finds a comic glowing on the desk. It cracks open.",
  "The Arena. Lights, a full crowd and an open mic. Singers, dancers and rappers take the stage.",
  "The Wild Cards. A runway, a playground game where nobody dares move, and a talent nobody saw coming.",
  "Your Turn. The rift is open and the crowd is already walking in. The last panel is left for you.",
];

function readSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function rememberSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {}
}

export function IntroExperience({ fontClass }: { fontClass: string }) {
  const router = useRouter();
  const site = usePage("site");
  const edited = useItems("hero", HERO_IMAGES);
  const heroImages = useRef(edited.length ? edited : HERO_IMAGES);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const cta = useRef<HTMLDivElement>(null);
  const book = useRef<ComicBookExperience | null>(null);
  const sound = useRef<Sound | null>(null);
  const wantsSoundRef = useRef(true);
  const unlockAttachedRef = useRef(false);
  const [loaded, setLoaded] = useState(0);
  const [ready, setReady] = useState(false);
  const [chapter, setChapter] = useState("PROLOGUE");
  const [started, setStarted] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [soundState, setSoundState] = useState<SoundState>("off");
  const detachUnlockRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const root = document.documentElement;
    const textures: { dispose: () => void }[] = [];
    const mountTimeMs = performance.now();
    const minLoaderMs = window.matchMedia(MOBILE_LOADER_QUERY).matches ? MOBILE_LOADER_MIN_MS : 0;
    let cancelled = false;
    let preloaded = false;
    let steps = 0;
    let readyTimer: ReturnType<typeof setTimeout> | null = null;
    wantsSoundRef.current = readSoundPref();

    const canvas = document.createElement("canvas");
    canvas.className = styles.canvas;
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    root.classList.add(styles.root, styles.loading);
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    const step = () => {
      if (!cancelled) setLoaded(++steps);
    };
    const leave = () => {
      if (cancelled) return;
      markIntroSeen();
      router.replace("/");
    };
    const finishLoading = () => {
      if (cancelled) return;
      setReady(true);
      root.classList.remove(styles.loading);
    };
    const resumeSound = (event: Event) => {
      if (cancelled || !wantsSoundRef.current) return;
      if ((event.target as Element | null)?.closest?.("#intro-sound, a[href]")) return;
      sound.current?.setEnabled(true);
    };
    const detachUnlock = () => {
      if (!unlockAttachedRef.current) return;
      window.removeEventListener("pointerdown", resumeSound);
      window.removeEventListener("keydown", resumeSound);
      unlockAttachedRef.current = false;
    };
    const attachUnlock = () => {
      if (cancelled || unlockAttachedRef.current || !wantsSoundRef.current) return;
      window.addEventListener("pointerdown", resumeSound, { passive: true });
      window.addEventListener("keydown", resumeSound, { passive: true });
      unlockAttachedRef.current = true;
    };
    detachUnlockRef.current = detachUnlock;

    const start = async () => {
      if (!readWebGLSupport()) return leave();
      const startTimeMs = performance.now();
      const [{ ComicBookExperience: Book }, { loadComicTextures, preloadImage }, { PAGE_MANIFEST, ROOM_IMAGES }, { createSound: makeSound }] = await Promise.all([
        import("./book/ComicBookExperience.js"),
        import("./book/textureLoader.js"),
        import("./book/config.js"),
        import("./book/sound.js"),
      ]);
      if (cancelled) return;
      step();
      sound.current = makeSound({
        onStateChange: (next: SoundState) => {
          if (cancelled) return;
          setSoundState(next);
          if (next === "on" || next === "off" || next === "error") detachUnlock();
          else if (next === "blocked" && wantsSoundRef.current) attachUnlock();
        },
      });
      const [pages] = await Promise.all([
        loadComicTextures(PAGE_MANIFEST, { onStep: step, isCancelled: () => cancelled }),
        ...ROOM_IMAGES.map((src) => preloadImage(src).then(step)),
      ]);
      if (cancelled || !pages) return;
      textures.push(...Object.values(pages) as { dispose: () => void }[]);
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (cancelled) return;

      if (wantsSoundRef.current) sound.current.setEnabled(true);
      book.current = new Book({
        canvas,
        scrollTrack: track.current,
        ctaOverlay: cta.current,
        textures: pages,
        startTimeMs,
        onProgress: (progress: number, label: string) => {
          setChapter(label);
          setStarted(progress > 0.05);
          sound.current?.setReading(progress > 0.34 && progress < 0.77);
          if (progress > 0.02 && !preloaded) {
            preloaded = true;
            preloadHome(heroImages.current);
          }
        },
        onReachEnd: (end: boolean) => {
          setAtEnd(end);
          if (end) sound.current?.play("rift");
        },
        onEvent: (name: string) => {
          if (name === "headphones") document.getElementById("intro-sound")?.click();
          else sound.current?.play(name);
        },
        onFail: leave,
        onFirstFrame: () => {
          if (cancelled) return;
          step();
          if (minLoaderMs > 0) {
            const remaining = minLoaderMs - (performance.now() - mountTimeMs);
            if (remaining > 0) {
              readyTimer = setTimeout(finishLoading, remaining);
              return;
            }
          }
          finishLoading();
        },
      });
      book.current.markAllTexturesReady(Math.round(performance.now() - startTimeMs));
    };

    if (wantsSoundRef.current) attachUnlock();
    start().catch((error) => {
      console.error("Intro failed to start", error);
      leave();
    });

    return () => {
      cancelled = true;
      if (readyTimer !== null) clearTimeout(readyTimer);
      detachUnlock();
      detachUnlockRef.current = null;
      book.current?.dispose();
      book.current = null;
      sound.current?.dispose();
      sound.current = null;
      textures.forEach((texture) => texture.dispose());
      canvas.remove();
      root.classList.remove(styles.root, styles.loading);
    };
  }, [router]);

  const toggleSound = () => {
    const next = soundState !== "on";
    wantsSoundRef.current = next;
    rememberSound(next);
    if (!next) {
      detachUnlockRef.current?.();
      setSoundState("off");
    }
    sound.current?.setEnabled(next);
  };
  const enter = () => {
    markIntroSeen();
    sound.current?.play("enter");
  };
  const percent = Math.min(100, Math.round((loaded / LOAD_STEPS) * 100));
  const soundOn = soundState === "on";
  const soundLabel = SOUND_LABELS[soundState];

  return (
    <div className={`${styles.page} ${fontClass}`}>
      <h1 className="sr-only">YUVAAN {site.year}</h1>
      <div className="sr-only">{STORY.map((line) => <p key={line}>{line}</p>)}</div>
      <div ref={stage} />
      <div ref={track} className={styles.track} />

      <div className={styles.loader} data-ready={ready} aria-hidden={ready}>
        <div className={styles.loaderBurst} aria-hidden="true" />
        <div className={styles.loaderBody}>
          <p className={styles.loaderTitle} aria-hidden="true">
            YUVAAN <span>&apos;27</span>
          </p>
          <div className={styles.meter} role="progressbar" aria-label="Loading the intro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ transform: `scaleX(${percent / 100})` }} />
          </div>
          <p className={styles.loaderNote}><span>Loading</span><span>{percent}%</span></p>
        </div>
        <div className={styles.desktopHint}>
          <p className={styles.desktopHintEyebrow}>FOR THE BEST EXPERIENCE</p>
          <p className={styles.desktopHintTitle}>VIEW THE YUVAAN WEBSITE ON DESKTOP</p>
          <p className={styles.desktopHintRule} aria-hidden="true" />
          <p className={styles.desktopHintBody}>Some experiences are best enjoyed on a larger screen.</p>
        </div>
      </div>

      <div className={styles.hud}>
        <div className={styles.topLeft}>
          <div className={styles.issue}>
            <span className={styles.accent}>YUVAAN &apos;27</span>
            <span className={styles.sub}>IIIT Guwahati</span>
          </div>
        </div>
        <div className={styles.topRight}>
          <button id="intro-sound" type="button" onClick={toggleSound} data-state={soundState} aria-pressed={soundOn} aria-label={soundLabel.aria} title={soundLabel.title}
            className={`${styles.button} ${styles.sound}`} hidden={!ready}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
              <path d={soundOn ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "m17 9.5 5 5m0-5-5 5"} />
            </svg>
          </button>
          <Link href="/" replace onClick={markIntroSeen} className={`${styles.button} ${styles.skip}`} aria-label="Skip intro">
            Skip intro
          </Link>
        </div>
        <div className={styles.objects} role="group" aria-label="Things on the desk" inert={!ready || started}>
          {OBJECTS.map(([key, label]) => (
            <button key={key} type="button" className={styles.button} onClick={() => book.current?.activate(key)}
              onFocus={() => book.current?.setHover(key)} onBlur={() => book.current?.setHover(null)}>
              {label}
            </button>
          ))}
        </div>
        <div className={styles.bottomLeft} hidden={!ready}>
          <div className={styles.chapter}>
            <span className={styles.title}>{chapter}</span>
          </div>
        </div>
        <div className={styles.bottomCenter} hidden={!ready}>
          <div className={`${styles.hint}${started ? ` ${styles.hidden}` : ""}`}>
            <span className={styles.hintText}>Scroll to open the comic</span>
            <span className={styles.arrow} aria-hidden="true">↓</span>
          </div>
        </div>
        <div ref={cta} className={styles.cta} data-active={atEnd} inert={!atEnd}>
          <Link href="/" replace prefetch onClick={enter} className={`${styles.button} ${styles.enter}`}>
            Enter the site
          </Link>
        </div>
      </div>
    </div>
  );
}
