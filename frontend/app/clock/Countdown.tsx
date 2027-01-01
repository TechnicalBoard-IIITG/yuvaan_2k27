"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { calm, gsap, useGSAP } from "@/app/about/motion";
import { readWebGLSupport, serverWebGL, subscribeWebGL } from "@/app/about/webgl";
import { useMotion } from "@/components/effects/useMotion";
import { REVEAL_AT } from "@/lib/reveal";
import { useTickSound, type TickSoundStatus } from "./useTickSound";
import styles from "./clock.module.css";

const Dial3D = dynamic(() => import("./Dial3D"), { ssr: false });

const UNITS = [["Days", 86_400], ["Hours", 3_600], ["Minutes", 60], ["Seconds", 1]] as const;
const NUMERALS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

const read = (left: number) => UNITS.map(([, size], i) => String(Math.floor((i ? left % UNITS[i - 1][1] : left) / size)).padStart(2, "0"));

function Digit({ value }: { value: string }) {
  const cell = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  useGSAP(() => {
    if (last.current === value || calm()) return;
    last.current = value;
    gsap.fromTo(cell.current, { yPercent: -38, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .42, ease: "power3.out" });
  }, { dependencies: [value] });
  return <span className={styles.digit}><span ref={cell}>{value}</span></span>;
}

function Dial() {
  return (
    <svg className={styles.dial} viewBox="-500 -500 1000 1000" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle r="488" strokeWidth="3" />
        <circle r="470" strokeWidth="1" />
        <circle r="326" strokeWidth="1.5" />
      </g>
      {Array.from({ length: 60 }, (_, i) => (
        <path key={i} d={i % 5 ? "M0-466V-446" : "M-3-466H3L2-430H-2Z"} stroke="currentColor" strokeWidth={i % 5 ? 2 : 1} fill="currentColor" transform={`rotate(${i * 6})`} />
      ))}
      {NUMERALS.map((numeral, i) => {
        const angle = (i * Math.PI) / 6;
        return (
          <text key={numeral} x={Math.sin(angle) * 385} y={-Math.cos(angle) * 385} textAnchor="middle" dominantBaseline="central">
            {numeral}
          </text>
        );
      })}
      <g data-hand=""><path d="M-5 70 0-440 5 70Z" /><circle r="11" /></g>
    </svg>
  );
}

const SOUND_LABELS: Record<TickSoundStatus, { text: string; aria: string }> = {
  off: { text: "Sound off", aria: "Turn tick sound on" },
  loading: { text: "Loading…", aria: "Loading tick sound" },
  on: { text: "Sound on", aria: "Turn tick sound off" },
  blocked: { text: "Tap for sound", aria: "Enable tick sound (blocked by browser)" },
  error: { text: "Sound unavailable", aria: "Retry loading tick sound" },
};

function SpeakerIcon({ active }: { active: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {active ? (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 5a9.5 9.5 0 0 1 0 14" />
        </>
      ) : (
        <path d="m16 9 5 6m0-6-5 6" />
      )}
    </svg>
  );
}

export function Countdown({ fontClass }: { fontClass: string }) {
  const root = useRef<HTMLElement>(null);
  const [left, setLeft] = useState<number | null>(null);
  const over = left === 0;
  const { enabled } = useMotion();
  const webGL = useSyncExternalStore(subscribeWebGL, readWebGLSupport, serverWebGL);
  const [lost, setLost] = useState(false);
  const [solid, setSolid] = useState(false);
  const onReady = useCallback(() => setSolid(true), []);
  const onLost = useCallback(() => setLost(true), []);
  const flat = webGL === false || lost;
  const sound = useTickSound();
  const playTickRef = useRef(sound.playTick);
  const stopTickRef = useRef(sound.stopTick);

  useEffect(() => {
    playTickRef.current = sound.playTick;
    stopTickRef.current = sound.stopTick;
  }, [sound.playTick, sound.stopTick]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let prevLeft: number | null = null;
    const tick = () => {
      const gap = REVEAL_AT - Date.now();
      const nextLeft = Math.max(0, Math.ceil(gap / 1000));
      setLeft(nextLeft);
      if (nextLeft === 0) {
        stopTickRef.current();
      } else if (prevLeft !== null && nextLeft !== prevLeft && !document.hidden) {
        playTickRef.current();
      }
      prevLeft = nextLeft;
      if (gap > 0) timer = setTimeout(tick, gap % 1000 || 1000);
    };
    tick();
    const wake = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      tick();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  useEffect(() => {
    if (!over) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const knock = async () => {
      const reply = await fetch("/", { method: "HEAD", cache: "no-store", redirect: "manual" }).catch(() => null);
      if (stopped) return;
      if (reply?.ok) window.location.replace("/");
      else timer = setTimeout(knock, 2000 + Math.random() * 3000);
    };
    timer = setTimeout(knock, 1200 + Math.random() * 1800);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [over]);

  useGSAP(() => {
    if (left === null || !flat) return;
    const angle = -(left % 60) * 6;
    if (calm()) gsap.set("[data-hand]", { rotation: angle, svgOrigin: "0 0" });
    else gsap.to("[data-hand]", { rotation: `${angle}_cw`, svgOrigin: "0 0", duration: .5, ease: "elastic.out(1, .5)" });
  }, { scope: root, dependencies: [left, flat] });

  useGSAP(() => {
    if (calm()) return;
    gsap.timeline()
      .from("[data-dial]", { scale: 1.18, autoAlpha: 0, duration: 2.2 }, 0)
      .from("[data-line]", { y: 34, autoAlpha: 0, duration: 1.1, stagger: .12 }, .35);
  }, { scope: root });

  const digits = left === null ? ["--", "--", "--", "--"] : read(left);
  const soundLabel = SOUND_LABELS[sound.status];
  const soundOn = sound.status === "on";

  return (
    <section ref={root} className={`${styles.world} ${fontClass}`}>
      <button
        type="button"
        className={styles.soundToggle}
        data-sound-toggle=""
        data-state={sound.status}
        aria-pressed={soundOn}
        aria-label={soundLabel.aria}
        disabled={sound.status === "loading" || over}
        onClick={() => void sound.toggle()}
      >
        <SpeakerIcon active={soundOn} />
        <span>{soundLabel.text}</span>
      </button>
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.dialWrap} data-dial="">
        {flat ? <Dial /> : webGL && <div className={styles.solid} data-ready={solid}><Dial3D still={!enabled} onReady={onReady} onLost={onLost} /></div>}
      </div>
      <div className={styles.scrim} aria-hidden="true" />
      <div className={styles.center}>
        <h1 data-line="">{over ? "The time has come" : "BY DECREE OF DOOM"}</h1>
        <p className={styles.eyebrow} data-line="">{over ? "Yuvaan 2027 website is now live" : "THE YUVAAN '27 WEBSITE IS SEALED UNTIL"}</p>
        <div className={styles.clock} data-line="" role="timer" aria-label="Countdown to Yuvaan 2027 website reveal on 14 January 2027 at 6:30 PM IST">
          {UNITS.map(([unit], i) => (
            <div key={unit} className={styles.unit}>
              <div className={styles.digits}>{digits[i].split("").map((digit, place) => <Digit key={place} value={digit} />)}</div>
              <span className={styles.label}>{unit}</span>
            </div>
          ))}
        </div>
        <p className={styles.date} data-line="">14 JANUARY 2027 · 6:30 PM IST</p>
      </div>
      <Link href="/intro" className={styles.replay} data-line="">Replay the intro</Link>
    </section>
  );
}
