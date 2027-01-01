import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createEnvironment } from './environment.js';
import { createLastPageTexture, CTA_SLOT_RECT } from './lastPage.js';
import { createSpineBindingTexture, createPageBlockEdgeTexture } from './coverComposer.js';
import { createBurst } from './burst.js';
import { SITE_CONFIG } from './config.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

gsap.registerPlugin(ScrollTrigger);

const CONFIG = {
  book: {
    W: 3,
    aspectFallback: 2 / 3,
    T_back: 0.072,
    stackGap: 0.024,
    segments: { x: 32, y: 12 },
  },
  curl: {
    A: 0.9,
    p: 1.3,
    stiff: [0.55, 1],
    lift: 0.04,
  },
  stages: [
    { key: 'intro',   label: 'PROLOGUE',       from: 0.00, to: 0.30, labelAt: 0.00 },
    { key: 'spread1', label: 'THE ORIGIN',     from: 0.30, to: 0.53, labelAt: 0.33 },
    { key: 'spread2', label: 'THE WILD CARDS', from: 0.53, to: 0.76, labelAt: 0.56 },
    { key: 'closing', label: 'THE RIFT',       from: 0.76, to: 0.92, labelAt: 0.83 },
  ],
  scroll: {
    scrub: 0.4,
    scrubReduced: 0.08,
    lerp: 0.1,
    hold: 0.08,
    ctaOn: SITE_CONFIG.ctaOn ?? 0.91,
    ctaOff: SITE_CONFIG.ctaOff ?? 0.88,
  },
  camera: {
    fov: 35,
    marginY: 1.28,
    marginXLand: 1.18,
    marginXPort: 1.12,
    near: 0.3,
    far: 95,
  },
  rig: {
    readingTiltX: -0.28,
  },
  lights: {
    keyColor: 0xffd9a8,
    keyIntensity: 2.5,
    hemiSkyColor: 0xbcd4e6,
    hemiGroundColor: 0x222222,
    hemiIntensity: 0.6,
    rimCyanColor: 0x00e5ff,
    rimCyanIntensity: 68,
    rimCyanPos: [-7, 3, 1],
    rimMagentaColor: 0xbb33cc,
    rimMagentaIntensity: 48,
    rimMagentaPos: [7, 3, 1],
  },
  render: {
    toneMapping: 'ACES',
    exposure: 1.0,
    pagesToneMapped: false,
    coverGloss: true,
    maxDPR: 2,
    maxDPRMobile: 1.5,
    minDPR: 0.75,
  },
  shadows: {
    mapSize: 2048,
    mapSizeMobile: 1024,
    pagesReceive: true,
    bias: -0.0004,
    normalBias: 0.03,
  },
  colors: {
    bg: 0x0d0b1a,
    endpaper: 0x1a1520,
    spine: 0x161018,
    boardSides: 0x16121a,
  },
  material: {
    roughness: 0.55,
    emissiveIntensity: 0.3,
  },
  theme: {
    void: '#0d0b1a',
    violet: '#3b1a7a',
    magenta: '#ff007f',
    cyan: '#00e5ff',
    yellow: '#ffd400',
    orange: '#ff4d1a',
    dome: true,
    sfx: false,
    beams: true,
    particles: true,
    grain: false,
  },
};

const DEG = Math.PI / 180;

function smoothstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function smoothstepRange(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) { return a + (b - a) * t; }

function isMobile() {
  return window.matchMedia('(pointer: coarse)').matches;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export class ComicBookExperience {
  constructor({ canvas, scrollTrack, ctaOverlay, textures, startTimeMs, onProgress, onReachEnd, onEvent, onFail, onFirstFrame }) {
    this._disposed = false;
    this.canvas = canvas;
    this.scrollTrack = scrollTrack;
    this.textures = textures || {};
    this._startTimeMs = startTimeMs ?? performance.now();
    this._firstFrameRecorded = false;
    this._firstFrameMs = null;
    this._allTexturesMs = null;
    this._onProgress = onProgress || (() => {});
    this._onReachEnd = onReachEnd || (() => {});
    this._onEvent = onEvent || (() => {});
    this._onFail = onFail || (() => {});
    this._onFirstFrame = onFirstFrame || (() => {});
    this._mobile = isMobile();
    this._reducedMotion = prefersReducedMotion();
    this._qualityTier = 'high';
    this._pixelScale = 1;
    this._lateFrames = 0;
    this._windowFrames = 0;

    this._perfEnabled = new URLSearchParams(window.location.search).has('perf');
    this._frameTimes = new Float32Array(90);
    this._frameSorted = new Float32Array(90);
    this._frameWriteIdx = 0;
    this._frameCount = 0;
    this._warmupFrames = 0;
    this._lastPerfPublish = 0;
    this._pageMatMap = new Map();

    this._inspectTarget = null;
    if (process.env.NODE_ENV !== 'production') {
      const q = new URLSearchParams(window.location.search).get('inspect');
      const PRESETS = {
        monitor:  { pos: [ 2.6, 3.00,  1.2], tgt: [ 5.95, 1.95, -4.45], fov: 38 },
        speakers: { pos: [ 5.6, 1.75, -1.6], tgt: [ 3.35, 0.85, -5.55], fov: 34 },
        lamp:     { pos: [-1.4, 3.90,  0.4], tgt: [-6.55, 2.25, -4.05], fov: 44 },
        keyboard: { pos: [ 4.9, 2.65,  1.8], tgt: [ 5.95, 0.15, -1.65], fov: 38 },
        leftdesk: { pos: [-3.2, 2.85,  4.0], tgt: [-6.65, 0.75, -0.95], fov: 44 },
        posters:  { pos: [ 3.2, 4.10,  6.2], tgt: [10.60, 3.20, -1.00], fov: 46 },
        mat:      { pos: [-5.75, 1.38, 4.95], tgt: [-2.85, -0.02, 1.35], fov: 36 },
        cover:    { pos: [ 0.65, 5.20, 4.85], tgt: [ 0.00,  0.08, 0.00], fov: 36 },
        spine:    { pos: [-3.95, 1.25, 2.95], tgt: [-1.15,  0.07, 0.00], fov: 32 },
        edge:     { pos: [ 3.95, 1.05, 2.85], tgt: [ 1.10,  0.07, 0.15], fov: 30 },
        portal:   { pos: [ 0.72, 2.90, 6.20], tgt: [ 0.72,  2.65, 0.00], fov: 35 },
      };
      if (q && PRESETS[q]) this._inspectTarget = PRESETS[q];
    }

    const firstTex = this.textures.coverFront || Object.values(this.textures)[0];
    this._pageAspect = CONFIG.book.aspectFallback;
    if (firstTex && firstTex.image && firstTex.image.width && firstTex.image.height) {
      this._pageAspect = firstTex.image.width / firstTex.image.height;
    }
    const { W } = CONFIG.book;
    this._H = W / this._pageAspect;

    this._prepTextures();

    this.state = {
      leaf0: 0, leaf1: 0,
      openAmt: 0,
      closeAmt: 0,
      introT: 0,
      tremorAmt: 0,
      awakeAmt: 0,
      crimsonAmt: 0,
      signalAmt: 0,
      burstAmt: 0,
      burstSpread: 0,
      portalAmt: 0,
      rigLift: 0, rigTiltX: -Math.PI / 2, rigYaw: 0, rigRollZ: 0,
      camElevation: 12 * DEG,
      camAzimuth: 0,
      camTargetY: 0,
      landSpanPages: 1.35, landFocusX: 0, landDistMul: 1.0,
      portSpanPages: 1.08, portFocusX: 0, portDistMul: 1.0,
    };

    const cols = CONFIG.book.segments.x + 1;
    this._colX = new Float32Array(cols);
    this._colZ = new Float32Array(cols);
    this._ctaTmpVec = new THREE.Vector3();
    this._tmpLandPos = new THREE.Vector3();
    this._tmpLandTgt = new THREE.Vector3();
    this._tmpPortPos = new THREE.Vector3();
    this._tmpPortTgt = new THREE.Vector3();
    this._tmpCamPos = new THREE.Vector3();
    this._tmpCamTgt = new THREE.Vector3();
    this._lastFov = CONFIG.camera.fov;
    this._liftBurstFired = false;
    this._lastP = 0;

    this._reducedMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._onReducedMotionChange = (e) => {
      if (this._disposed) return;
      this._reducedMotion = e.matches;
      if (this.lenis) {
        this.lenis.options.smoothWheel = !this._reducedMotion;
      }
    };
    this._reducedMotionMQ.addEventListener?.('change', this._onReducedMotionChange);

    this._ctaAmount = 0;
    this._ctaShowing = false;
    this._ctaTween = null;

    this._lastEmittedP = -1;
    this._lastEmittedEnd = null;
    this._firstRefreshDone = false;

    this._leafPrev = [0, 0];
    this._leafFlutterPrev = [0, 0];
    this._prevCloseAmt = 0;
    this._coverEmissiveBase = new THREE.Color(0xffffff);
    this._coverEmissiveAwake = new THREE.Color(0xff2e44);
    this._rimCyanBaseColor = new THREE.Color(CONFIG.lights.rimCyanColor);
    this._rimMagentaBaseColor = new THREE.Color(CONFIG.lights.rimMagentaColor);
    this._rimMagentaWarmColor = new THREE.Color(0xd81f6e);
    this._bookGlowBaseColor = new THREE.Color(0xff1e38);
    this._bookGlowPortalColor = new THREE.Color(0xff2a5a);
    this._tmpColor = new THREE.Color();

    this._turnEnergy = 0;
    this._lastTurnEnergyCss = -1;
    this._keyLightPulseTimer = 0;
    this._settleTimer = 0;
    this._settleAmp = 0;
    this._settleOffset = 0;
    this._turnTrackingReady = false;
    this._prevLeafT = [0, 0];

    this._hasFinePointer = window.matchMedia('(pointer: fine)').matches;
    this._targetParallaxAzim = 0;
    this._targetParallaxElev = 0;
    this._currentParallaxAzim = 0;
    this._currentParallaxElev = 0;
    this._onPointerMove = null;

    this._canvasRect = null;
    this._onWindowResize = null;

    this._ctaOverlayEl = ctaOverlay;

    this._initRenderer();
    this._initScene();
    this._buildBook();
    this._initLastPage();
    this._initLights();
    this._initEnvironment();
    this._initScroll();
    this._initResize();
    this._initParallax();
    this._initHotspots();
    this._initContextHandlers();

    if (process.env.NODE_ENV !== 'production') {
      window.__comic = this;
    }

    if (this._perfEnabled) {
      window.__comicPerf = {
        reset: () => {
          this._frameCount = 0;
          this._frameWriteIdx = 0;
          this._warmupFrames = 0;
        },
        snapshot: () => this._getPerfSnapshot(),
      };
    }

    ScrollTrigger.refresh();
  }

  setPageTexture(key, texture) {
    if (this._disposed || !texture) return;
    texture.colorSpace = THREE.SRGBColorSpace;
    const max = this.renderer ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 4;
    texture.anisotropy = max;
    texture.needsUpdate = true;
    this.textures[key] = texture;

    const mat = this._pageMatMap.get(key);
    if (mat) {
      mat.map = texture;
      mat.emissiveMap = texture;
      mat.needsUpdate = true;
    }
  }

  markAllTexturesReady(ms) {
    this._allTexturesMs = ms;
    this._publishPerfAttrs();
  }

  _targetPixelRatio() {
    const cap = this._mobile ? CONFIG.render.maxDPRMobile : CONFIG.render.maxDPR;
    return Math.max(CONFIG.render.minDPR, Math.min(window.devicePixelRatio, cap) * this._pixelScale);
  }

  _easeResolution(rawMs) {
    this._windowFrames++;
    if (rawMs > 22) this._lateFrames++;
    if (this._windowFrames < 40) return;
    const late = this._lateFrames / this._windowFrames;
    this._windowFrames = 0;
    this._lateFrames = 0;
    if (late < 0.12 || this._targetPixelRatio() <= CONFIG.render.minDPR) return;
    this._pixelScale *= late > 0.5 ? 0.7 : 0.85;
    this.renderer.setPixelRatio(this._targetPixelRatio());
    this.renderer.render(this.scene, this.camera);
  }

  _recordFramePerf(rawMs) {
    if (rawMs <= 0 || rawMs > 250) return;
    if (this._warmupFrames < 30) {
      this._warmupFrames++;
      return;
    }
    this._easeResolution(rawMs);
    this._frameTimes[this._frameWriteIdx] = rawMs;
    this._frameWriteIdx = (this._frameWriteIdx + 1) % this._frameTimes.length;
    if (this._frameCount < this._frameTimes.length) this._frameCount++;

    if (this._qualityTier === 'high' && this._frameCount === this._frameTimes.length) {
      const trimmedAvg = this._computeTrimmedAvg();
      if (trimmedAvg > 28) {
        this._qualityTier = 'low';
        this._env?.setQualityTier?.('low');
      }
    }
  }

  _computeTrimmedAvg() {
    const n = this._frameCount;
    if (n === 0) return 0;
    const tmp = this._frameSorted;
    for (let i = 0; i < n; i++) tmp[i] = this._frameTimes[i];
    const slice = tmp.subarray(0, n);
    slice.sort();
    const trimEnd = Math.max(1, Math.floor(n * 0.9));
    let sum = 0;
    for (let i = 0; i < trimEnd; i++) sum += slice[i];
    return sum / trimEnd;
  }

  _getPerfSnapshot() {
    const n = this._frameCount;
    let avgMs = 0, p95Ms = 0, worstMs = 0;
    if (n > 0) {
      const tmp = this._frameSorted;
      for (let i = 0; i < n; i++) tmp[i] = this._frameTimes[i];
      const slice = tmp.subarray(0, n);
      slice.sort();
      let sum = 0;
      for (let i = 0; i < n; i++) sum += slice[i];
      avgMs = sum / n;
      p95Ms = slice[Math.min(n - 1, Math.floor(n * 0.95))];
      worstMs = slice[n - 1];
    }
    const info = this.renderer?.info;
    return {
      firstFrameMs: this._firstFrameMs,
      allTexturesMs: this._allTexturesMs,
      qualityTier: this._qualityTier,
      samples: n,
      avgFrameMs: Number(avgMs.toFixed(2)),
      avgFPS: avgMs > 0 ? Number((1000 / avgMs).toFixed(1)) : 0,
      p95FrameMs: Number(p95Ms.toFixed(2)),
      worstFrameMs: Number(worstMs.toFixed(2)),
      calls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      programs: info?.programs?.length ?? 0,
    };
  }

  _publishPerfAttrs() {
    if (!this._perfEnabled) return;
    const s = this._getPerfSnapshot();
    const root = document.documentElement.dataset;
    root.perfFirstFrameMs = String(s.firstFrameMs ?? '');
    root.perfAllTexturesMs = String(s.allTexturesMs ?? '');
    root.perfTier = s.qualityTier;
    root.perfAvgFps = String(s.avgFPS);
    root.perfAvgMs = String(s.avgFrameMs);
    root.perfP95Ms = String(s.p95FrameMs);
    root.perfWorstMs = String(s.worstFrameMs);
    root.perfCalls = String(s.calls);
    root.perfTris = String(s.triangles);
    root.perfGeos = String(s.geometries);
    root.perfTexs = String(s.textures);
    root.perfPrograms = String(s.programs);
    root.perfSamples = String(s.samples);
  }

  debugSetLeaf(i, t) {
    const key = `leaf${i}`;
    if (key in this.state) this.state[key] = Math.max(0, Math.min(1, t));
  }

  _prepTextures() {
    for (const tex of Object.values(this.textures)) {
      if (!tex) continue;
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    this._needsAnisoUpdate = true;
  }

  _applyAnisotropy() {
    if (!this._needsAnisoUpdate) return;
    this._needsAnisoUpdate = false;
    const max = this.renderer.capabilities.getMaxAnisotropy();
    const target = Math.min(8, max);
    for (const tex of Object.values(this.textures)) {
      if (!tex) continue;
      tex.anisotropy = target;
      tex.needsUpdate = true;
    }
  }

  _initRenderer() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(this._targetPixelRatio());
    renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    if (CONFIG.render.toneMapping === 'Neutral' && THREE.NeutralToneMapping !== undefined) {
      renderer.toneMapping = THREE.NeutralToneMapping;
    } else {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    renderer.toneMappingExposure = CONFIG.render.exposure;

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer = renderer;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this._envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    this._applyAnisotropy();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    const bg = new THREE.Color(CONFIG.colors.bg);
    this.scene.background = bg;
    this.scene.fog = new THREE.Fog(bg, 55, 115);

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      this.canvas.clientWidth / (this.canvas.clientHeight || 1),
      CONFIG.camera.near,
      CONFIG.camera.far,
    );

    const readingMinY = (this._H / 2) * Math.abs(Math.cos(CONFIG.rig.readingTiltX))
      + CONFIG.book.T_back * Math.abs(Math.sin(CONFIG.rig.readingTiltX));
    const readingTargetY = readingMinY + 0.5;
    const halfFovTan = Math.tan(CONFIG.camera.fov * 0.5 * DEG);
    const handoffElev = 12 * DEG;
    const handoffDistLand = Math.max(
      (this._H * CONFIG.camera.marginY * 0.5) / halfFovTan,
      (1.35 * CONFIG.book.W * CONFIG.camera.marginXLand * 0.5) / (halfFovTan * (16 / 9)),
    );
    const handoffDistPort = Math.max(
      (this._H * CONFIG.camera.marginY * 0.5) / halfFovTan,
      (1.08 * CONFIG.book.W * CONFIG.camera.marginXPort * 0.5) / (halfFovTan * (390 / 844)),
    );
    this._handoffDistLand = handoffDistLand;
    this._handoffDistPort = handoffDistPort;
    this._handoffTargetY = readingTargetY;

    this._deskPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.2, 8.8, 17.5),
      new THREE.Vector3(-5.3, 8.0, 15.8),
      new THREE.Vector3(-2.4, 5.4, 10.6),
      new THREE.Vector3(-0.8, 4.1, 9.6),
      new THREE.Vector3(0, readingTargetY + handoffDistLand * Math.sin(handoffElev), handoffDistLand * Math.cos(handoffElev)),
    ], false, 'centripetal', 0.5);

    this._deskTgtCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.4, 1.0, -2.0),
      new THREE.Vector3(0.3, 0.95, -1.6),
      new THREE.Vector3(0.0, 0.95, -0.5),
      new THREE.Vector3(0.0, 2.35, 0.0),
      new THREE.Vector3(0.0, readingTargetY, 0.0),
    ], false, 'centripetal', 0.5);

    this._portPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 13.0, 24.6),
      new THREE.Vector3(-0.3, 11.4, 21.8),
      new THREE.Vector3(-0.3, 7.6, 15.8),
      new THREE.Vector3(-0.2, 5.1, 12.6),
      new THREE.Vector3(0, readingTargetY + handoffDistPort * Math.sin(handoffElev), handoffDistPort * Math.cos(handoffElev)),
    ], false, 'centripetal', 0.5);

    this._portTgtCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -3.8, -2.2),
      new THREE.Vector3(0.0, -1.8, -1.8),
      new THREE.Vector3(0.0, 0.5, -0.5),
      new THREE.Vector3(0.0, 2.35, 0.0),
      new THREE.Vector3(0.0, readingTargetY, 0.0),
    ], false, 'centripetal', 0.5);

    this._fovKeys = [0, 0.28, 0.67, 0.86, 1.0];
    this._deskFovs = [42, 41, 38, 36, CONFIG.camera.fov];
    this._portFovs = [62, 56, 46, 39, CONFIG.camera.fov];
  }

  _buildBook() {
    const { W, T_back, stackGap, segments } = CONFIG.book;
    const H = this._H;
    const N = 2;
    this._leafCount = N;

    this.rig = new THREE.Group();
    this.rig.rotation.order = 'YXZ';
    this.rig.rotation.x = -Math.PI / 2;
    this.scene.add(this.rig);

    this.book = new THREE.Group();
    this.rig.add(this.book);

    const faceKeys = [
      ['coverFront', 'page1'],
      ['page2', 'page3'],
    ];

    this.leaves = [];
    this._leafGeometries = [];
    this._leafMaterials = [];

    const xThresh = 0.14 * W;

    for (let i = 0; i < N; i++) {
      const group = new THREE.Group();
      group.position.set(0, 0, (N - i) * stackGap);

      const geom = new THREE.PlaneGeometry(W, H, segments.x, segments.y);
      geom.translate(W / 2, 0, 0);
      this._leafGeometries.push(geom);

      const posArr = geom.attributes.position.array;
      const origPos = new Float32Array(posArr.length);
      origPos.set(posArr);

      const vCount = geom.attributes.position.count;
      const colorArr = new Float32Array(vCount * 3);
      for (let v = 0; v < vCount; v++) {
        const vx = geom.attributes.position.getX(v);
        const t = Math.max(0, Math.min(1, vx / xThresh));
        const s = t * t * (3 - 2 * t);
        const lum = 0.56 + (1.0 - 0.56) * s;
        colorArr[v * 3]     = lum;
        colorArr[v * 3 + 1] = lum;
        colorArr[v * 3 + 2] = lum;
      }
      const colorAttr = new THREE.BufferAttribute(colorArr, 3);
      geom.setAttribute('color', colorAttr);

      const backGeom = new THREE.BufferGeometry();
      backGeom.setIndex(geom.getIndex());
      backGeom.setAttribute('position', geom.attributes.position);
      backGeom.setAttribute('normal', geom.attributes.normal);
      backGeom.setAttribute('color', colorAttr);

      const srcUV = geom.attributes.uv;
      const mirroredUV = new Float32Array(srcUV.array.length);
      for (let u = 0; u < srcUV.count; u++) {
        mirroredUV[u * 2] = 1 - srcUV.getX(u);
        mirroredUV[u * 2 + 1] = srcUV.getY(u);
      }
      backGeom.setAttribute('uv', new THREE.BufferAttribute(mirroredUV, 2));

      const frontTex = this.textures[faceKeys[i][0]];
      const isCoverFront = (i === 0);
      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex || null,
        emissiveMap: frontTex || null,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: isCoverFront ? 0.14 : CONFIG.material.emissiveIntensity,
        roughness: isCoverFront ? 0.92 : CONFIG.material.roughness,
        metalness: 0.0,
        vertexColors: true,
        side: THREE.FrontSide,
        shadowSide: THREE.DoubleSide,
        toneMapped: CONFIG.render.pagesToneMapped,
      });
      this._leafMaterials.push(frontMat);
      this._pageMatMap.set(faceKeys[i][0], frontMat);

      const frontMesh = new THREE.Mesh(geom, frontMat);
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = CONFIG.shadows.pagesReceive;
      frontMesh.frustumCulled = false;
      group.add(frontMesh);

      const backTex = this.textures[faceKeys[i][1]];
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex || null,
        emissiveMap: backTex || null,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: CONFIG.material.emissiveIntensity,
        roughness: CONFIG.material.roughness,
        vertexColors: true,
        side: THREE.BackSide,
        shadowSide: THREE.DoubleSide,
        toneMapped: CONFIG.render.pagesToneMapped,
      });
      this._leafMaterials.push(backMat);
      this._pageMatMap.set(faceKeys[i][1], backMat);

      const backMesh = new THREE.Mesh(backGeom, backMat);
      backMesh.castShadow = true;
      backMesh.receiveShadow = CONFIG.shadows.pagesReceive;
      backMesh.frustumCulled = false;
      group.add(backMesh);

      this.leaves.push({ group, geom, backGeom, origPos, frontMesh, backMesh });
      this.book.add(group);
    }

    this.backCoverGroup = new THREE.Group();
    this.backCoverGroup.rotation.order = 'YXZ';
    this.book.add(this.backCoverGroup);

    const boardGeom = new THREE.BoxGeometry(W, H, T_back);
    boardGeom.translate(W / 2, 0, -T_back / 2);
    this._boardGeom = boardGeom;

    const page4Tex = this.textures.page4 || null;
    const boardInsideMat = new THREE.MeshStandardMaterial({
      map: page4Tex,
      emissiveMap: page4Tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: CONFIG.material.emissiveIntensity,
      roughness: CONFIG.material.roughness,
      toneMapped: CONFIG.render.pagesToneMapped,
      shadowSide: THREE.DoubleSide,
    });
    this._boardInsideMat = boardInsideMat;
    this._pageMatMap.set('page4', boardInsideMat);

    this._boardClosingPlaceholderMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(CONFIG.colors.endpaper),
      roughness: 0.9,
      shadowSide: THREE.DoubleSide,
      toneMapped: CONFIG.render.pagesToneMapped,
    });
    const boardSideMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(CONFIG.colors.boardSides),
      roughness: 0.6,
    });

    const boardMats = [
      boardSideMat,
      boardSideMat,
      boardSideMat,
      boardSideMat,
      boardInsideMat,
      this._boardClosingPlaceholderMat,
    ];
    this._boardMaterials = boardMats;

    this.backCoverMesh = new THREE.Mesh(boardGeom, boardMats);
    this.backCoverMesh.castShadow = true;
    this.backCoverMesh.receiveShadow = true;
    this.backCoverMesh.frustumCulled = false;
    this.backCoverGroup.add(this.backCoverMesh);

    const extraDisposables = [];
    this._bookExtraDisposables = extraDisposables;
    const trackExtra = (obj) => { extraDisposables.push(obj); return obj; };

    const overhang = 0.026;
    const frontBoardT = stackGap;
    const edgeTexFore = trackExtra(createPageBlockEdgeTexture(true));
    const edgeTexHead = trackExtra(createPageBlockEdgeTexture(false));
    const spineTex = trackExtra(createSpineBindingTexture());

    const edgeMatFore = trackExtra(new THREE.MeshStandardMaterial({
      map: edgeTexFore,
      roughness: 0.86,
      metalness: 0.02,
      toneMapped: CONFIG.render.pagesToneMapped,
    }));
    const edgeMatHead = trackExtra(new THREE.MeshStandardMaterial({
      map: edgeTexHead,
      roughness: 0.86,
      metalness: 0.02,
      toneMapped: CONFIG.render.pagesToneMapped,
    }));
    const pageInnerMat = trackExtra(new THREE.MeshStandardMaterial({
      color: 0xe6dac2,
      roughness: 0.88,
      metalness: 0.02,
    }));
    const boardOverhangMat = trackExtra(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x16111a),
      roughness: 0.56,
      metalness: 0.06,
    }));
    const frontLipMat = trackExtra(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1b0b12),
      roughness: 0.52,
      metalness: 0.05,
    }));
    const crimsonRibMat = trackExtra(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xa80a1f),
      roughness: 0.48,
      metalness: 0.08,
    }));

    const bkSkirtGroup = new THREE.Group();
    const bkSkirtD = T_back - 0.004;
    const bkSkirtZ = -T_back / 2;
    const bkEdgeXGeo = trackExtra(new THREE.BoxGeometry(overhang + 0.01, H + overhang * 2, bkSkirtD));
    const bkEdgeYGeo = trackExtra(new THREE.BoxGeometry(W + overhang, overhang + 0.01, bkSkirtD));
    const bkX = new THREE.Mesh(bkEdgeXGeo, boardOverhangMat);
    bkX.position.set(W + overhang / 2 - 0.005, 0, bkSkirtZ);
    bkX.castShadow = true; bkX.receiveShadow = true;
    const bkYTop = new THREE.Mesh(bkEdgeYGeo, boardOverhangMat);
    bkYTop.position.set(W / 2 + overhang / 2, H / 2 + overhang / 2 - 0.005, bkSkirtZ);
    bkYTop.castShadow = true; bkYTop.receiveShadow = true;
    const bkYBot = new THREE.Mesh(bkEdgeYGeo, boardOverhangMat);
    bkYBot.position.set(W / 2 + overhang / 2, -(H / 2 + overhang / 2 - 0.005), bkSkirtZ);
    bkYBot.castShadow = true; bkYBot.receiveShadow = true;
    bkSkirtGroup.add(bkX, bkYTop, bkYBot);
    this.backCoverGroup.add(bkSkirtGroup);

    const fLipGroup = new THREE.Group();
    const fLipXGeo = trackExtra(new THREE.BoxGeometry(overhang + 0.014, H + overhang * 2, frontBoardT));
    const fLipYGeo = trackExtra(new THREE.BoxGeometry(W + overhang, overhang + 0.014, frontBoardT));
    const fLipZ = -frontBoardT / 2 - 0.001;
    const fLipX = new THREE.Mesh(fLipXGeo, frontLipMat);
    fLipX.position.set(W + overhang / 2 - 0.007, 0, fLipZ);
    const fLipTop = new THREE.Mesh(fLipYGeo, frontLipMat);
    fLipTop.position.set(W / 2 + overhang / 2, H / 2 + overhang / 2 - 0.007, fLipZ);
    const fLipBot = new THREE.Mesh(fLipYGeo, frontLipMat);
    fLipBot.position.set(W / 2 + overhang / 2, -(H / 2 + overhang / 2 - 0.007), fLipZ);
    fLipGroup.add(fLipX, fLipTop, fLipBot);
    this.leaves[0].group.add(fLipGroup);
    this._frontCoverLip = fLipGroup;

    const rBlockH = Math.max(0.012, (N - 1) * stackGap - 0.002);
    const stripThick = 0.032;
    const rForeGeo = trackExtra(new THREE.BoxGeometry(stripThick, H - 0.014, rBlockH));
    rForeGeo.translate(-stripThick / 2, 0, rBlockH / 2);
    const rHeadGeo = trackExtra(new THREE.BoxGeometry(W - 0.03, stripThick, rBlockH));
    rHeadGeo.translate((W - 0.03) / 2, 0, rBlockH / 2);
    const foreMats = [edgeMatFore, pageInnerMat, pageInnerMat, pageInnerMat, pageInnerMat, pageInnerMat];
    const headMats = [pageInnerMat, pageInnerMat, edgeMatHead, edgeMatHead, pageInnerMat, pageInnerMat];

    const rightBlock = new THREE.Group();
    const rFore = new THREE.Mesh(rForeGeo, foreMats);
    rFore.position.set(W - 0.006, 0, 0.001);
    rFore.castShadow = true; rFore.receiveShadow = true;
    const rTop = new THREE.Mesh(rHeadGeo, headMats);
    rTop.position.set(0.01, H / 2 - 0.006 - stripThick / 2, 0.001);
    rTop.castShadow = true; rTop.receiveShadow = true;
    const rBot = new THREE.Mesh(rHeadGeo, headMats);
    rBot.position.set(0.01, -(H / 2 - 0.006 - stripThick / 2), 0.001);
    rBot.castShadow = true; rBot.receiveShadow = true;
    rightBlock.add(rFore, rTop, rBot);
    this.book.add(rightBlock);
    this._rightPageBlock = rightBlock;

    const lBlockH = N * stackGap - 0.002;
    const lForeGeo = trackExtra(new THREE.BoxGeometry(stripThick, H - 0.014, lBlockH));
    lForeGeo.translate(stripThick / 2, 0, lBlockH / 2);
    const lHeadGeo = trackExtra(new THREE.BoxGeometry(W - 0.03, stripThick, lBlockH));
    lHeadGeo.translate(-(W - 0.03) / 2, 0, lBlockH / 2);
    const leftForeMats = [pageInnerMat, edgeMatFore, pageInnerMat, pageInnerMat, pageInnerMat, pageInnerMat];
    const leftBlock = new THREE.Group();
    const lFore = new THREE.Mesh(lForeGeo, leftForeMats);
    lFore.position.set(-W + 0.006, 0, 0.001);
    const lTop = new THREE.Mesh(lHeadGeo, headMats);
    lTop.position.set(-0.01, H / 2 - 0.006 - stripThick / 2, 0.001);
    const lBot = new THREE.Mesh(lHeadGeo, headMats);
    lBot.position.set(-0.01, -(H / 2 - 0.006 - stripThick / 2), 0.001);
    leftBlock.add(lFore, lTop, lBot);
    leftBlock.scale.z = 0.001;
    leftBlock.visible = false;
    this.book.add(leftBlock);
    this._leftPageBlock = leftBlock;

    const spineW = 0.115;
    const spineH = H + overhang * 2;
    const spineGeom = new RoundedBoxGeometry(spineW, spineH, T_back + 0.002, 2, 0.022);
    spineGeom.translate(-spineW / 2 + 0.006, 0, -T_back / 2 + 0.001);
    this._spineGeom = spineGeom;

    const spineMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: spineTex,
      roughness: 0.84,
      metalness: 0.0,
    });
    this._spineMat = spineMat;

    this.spineMesh = new THREE.Mesh(spineGeom, spineMat);
    this.spineMesh.castShadow = true;
    this.spineMesh.receiveShadow = true;
    this.spineMesh.frustumCulled = false;
    this.spineMesh.visible = false;
    this.book.add(this.spineMesh);

    const fullSpineD = T_back + N * stackGap + 0.002;
    const fullSpineZ = (N * stackGap - T_back) / 2 + 0.001;
    const closedSpineGeom = trackExtra(new RoundedBoxGeometry(spineW, spineH, fullSpineD, 2, 0.026));
    closedSpineGeom.translate(-spineW / 2 + 0.006, 0, fullSpineZ);
    const spineClosedGroup = new THREE.Group();
    const closedSpineMesh = new THREE.Mesh(closedSpineGeom, spineMat);
    closedSpineMesh.castShadow = true;
    closedSpineMesh.receiveShadow = true;
    spineClosedGroup.add(closedSpineMesh);

    const ribGeom = trackExtra(new THREE.BoxGeometry(0.016, 0.12, fullSpineD - 0.022));
    for (const ry of [0.32 * H, -0.32 * H]) {
      const rib = new THREE.Mesh(ribGeom, crimsonRibMat);
      rib.position.set(-spineW + 0.006, ry, fullSpineZ);
      spineClosedGroup.add(rib);
    }
    this.book.add(spineClosedGroup);
    this._spineWrapGroup = spineClosedGroup;

    const backFullSpineD = (N + 1) * stackGap + T_back + 0.002;
    const backFullSpineZ = backFullSpineD / 2 + 0.001;
    const backSpineGeom = trackExtra(new RoundedBoxGeometry(spineW, spineH, backFullSpineD, 2, 0.026));
    backSpineGeom.translate(spineW / 2 - 0.006, 0, backFullSpineZ);
    const backSpineClosedGroup = new THREE.Group();
    const backClosedMesh = new THREE.Mesh(backSpineGeom, spineMat);
    backClosedMesh.castShadow = true;
    backClosedMesh.receiveShadow = true;
    backSpineClosedGroup.add(backClosedMesh);
    const backRibGeom = trackExtra(new THREE.BoxGeometry(0.016, 0.12, backFullSpineD - 0.022));
    for (const ry of [0.32 * H, -0.32 * H]) {
      const rib = new THREE.Mesh(backRibGeom, crimsonRibMat);
      rib.position.set(spineW - 0.006, ry, backFullSpineZ);
      backSpineClosedGroup.add(rib);
    }
    backSpineClosedGroup.visible = false;
    this.book.add(backSpineClosedGroup);
    this._backSpineWrapGroup = backSpineClosedGroup;

    const seamGeo = trackExtra(new THREE.BoxGeometry(0.014, H - 0.06, 0.018));
    const seamMat = trackExtra(new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff1e38),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));
    const seamMesh = new THREE.Mesh(seamGeo, seamMat);
    seamMesh.position.set(W - 0.004, 0, (N - 0.4) * stackGap);
    seamMesh.visible = false;
    this.book.add(seamMesh);
    this._foreEdgeSeam = seamMesh;
    this._foreEdgeSeamMat = seamMat;

    const emberCount = this._mobile ? 22 : 42;
    const eCanvas = document.createElement('canvas');
    eCanvas.width = 24; eCanvas.height = 24;
    const eCtx = eCanvas.getContext('2d');
    eCtx.fillStyle = '#ffffff';
    eCtx.beginPath();
    eCtx.moveTo(12, 2); eCtx.lineTo(22, 12); eCtx.lineTo(12, 22); eCtx.lineTo(2, 12);
    eCtx.closePath();
    eCtx.fill();
    const emberTex = trackExtra(new THREE.CanvasTexture(eCanvas));
    const emberGeo = trackExtra(new THREE.BufferGeometry());
    const emberPos = new Float32Array(emberCount * 3);
    const emberCol = new Float32Array(emberCount * 3);
    const emberMeta = [];
    const ePal = [
      new THREE.Color(0xff2342),
      new THREE.Color(0xe0112b),
      new THREE.Color(0xf6efe0),
      new THREE.Color(0xff4a60),
    ];
    let eSeed = 9027;
    const eRand = () => { eSeed = (eSeed * 1664525 + 1013904223) >>> 0; return eSeed / 4294967296; };
    for (let i = 0; i < emberCount; i++) {
      const a = (i / emberCount) * Math.PI * 2 + eRand() * 0.4;
      const rad = 2.05 + eRand() * 1.55;
      const hOff = eRand() * 1.95;
      const spd = 0.28 + eRand() * 0.55;
      emberMeta.push({ a, rad, hOff, spd, phase: eRand() * Math.PI * 2, lift: 0.65 + eRand() * 1.35 });
      const pc = ePal[i % ePal.length];
      emberMeta[i].color = pc;
      emberCol[i * 3] = pc.r; emberCol[i * 3 + 1] = pc.g; emberCol[i * 3 + 2] = pc.b;
      emberPos[i * 3] = Math.cos(a) * rad;
      emberPos[i * 3 + 1] = 0.12 + hOff * 0.3;
      emberPos[i * 3 + 2] = Math.sin(a) * rad;
    }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    emberGeo.setAttribute('color', new THREE.BufferAttribute(emberCol, 3));
    const emberMat = trackExtra(new THREE.PointsMaterial({
      map: emberTex,
      size: 0.165,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexColors: true,
      toneMapped: false,
    }));
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    emberPoints.frustumCulled = false;
    emberPoints.visible = false;
    this.scene.add(emberPoints);
    this._bookEmbers = { points: emberPoints, geo: emberGeo, mat: emberMat, meta: emberMeta, count: emberCount };

    const stapleW = 0.02;
    const stapleH = 0.16;
    const stapleD = 0.006;
    const stapleGeom = new THREE.BoxGeometry(stapleW, stapleH, stapleD);
    this._stapleGeom = stapleGeom;

    const stapleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xd2d6de),
      metalness: 0.85,
      roughness: 0.25,
      envMap: this._envRT ? this._envRT.texture : null,
      envMapIntensity: 1.1,
    });
    this._stapleMat = stapleMat;

    const staple1 = new THREE.Mesh(stapleGeom, stapleMat);
    staple1.position.set(0, 0.26 * H, 0.001);
    staple1.castShadow = true;
    staple1.receiveShadow = true;
    this.book.add(staple1);

    const staple2 = new THREE.Mesh(stapleGeom, stapleMat);
    staple2.position.set(0, -0.26 * H, 0.001);
    staple2.castShadow = true;
    staple2.receiveShadow = true;
    this.book.add(staple2);

    this._staples = [staple1, staple2];
  }

  _initLastPage() {
    const lp = createLastPageTexture({ renderer: this.renderer });
    this._lastPageHandle = lp;

    const closingMat = new THREE.MeshStandardMaterial({
      map: lp.texture,
      emissiveMap: lp.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.14,
      roughness: 0.92,
      metalness: 0.0,
      toneMapped: CONFIG.render.pagesToneMapped,
      shadowSide: THREE.DoubleSide,
    });
    this._lastPageMat = closingMat;

    if (this._boardClosingPlaceholderMat) this._boardClosingPlaceholderMat.dispose();
    this._boardMaterials[5] = closingMat;
    this.backCoverMesh.material = this._boardMaterials;

    const { W, T_back } = CONFIG.book;
    const H = this._H;
    const portalGroup = new THREE.Group();
    portalGroup.position.set(W, 0, -T_back - 0.004);
    portalGroup.rotation.y = Math.PI;
    portalGroup.visible = false;
    this.backCoverGroup.add(portalGroup);

    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uPortal: { value: 0 },
        uTime: { value: 0 },
        uReduced: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uPortal;
        uniform float uTime;
        uniform float uReduced;
        varying vec2 vUv;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          p.x *= 1.15;
          float t = (uReduced > 0.5) ? 0.0 : uTime;
          // Octagonal Chebyshev distance matching coverFront & lastPage portal rift
          float dOct = max(max(abs(p.x), abs(p.y)), (abs(p.x) + abs(p.y)) * 0.7071);
          float ang = atan(p.y, p.x);

          float ring1 = smoothstep(0.08, 0.0, abs(dOct - (0.78 + sin(t * 2.4) * 0.025)));
          float ring2 = smoothstep(0.06, 0.0, abs(dOct - (0.64 - fract(t * 0.25) * 0.09)));
          float sectors = smoothstep(0.3, 0.85, sin(ang * 8.0 - t * 1.4) * 0.5 + 0.5);
          float edgeFade = smoothstep(0.99, 0.72, dOct);
          // Leave inner headline plate 100% crisp & unobstructed by the animated rings
          float innerClear = smoothstep(0.56, 0.68, dOct);
          // Soft dark vignette fade inside the middle rect so letters stay sharp
          float textBoxX = smoothstep(0.68, 0.82, abs(p.x));
          float textBoxY = smoothstep(0.46, 0.62, abs(p.y));
          float outsideText = max(textBoxX, textBoxY);

          vec3 crimson = vec3(0.95, 0.07, 0.20);
          vec3 ivory = vec3(0.98, 0.94, 0.86);
          vec3 cyan = vec3(0.0, 0.88, 1.0);

          vec3 col = crimson * (ring1 * 0.95 + ring2 * 0.55) + ivory * ring2 * 0.35 + cyan * sectors * ring1 * 0.28;
          float alpha = clamp((ring1 * 0.60 + ring2 * 0.42) * edgeFade * innerClear * outsideText * uPortal, 0.0, 0.64);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const portalGeo = new THREE.PlaneGeometry(W * 0.86, H * 0.33);
    const portalMesh = new THREE.Mesh(portalGeo, portalMat);
    portalMesh.position.set(W * 0.5, H * 0.23, 0.004);
    portalGroup.add(portalMesh);

    const brkMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff2342),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const brkHGeo = new THREE.BoxGeometry(0.42, 0.042, 0.016);
    const brkVGeo = new THREE.BoxGeometry(0.042, 0.42, 0.016);
    for (const [sx, sy] of [[0, 1], [1, 1], [0, -1], [1, -1]]) {
      const bx = sx === 0 ? 0.02 : W - 0.02;
      const by = sy * (H / 2 - 0.02);
      const bh = new THREE.Mesh(brkHGeo, brkMat);
      bh.position.set(bx + (sx === 0 ? 0.20 : -0.20), by, 0.006);
      const bv = new THREE.Mesh(brkVGeo, brkMat);
      bv.position.set(bx, by + (sy > 0 ? -0.20 : 0.20), 0.006);
      portalGroup.add(bh, bv);
    }
    this._portalPrep = { group: portalGroup, mat: portalMat, brkMat, geos: [portalGeo, brkHGeo, brkVGeo] };
  }

  _initLights() {
    const { lights } = CONFIG;

    this.keyLight = new THREE.DirectionalLight(lights.keyColor, lights.keyIntensity);
    this.keyLight.position.set(2, 8, 5);
    this.keyLight.castShadow = true;

    const mapSize = this._mobile ? CONFIG.shadows.mapSizeMobile : CONFIG.shadows.mapSize;
    this.keyLight.shadow.mapSize.set(mapSize, mapSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 25;
    const hSpan = 5;
    this.keyLight.shadow.camera.left = -hSpan;
    this.keyLight.shadow.camera.right = hSpan;
    this.keyLight.shadow.camera.top = hSpan;
    this.keyLight.shadow.camera.bottom = -hSpan;
    this.keyLight.shadow.bias = CONFIG.shadows.bias;
    this.keyLight.shadow.normalBias = CONFIG.shadows.normalBias;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(
      lights.hemiSkyColor, lights.hemiGroundColor, lights.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.rimCyan = new THREE.PointLight(lights.rimCyanColor, lights.rimCyanIntensity, 0, 2);
    this.rimCyan.position.set(...lights.rimCyanPos);
    this.rimCyan.castShadow = false;
    this.scene.add(this.rimCyan);

    this.rimMagenta = new THREE.PointLight(lights.rimMagentaColor, lights.rimMagentaIntensity, 0, 2);
    this.rimMagenta.position.set(...lights.rimMagentaPos);
    this.rimMagenta.castShadow = false;
    this.scene.add(this.rimMagenta);

    this.bookGlowLight = new THREE.PointLight(0xff1e38, 0, 18, 1.25);
    this.bookGlowLight.position.set(0, 1.45, -0.35);
    this.bookGlowLight.castShadow = false;
    this.scene.add(this.bookGlowLight);
  }

  _initEnvironment() {
    this._env = createEnvironment({
      scene: this.scene,
      camera: this.camera,
      renderer: this.renderer,
      config: CONFIG,
      isMobile: this._mobile,
    });
    this.env = this._env;
    this._burst = createBurst(this.scene, this.rig);
  }

  _initParallax() {
    if (this._hasFinePointer && !this._reducedMotion) {
      this._onPointerMove = (e) => {
        if (this._disposed || this._reducedMotion) return;
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        this._targetParallaxAzim = nx * (1.4 * DEG);
        this._targetParallaxElev = -ny * (0.7 * DEG);
      };
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    }
  }

  _initHotspots() {
    const ray = new THREE.Raycaster();
    const point = new THREE.Vector2();
    const targets = [...this._env.hits, ...this.leaves.map((leaf) => leaf.frontMesh), this.backCoverMesh];
    const pick = (event) => {
      if (this.state.openAmt > 0.02 && this.state.closeAmt < 0.98) return null;
      point.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / this.canvas.clientHeight) * 2);
      ray.setFromCamera(point, this.camera);
      const first = ray.intersectObjects(targets, false)[0];
      return first ? first.object.userData.hotspot || null : null;
    };
    this._onHotspotMove = (event) => {
      if (event.pointerType === 'touch') return;
      const key = pick(event);
      this._env.setHover(key);
      this.canvas.style.cursor = key ? 'pointer' : '';
    };
    this._onHotspotClick = (event) => {
      const key = pick(event);
      if (key) this.activate(key);
    };
    this._onHotspotLeave = () => this._env.setHover(null);
    this.canvas.addEventListener('pointermove', this._onHotspotMove, { passive: true });
    this.canvas.addEventListener('pointerleave', this._onHotspotLeave);
    this.canvas.addEventListener('click', this._onHotspotClick);
  }

  setHover(key) {
    this._env?.setHover(key);
  }

  activate(key) {
    if (!this._env) return;
    const on = this._env.activate(key);
    this._onEvent(key, on);
  }

  _initScroll() {
    const reduced = this._reducedMotion;

    this.lenis = new Lenis({
      lerp: CONFIG.scroll.lerp,
      smoothWheel: reduced ? false : true,
      autoRaf: false,
    });

    this.lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);

    const tl = gsap.timeline({
      paused: true,
      defaults: { ease: 'power2.inOut' },
    });
    this._tl = tl;

    const st = this.state;
    const stages = CONFIG.stages;
    const rig = CONFIG.rig;

    tl.to(st, { introT: 1.0, duration: 0.30, ease: (t) => 0.45 * t + 0.55 * Math.sin(t * Math.PI / 2) }, 0.00);

    tl.to(st, { crimsonAmt: 0.48, duration: 0.08, ease: 'sine.inOut' }, 0.11);
    tl.to(st, { signalAmt: 0.42,  duration: 0.08, ease: 'sine.inOut' }, 0.12);
    tl.to(st, { tremorAmt: 0.8,   duration: 0.04, ease: 'power2.in' },  0.13);
    tl.to(st, { tremorAmt: 0.0,   duration: 0.04, ease: 'power2.out' }, 0.18);
    tl.to(st, { awakeAmt: 0.35,   duration: 0.07, ease: 'sine.inOut' }, 0.13);

    tl.to(st, { rigTiltX: -1.38, rigLift: 0.10, duration: 0.055, ease: 'sine.in' }, 0.145);
    tl.to(st, { rigLift: 0.58,    duration: 0.070, ease: 'sine.out' },   0.200);
    tl.to(st, { rigTiltX: -0.23,  duration: 0.070, ease: 'sine.inOut' }, 0.200);
    tl.to(st, { rigYaw: 0.13,     duration: 0.050, ease: 'sine.inOut' }, 0.200);
    tl.to(st, { rigRollZ: 0.024,  duration: 0.050, ease: 'sine.inOut' }, 0.200);
    tl.to(st, { awakeAmt: 1.0,    duration: 0.070, ease: 'power2.out' }, 0.200);
    tl.to(st, { crimsonAmt: 1.0,  duration: 0.060, ease: 'power2.out' }, 0.195);
    tl.to(st, { signalAmt: 0.85,  duration: 0.060, ease: 'power2.out' }, 0.195);
    tl.to(st, { burstSpread: 1,   duration: 0.160, ease: 'sine.out' },   0.150);
    tl.to(st, { burstAmt: 1,      duration: 0.045, ease: 'sine.inOut' }, 0.155);
    tl.to(st, { burstAmt: 0,      duration: 0.060, ease: 'sine.inOut' }, 0.245);
    tl.set(st, { burstSpread: 0 }, 0.500);

    tl.to(st, { rigYaw: 0.0, rigRollZ: 0.0, duration: 0.050, ease: 'sine.inOut' }, 0.250);
    tl.to(st, { rigLift: 0.50, rigTiltX: rig.readingTiltX, duration: 0.030, ease: 'sine.inOut' }, 0.270);
    tl.to(st, { awakeAmt: 0.65,   duration: 0.040, ease: 'sine.inOut' }, 0.270);
    tl.to(st, { crimsonAmt: 0.10, duration: 0.090, ease: 'sine.inOut' }, 0.285);
    tl.to(st, { signalAmt: 0.0,   duration: 0.080, ease: 'sine.inOut' }, 0.285);
    tl.to(st, { crimsonAmt: 0.72, duration: 0.110, ease: 'sine.inOut' }, 0.785);
    tl.to(st, { signalAmt: 0.55,  duration: 0.110, ease: 'sine.inOut' }, 0.785);

    const TURN = 0.09;
    const pull = (from, amount) => {
      tl.to(st, { landDistMul: amount, duration: TURN * 0.62, ease: 'sine.inOut' }, from - 0.012);
      tl.to(st, { landDistMul: 1.0, duration: TURN * 0.62, ease: 'sine.inOut' }, from - 0.012 + TURN * 0.62);
    };

    const PULL = 1.3;
    const s1 = stages[1];
    tl.to(st, { leaf0: 1, openAmt: 1, duration: TURN, ease: 'sine.inOut' }, s1.from);
    tl.to(st, { landFocusX: 0, landSpanPages: 2.15, duration: TURN, ease: 'sine.inOut' }, s1.from);
    tl.to(st, { camElevation: 8 * DEG, duration: TURN, ease: 'sine.inOut' }, s1.from);
    tl.to(st, { portFocusX: -0.50, portSpanPages: 1.02, duration: TURN, ease: 'sine.inOut' }, s1.from);
    tl.to(st, { camAzimuth: 1.4 * DEG, duration: s1.to - s1.from - TURN - 0.014, ease: 'sine.inOut' }, s1.from + TURN);
    tl.to(st, { portFocusX: 0.50, duration: 0.036, ease: 'sine.inOut' }, s1.from + TURN + 0.050);

    pull(s1.from + 0.012, PULL);

    const s2 = stages[2];
    pull(s2.from, PULL);
    tl.to(st, { leaf1: 1, duration: TURN, ease: 'sine.inOut' }, s2.from);
    tl.to(st, { camAzimuth: 0.0, landSpanPages: 2.12, duration: TURN, ease: 'sine.inOut' }, s2.from);
    tl.to(st, { portFocusX: -0.50, duration: TURN, ease: 'sine.inOut' }, s2.from);
    tl.to(st, { camAzimuth: -1.4 * DEG, duration: s2.to - s2.from - TURN, ease: 'sine.inOut' }, s2.from + TURN);
    tl.to(st, { portFocusX: 0.50, duration: 0.036, ease: 'sine.inOut' }, s2.from + TURN + 0.050);

    const s3 = stages[3];
    pull(s3.from + 0.02, PULL);
    tl.to(st, { closeAmt: 1, duration: 0.115, ease: 'sine.inOut' }, s3.from + 0.01);
    tl.to(st, { burstSpread: 1, duration: 0.110, ease: 'sine.out' }, s3.from + 0.050);
    tl.to(st, { burstAmt: 0.85, duration: 0.040, ease: 'sine.inOut' }, s3.from + 0.050);
    tl.to(st, { burstAmt: 0, duration: 0.050, ease: 'sine.inOut' }, s3.from + 0.105);
    tl.to(st, { portalAmt: 1.0, duration: 0.080, ease: 'sine.inOut' }, s3.from + 0.075);
    tl.to(st, { landFocusX: 0.0, landSpanPages: 1.24, camElevation: 5 * DEG, camAzimuth: 0, duration: 0.115, ease: 'sine.inOut' }, s3.from + 0.01);
    tl.to(st, { portFocusX: 0.0, portSpanPages: 1.04, duration: 0.115, ease: 'sine.inOut' }, s3.from + 0.01);

    tl.to({}, { duration: 1.0 - s3.to }, s3.to);

    this._scrollTrigger = ScrollTrigger.create({
      trigger: this.scrollTrack,
      start: 'top top',
      end: 'bottom bottom',
      scrub: reduced ? CONFIG.scroll.scrubReduced : CONFIG.scroll.scrub,
      animation: tl,
    });

    this._tickerFn = (time, deltaTime) => {
      if (this._disposed) return;
      this.lenis.raf(time * 1000);
      const rawDt = deltaTime / 1000;
      this._tick(Math.min(rawDt, 0.05), deltaTime);
    };
    gsap.ticker.add(this._tickerFn);
  }

  _initResize() {
    this._lastW = 0;
    this._lastH = 0;
    this._canvasRect = this.canvas.getBoundingClientRect();

    this._onWindowResize = () => {
      if (this._disposed) return;
      this._canvasRect = this.canvas.getBoundingClientRect();
      if (this._mobile && window.innerWidth === this._windowW) return;
      this._windowW = window.innerWidth;
      ScrollTrigger.refresh();
    };
    this._windowW = window.innerWidth;
    window.addEventListener('resize', this._onWindowResize, { passive: true });

    this._resizeObserver = new ResizeObserver((entries) => {
      if (this._disposed) return;
      this._canvasRect = this.canvas.getBoundingClientRect();
      for (const entry of entries) {
        const rect = entry.contentRect;
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (w === this._lastW && h === this._lastH) return;
        this._lastW = w;
        this._lastH = h;
        this.renderer.setSize(w, h, false);
        this.renderer.setPixelRatio(this._targetPixelRatio());
        this.camera.aspect = w / (h || 1);
        this.camera.updateProjectionMatrix();
        if (this._env) this._env.resize(w, h, this.camera.aspect);
        if (this._firstFrameRecorded) this.renderer.render(this.scene, this.camera);
      }
    });
    this._resizeObserver.observe(this.canvas);
  }

  _initContextHandlers() {
    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextTimer = setTimeout(() => {
        if (!this._disposed) this._onFail();
      }, 3000);
    };
    this._onContextRestored = () => {
      clearTimeout(this._contextTimer);
      if (this._disposed) return;
      this.renderer.setPixelRatio(this._targetPixelRatio());
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored);
  }

  _tick(dt, rawMs = dt * 1000) {
    const st = this.state;
    const { W, T_back, stackGap } = CONFIG.book;
    const H = this._H;
    const N = this._leafCount || 2;
    const now = performance.now() * 0.001;

    const p = this._tl.progress();

    const liftFactor = smoothstepRange(0.25, 0.50, st.rigLift);
    const idleBob = this._reducedMotion ? 0 : Math.sin(now * 1.2) * 0.012 * liftFactor;
    const idleSway = this._reducedMotion ? 0 : Math.sin(now * 0.7) * 0.004 * liftFactor;

    const trem = this._reducedMotion ? 0 : st.tremorAmt;
    const tremX = trem * Math.sin(now * 17) * 0.012;
    const tremZ = trem * Math.cos(now * 14) * 0.009;
    const tremRoll = trem * Math.sin(now * 12) * 0.01;

    const rx = st.rigTiltX;
    const rz = st.rigRollZ + tremRoll;
    this.rig.rotation.x = rx;
    this.rig.rotation.y = st.rigYaw + idleSway;
    this.rig.rotation.z = rz;

    const minY = (H / 2) * Math.abs(Math.cos(rx))
      + T_back * Math.abs(Math.sin(rx))
      + (W / 2) * Math.abs(Math.sin(rz));
    this.rig.position.x = tremX;
    this._rigBaseY = Math.max(minY, st.rigLift + minY);
    this.rig.position.y = this._rigBaseY + idleBob;
    this.rig.position.z = tremZ;

    if (!this._liftBurstFired && this._lastP < 0.205 && p >= 0.205) {
      this._liftBurstFired = true;
      this._onEvent('lift');
    } else if (p < 0.17) {
      this._liftBurstFired = false;
    }
    if (Math.abs(p - this._lastP) > 1e-4) this._env?.setHover(null);
    this._lastP = p;
    const focus = smoothstep(st.openAmt) * (1 - smoothstep(st.closeAmt));

    this.book.position.x = -(W / 2) * (1 - smoothstep(st.openAmt)) + (W / 2) * smoothstep(st.closeAmt);

    if (this.backCoverGroup) {
      const c = Math.max(0, Math.min(1, st.closeAmt));
      this.backCoverGroup.rotation.y = -Math.PI * c;
      const zClosed = (N + 1) * stackGap;
      this.backCoverGroup.position.z = lerp(0, zClosed, smoothstep(c)) + 0.07 * Math.sin(Math.PI * c);
    }

    const cAmt = Math.max(0, Math.min(1, st.crimsonAmt));
    const coverMat = this._pageMatMap.get('coverFront');
    if (coverMat) {
      this._tmpColor.lerpColors(this._coverEmissiveBase, this._coverEmissiveAwake, cAmt * 0.42);
      coverMat.emissive.copy(this._tmpColor);
      coverMat.emissiveIntensity = 0.14 + cAmt * 0.06;
    }

    if (this.bookGlowLight) {
      const glowPulse = this._reducedMotion ? 1.0 : (0.92 + 0.08 * Math.sin(now * 4.8));
      const glowBoost = Math.max(cAmt, this._turnEnergy * 0.50) * (1 - focus * 0.8);
      this.bookGlowLight.position.set(
        this.rig.position.x * 0.4,
        Math.min(2.25, this.rig.position.y * 0.48 + 0.65),
        -0.18,
      );
      this.bookGlowLight.intensity = glowBoost * 22.0 * glowPulse;
      this._tmpColor.lerpColors(this._bookGlowBaseColor, this._bookGlowPortalColor, st.portalAmt * 0.65);
      this.bookGlowLight.color.copy(this._tmpColor);
    }

    if (this._portalPrep) {
      const pAmt = smoothstepRange(0.08, 0.92, st.portalAmt);
      this._portalPrep.group.visible = pAmt > 0.02;
      if (this._portalPrep.group.visible) {
        this._portalPrep.mat.uniforms.uPortal.value = pAmt;
        this._portalPrep.mat.uniforms.uTime.value = now;
        this._portalPrep.mat.uniforms.uReduced.value = this._reducedMotion ? 1.0 : 0.0;
        const brkPulse = this._reducedMotion ? 1.0 : (0.85 + 0.15 * Math.sin(now * 3.8));
        this._portalPrep.brkMat.opacity = pAmt * 0.78 * brkPulse;
      }
    }
    if (this.rimCyan) {
      this.rimCyan.intensity = CONFIG.lights.rimCyanIntensity * (1 - cAmt * 0.22) * (1 - focus * 0.62);
    }
    if (this.rimMagenta) {
      this._tmpColor.lerpColors(this._rimMagentaBaseColor, this._rimMagentaWarmColor, cAmt * 0.72);
      this.rimMagenta.color.copy(this._tmpColor);
      this.rimMagenta.intensity = CONFIG.lights.rimMagentaIntensity * (1 + cAmt * 0.28) * (1 - focus * 0.62);
    }
    if (this._foreEdgeSeam && this._foreEdgeSeamMat) {
      const seamAlpha = (st.leaf0 < 0.025) ? smoothstepRange(0.08, 0.75, cAmt) * 0.85 : 0;
      const seamPulse = this._reducedMotion ? 1.0 : (0.85 + 0.15 * Math.sin(now * 9.0));
      this._foreEdgeSeam.visible = seamAlpha > 0.02;
      this._foreEdgeSeamMat.opacity = seamAlpha * seamPulse;
    }
    if (this._bookEmbers) {
      const { points, geo, mat, meta, count } = this._bookEmbers;
      const eVis = smoothstepRange(0.08, 0.45, cAmt) * (1 - focus);
      points.visible = eVis > 0.02;
      if (points.visible) {
        mat.opacity = Math.min(0.85, eVis * 0.82);
        const posArr = geo.attributes.position.array;
        const colArr = geo.attributes.color.array;
        const baseY = this.rig.position.y - 0.10;
        const tAnim = this._reducedMotion ? 0 : now;
        for (let i = 0; i < count; i++) {
          const m = meta[i];
          const ang = m.a + tAnim * m.spd * 0.35;
          const rMul = 0.85 + 0.34 * cAmt + (this._reducedMotion ? 0 : Math.sin(tAnim * 1.4 + m.phase) * 0.08);
          const yCycle = ((m.hOff + tAnim * 0.38 * m.spd) % 2.4);
          posArr[i * 3] = Math.cos(ang) * m.rad * rMul;
          posArr[i * 3 + 1] = Math.max(0.18, baseY * 0.45 + yCycle * m.lift * (0.55 + 0.45 * cAmt));
          posArr[i * 3 + 2] = Math.sin(ang) * m.rad * rMul * 0.82;
          const fade = Math.sin((yCycle / 2.4) * Math.PI);
          colArr[i * 3] = m.color.r * fade;
          colArr[i * 3 + 1] = m.color.g * fade;
          colArr[i * 3 + 2] = m.color.b * fade;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      }
    }

    if (this._frontCoverLip) {
      const lipScale = 1 - smoothstepRange(0.0, 0.032, st.leaf0);
      this._frontCoverLip.visible = lipScale > 0.04;
      this._frontCoverLip.scale.z = Math.max(0.001, lipScale);
    }
    if (this._spineWrapGroup || this._backSpineWrapGroup) {
      const isFrontClosed = st.leaf0 <= 0.012 && st.closeAmt <= 0.01;
      const isBackClosed = st.closeAmt >= 0.985;
      if (this._spineWrapGroup) this._spineWrapGroup.visible = isFrontClosed;
      if (this._backSpineWrapGroup) this._backSpineWrapGroup.visible = isBackClosed;
      if (this.spineMesh) this.spineMesh.visible = !isFrontClosed && !isBackClosed;
      if (this._staples) {
        for (const sp of this._staples) sp.visible = !isBackClosed;
      }
    }
    if (this._rightPageBlock) {
      const rCount = (st.closeAmt > 0.02)
        ? 0
        : Math.max(0, 1 - smoothstepRange(0.02, 0.42, st.leaf1));
      this._rightPageBlock.visible = rCount > 0.05;
      this._rightPageBlock.scale.z = Math.max(0.001, rCount);
    }
    if (this._leftPageBlock) {
      const lCount = smoothstepRange(0.75, 0.99, st.leaf0)
        + smoothstepRange(0.75, 0.99, st.leaf1);
      this._leftPageBlock.visible = lCount > 0.05;
      this._leftPageBlock.scale.z = Math.max(0.001, lCount / N);
    }

    const leafTs = [st.leaf0, st.leaf1];

    if (!this._turnTrackingReady) {
      this._turnTrackingReady = true;
      for (let i = 0; i < N; i++) {
        this._prevLeafT[i] = leafTs[i];
      }
      this._prevCloseAmt = st.closeAmt;
    } else {
      for (let i = 0; i < N; i++) {
        const curT = leafTs[i];
        const prevT = this._prevLeafT[i];
        if (Math.abs(curT - prevT) > 1e-5) {
          if ((prevT < 0.5 && curT >= 0.5) || (prevT > 0.5 && curT <= 0.5)) {
            if (!this._reducedMotion) this._turnEnergy = 0.25;
            this._onEvent('turn');
          }
          if ((prevT > 0.01 && curT <= 0.01) || (prevT < 0.99 && curT >= 0.99)) {
            if (!this._reducedMotion) {
              this._settleTimer = 0.22;
              this._settleAmp = 0.007 * (this._mobile ? 0.5 : 1.0);
            }
          }
          this._prevLeafT[i] = curT;
        }
      }
      if (Math.abs(st.closeAmt - this._prevCloseAmt) > 1e-5) {
        if ((this._prevCloseAmt < 0.5 && st.closeAmt >= 0.5) || (this._prevCloseAmt > 0.5 && st.closeAmt <= 0.5)) {
          this._onEvent('close');
          if (!this._reducedMotion) {
            this._turnEnergy = 0.4;
            this._keyLightPulseTimer = 0.16;
          }
        }
        if ((this._prevCloseAmt > 0.01 && st.closeAmt <= 0.01) || (this._prevCloseAmt < 0.99 && st.closeAmt >= 0.99)) {
          if (!this._reducedMotion) {
            this._settleTimer = 0.22;
            this._settleAmp = 0.007 * (this._mobile ? 0.5 : 1.0);
          }
        }
        this._prevCloseAmt = st.closeAmt;
      }
    }

    const flutterBase = (this._reducedMotion || st.leaf0 > 0.015)
      ? 0
      : (st.tremorAmt * 0.026 * (0.6 + 0.4 * Math.sin(now * 9)) + cAmt * 0.008 * (1 - smoothstep(st.openAmt)));

    for (let i = 0; i < N; i++) {
      const t = leafTs[i];
      const f = (i === 0) ? -flutterBase : (i === 1 ? -flutterBase * 0.42 : 0);
      if (Math.abs(t - this._leafPrev[i]) < 1e-6 && Math.abs(f - this._leafFlutterPrev[i]) < 1e-5) continue;
      this._leafPrev[i] = t;
      this._leafFlutterPrev[i] = f;
      this._updateLeaf(i, t, f);
    }

    if (!this._reducedMotion && this._turnEnergy > 0) {
      this._turnEnergy *= Math.exp(-dt / 0.55);
      if (this._turnEnergy < 0.001) this._turnEnergy = 0;
    } else {
      this._turnEnergy = 0;
    }

    if (this._keyLightPulseTimer > 0) {
      this._keyLightPulseTimer -= dt;
      const pulseT = Math.max(0, this._keyLightPulseTimer / 0.16);
      this.keyLight.intensity = CONFIG.lights.keyIntensity * (1 + 0.18 * pulseT);
    } else {
      this.keyLight.intensity = CONFIG.lights.keyIntensity;
    }

    if (this._settleTimer > 0 && !this._reducedMotion) {
      this._settleTimer -= dt;
      const decayNorm = Math.max(0, this._settleTimer / 0.22);
      this._settleOffset = Math.sin((0.22 - this._settleTimer) * 35) * decayNorm * this._settleAmp;
    } else {
      this._settleOffset = 0;
    }

    this._updateCamera(st, now);

    this.book.updateWorldMatrix(true, false);
    this.camera.updateMatrixWorld();

    this._updateCtaProjection(p);

    this._burst.update({
      amount: st.burstAmt * (this._reducedMotion ? 0.5 : 1),
      spread: this._reducedMotion ? 0.6 : st.burstSpread,
      time: now,
      camera: this.camera,
      renderer: this.renderer,
      position: this.rig.position,
      height: H,
      reducedMotion: this._reducedMotion,
    });

    if (!this._firstRefreshDone) {
      this._firstRefreshDone = true;
      this._emitCallbacks(p, true);
    } else {
      this._emitCallbacks(p, false);
    }

    if (this._env) {
      this._env.update({
        dt,
        time: now,
        progress: p,
        rigLift: st.rigLift,
        awakeAmt: st.awakeAmt,
        crimsonAmt: cAmt,
        signalAmt: st.signalAmt,
        portalAmt: st.portalAmt,
        focus,
        ctaAmount: this._ctaAmount,
        turnEnergy: this._turnEnergy,
        reducedMotion: this._reducedMotion,
      });
    }

    if (!this._firstFrameRecorded) this._warmUp();
    this.renderer.render(this.scene, this.camera);

    if (!this._firstFrameRecorded) {
      this._firstFrameRecorded = true;
      this._onFirstFrame();
      this._firstFrameMs = Math.round(performance.now() - this._startTimeMs);
      this._publishPerfAttrs();
    }
    this._recordFramePerf(rawMs);
    if (this._perfEnabled && now - this._lastPerfPublish > 0.5) {
      this._lastPerfPublish = now;
      this._publishPerfAttrs();
    }
  }

  _warmUp() {
    const invisible = [];
    const culled = [];
    this.scene.traverse((node) => {
      if (!node.visible) invisible.push(node);
      if (node.isMesh && node.frustumCulled) culled.push(node);
    });
    for (const node of invisible) node.visible = true;
    for (const node of culled) node.frustumCulled = false;
    this.renderer.render(this.scene, this.camera);
    for (const node of invisible) node.visible = false;
    for (const node of culled) node.frustumCulled = true;
  }

  _emitCallbacks(p, force) {
    let label = CONFIG.stages[0].label;
    for (const s of CONFIG.stages) {
      if (p >= s.labelAt) label = s.label;
    }

    if (force || Math.abs(p - this._lastEmittedP) > 1e-4) {
      this._lastEmittedP = p;
      this._onProgress(p, label);
    }

    const atEnd = p >= CONFIG.scroll.ctaOn;
    const notEnd = p < CONFIG.scroll.ctaOff;
    if (atEnd && this._lastEmittedEnd !== true) {
      this._lastEmittedEnd = true;
      this._onReachEnd(true);
    } else if (notEnd && this._lastEmittedEnd !== false) {
      this._lastEmittedEnd = false;
      this._onReachEnd(false);
    }
  }

  _updateLeaf(i, t, edgeFlutter = 0) {
    const leaf = this.leaves[i];
    const { W, stackGap, segments } = CONFIG.book;
    const N = this._leafCount || 2;
    const cols = segments.x + 1;
    const rows = segments.y + 1;

    leaf.group.rotation.y = -Math.PI * t;

    const zR = (N - i) * stackGap;
    const zL = (i + 1) * stackGap;
    const zBase = lerp(zR, zL, smoothstep(t)) + CONFIG.curl.lift * Math.sin(Math.PI * t);
    leaf.group.position.z = zBase;

    const A = Math.min(CONFIG.curl.A, 1.0) * (this._reducedMotion ? 0.5 : 1);
    const stiff = CONFIG.curl.stiff[i];
    const p_pow = CONFIG.curl.p;
    const envelope = Math.sin(Math.PI * t);
    const curlAmp = A * stiff * envelope + edgeFlutter;

    const posAttr = leaf.geom.attributes.position;
    const pos = posAttr.array;
    const orig = leaf.origPos;
    const dx = W / segments.x;

    const colX = this._colX;
    const colZ = this._colZ;
    colX[0] = 0;
    colZ[0] = 0;

    for (let j = 1; j < cols; j++) {
      const xFrac = j / segments.x;
      const phi = curlAmp * Math.pow(xFrac, p_pow);
      colX[j] = colX[j - 1] + dx * Math.cos(phi);
      colZ[j] = colZ[j - 1] - dx * Math.sin(phi);
    }

    for (let r = 0; r < rows; r++) {
      const yNorm = (r / (rows - 1) - 0.5);
      const rowFlex = 0.02 * envelope * Math.sin(Math.PI * yNorm * 2);
      for (let c = 0; c < cols; c++) {
        const idx = (r * cols + c) * 3;
        pos[idx]     = colX[c];
        pos[idx + 1] = orig[idx + 1];
        pos[idx + 2] = colZ[c] + rowFlex;
      }
    }

    posAttr.needsUpdate = true;
    leaf.geom.computeVertexNormals();
  }

  _sampleFov(t, fovs) {
    const keys = this._fovKeys;
    if (t <= 0) return fovs[0];
    if (t >= 1) return fovs[fovs.length - 1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (t >= keys[i] && t <= keys[i + 1]) {
        const local = (t - keys[i]) / (keys[i + 1] - keys[i]);
        return lerp(fovs[i], fovs[i + 1], local);
      }
    }
    return fovs[fovs.length - 1];
  }

  _updateCamera(st) {
    if (process.env.NODE_ENV !== 'production' && this._inspectTarget) {
      const p = this._inspectTarget;
      if (Math.abs(p.fov - this._lastFov) > 1e-3) {
        this._lastFov = p.fov;
        this.camera.fov = p.fov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
      this.camera.lookAt(p.tgt[0], p.tgt[1], p.tgt[2]);
      return;
    }

    const { W } = CONFIG.book;
    const H = this._H;
    const aspect = this.camera.aspect;
    const b = smoothstepRange(1.15, 0.75, aspect);

    if (this._hasFinePointer && !this._reducedMotion) {
      this._currentParallaxAzim = lerp(this._currentParallaxAzim, this._targetParallaxAzim, 0.06);
      this._currentParallaxElev = lerp(this._currentParallaxElev, this._targetParallaxElev, 0.06);
    } else {
      this._currentParallaxAzim = 0;
      this._currentParallaxElev = 0;
    }

    if (st.introT < 0.9999) {
      const t = Math.max(0, Math.min(1, st.introT));
      const land = this._deskPosCurve.getUtoTmapping(t);
      const port = this._portPosCurve.getUtoTmapping(t);
      this._deskPosCurve.getPoint(land, this._tmpLandPos);
      this._deskTgtCurve.getPoint(land, this._tmpLandTgt);
      this._portPosCurve.getPoint(port, this._tmpPortPos);
      this._portTgtCurve.getPoint(port, this._tmpPortTgt);

      const edgeBlend = smoothstepRange(0.35, 1.0, t);
      if (edgeBlend > 0) {
        const halfFovTan = Math.tan(CONFIG.camera.fov * 0.5 * DEG);
        const marginX = lerp(CONFIG.camera.marginXLand, CONFIG.camera.marginXPort, b);
        const spanPages = lerp(1.35, 1.08, b);
        const distV = (H * CONFIG.camera.marginY * 0.5) / halfFovTan;
        const distH = (spanPages * W * marginX * 0.5) / (halfFovTan * aspect);
        const exactDist = Math.max(distV, distH);
        const elev = 12 * DEG;
        const exactY = this._handoffTargetY;
        const exactCamY = exactY + exactDist * Math.sin(elev);
        const exactCamZ = exactDist * Math.cos(elev);

        this._tmpCamPos.lerpVectors(this._tmpLandPos, this._tmpPortPos, b);
        this._tmpCamTgt.lerpVectors(this._tmpLandTgt, this._tmpPortTgt, b);
        const landEnd = this._deskPosCurve.points[4];
        const portEnd = this._portPosCurve.points[4];
        this._tmpCamPos.y += (exactCamY - lerp(landEnd.y, portEnd.y, b)) * edgeBlend;
        this._tmpCamPos.z += (exactCamZ - lerp(landEnd.z, portEnd.z, b)) * edgeBlend;
      } else {
        this._tmpCamPos.lerpVectors(this._tmpLandPos, this._tmpPortPos, b);
        this._tmpCamTgt.lerpVectors(this._tmpLandTgt, this._tmpPortTgt, b);
      }

      if (!this._reducedMotion) {
        this._tmpCamPos.x += this._currentParallaxAzim * lerp(12.5, 10, edgeBlend);
        this._tmpCamPos.y += this._currentParallaxElev * lerp(10.0,  8, edgeBlend);
      }

      const targetFov = lerp(this._sampleFov(land, this._deskFovs), this._sampleFov(port, this._portFovs), b);
      if (Math.abs(targetFov - this._lastFov) > 1e-3) {
        this._lastFov = targetFov;
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }

      this.camera.position.copy(this._tmpCamPos);
      this.camera.lookAt(this._tmpCamTgt);
      return;
    }

    const fov = CONFIG.camera.fov;
    if (Math.abs(fov - this._lastFov) > 1e-3) {
      this._lastFov = fov;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    const marginY = CONFIG.camera.marginY;
    const marginX = lerp(CONFIG.camera.marginXLand, CONFIG.camera.marginXPort, b);
    const spanPages = lerp(st.landSpanPages, st.portSpanPages, b);
    const focusX = lerp(st.landFocusX, st.portFocusX, b);
    const distMul = lerp(st.landDistMul, st.portDistMul, b);

    const halfFovTan = Math.tan(fov * 0.5 * DEG);
    const distV = (H * marginY * 0.5) / halfFovTan;
    const distH = (spanPages * W * marginX * 0.5) / (halfFovTan * aspect);
    const aim = 1 - this._ctaAmount;
    const elev = st.camElevation + (
      this._reducedMotion
        ? 0
        : this._settleOffset + this._currentParallaxElev * aim
    );
    const azim = st.camAzimuth + (
      this._reducedMotion
        ? 0
        : this._currentParallaxAzim * aim
    );
    const targetX = focusX * W;
    const targetY = this._rigBaseY + st.camTargetY;
    const ce = Math.cos(elev);
    const dir = this._tmpCamTgt.set(Math.sin(azim) * ce, Math.sin(elev), Math.cos(azim) * ce);
    const base = distMul * Math.max(distV, distH);
    const need = this._cornerDistance(dir, targetX, targetY, halfFovTan, aspect, b);
    this._cornerRatio = need / base * distMul;
    const gap = base - need;
    const dist = 0.5 * (base + need + Math.sqrt(gap * gap + 0.09));

    this.camera.position.set(targetX + dist * dir.x, targetY + dist * dir.y, dist * dir.z);
    this.camera.lookAt(targetX, targetY, 0);
  }

  _cornerDistance(dir, targetX, targetY, halfFovTan, aspect, portrait) {
    const right = this._tmpPortPos.set(dir.z, 0, -dir.x).normalize();
    const up = this._tmpPortTgt.crossVectors(dir, right);
    const limY = halfFovTan * 0.94;
    const limX = halfFovTan * aspect * 0.96;
    const last = CONFIG.book.segments.x;
    const v = this._tmpLandPos;
    let need = 0;
    this.rig.updateWorldMatrix(true, true);
    for (let i = 0; i < 3; i++) {
      const leaf = this.leaves[i];
      const pos = leaf && leaf.geom.attributes.position;
      for (let side = 0; side < 2; side++) {
        if (leaf) {
          v.fromBufferAttribute(pos, side ? pos.count - 1 : last);
          leaf.group.localToWorld(v);
        } else {
          v.set(CONFIG.book.W, (side ? -0.5 : 0.5) * this._H, 0);
          this.backCoverGroup.localToWorld(v);
        }
        v.x -= targetX;
        v.y -= targetY;
        const depth = v.dot(dir);
        need = Math.max(need, depth + Math.abs(v.dot(up)) / limY);
        need = Math.max(need, (depth + Math.abs(v.dot(right)) / limX) * (1 - portrait));
      }
    }
    return need;
  }

  _updateCtaProjection(p) {
    const shouldShow = p >= CONFIG.scroll.ctaOn;
    const shouldHide = p < CONFIG.scroll.ctaOff;

    if (shouldShow && !this._ctaShowing) {
      this._ctaShowing = true;
      if (this._ctaTween) this._ctaTween.kill();
      this._ctaTween = gsap.to(this, { _ctaAmount: 1, duration: 0.6, ease: 'power2.out' });
    } else if (shouldHide && this._ctaShowing) {
      this._ctaShowing = false;
      if (this._ctaTween) this._ctaTween.kill();
      this._ctaTween = gsap.to(this, { _ctaAmount: 0, duration: 0.4, ease: 'power2.in' });
    }

    const overlay = this._ctaOverlayEl;
    if (!overlay) return;
    if (!this._ctaShowing && this._ctaAmount < 0.01) return;

    const { W, T_back } = CONFIG.book;
    const H = this._H;
    const rect = CTA_SLOT_RECT;

    if (!this._canvasRect) {
      this._canvasRect = this.canvas.getBoundingClientRect();
    }
    const canvasRect = this._canvasRect;
    const cw = canvasRect.width;
    const ch = canvasRect.height;

    const localZ = -T_back - 0.002;
    const corners = [
      [(1 - rect.x0) * W, (0.5 - rect.y0) * H, localZ],
      [(1 - rect.x1) * W, (0.5 - rect.y0) * H, localZ],
      [(1 - rect.x0) * W, (0.5 - rect.y1) * H, localZ],
      [(1 - rect.x1) * W, (0.5 - rect.y1) * H, localZ],
    ];

    const v = this._ctaTmpVec;
    let minSx = Infinity, maxSx = -Infinity, minSy = Infinity, maxSy = -Infinity;
    const anchor = this.backCoverGroup || this.book;
    anchor.updateWorldMatrix(true, false);

    for (const [lx, ly, lz] of corners) {
      v.set(lx, ly, lz);
      anchor.localToWorld(v);
      v.project(this.camera);

      const sx = (v.x * 0.5 + 0.5) * cw + canvasRect.left;
      const sy = (-v.y * 0.5 + 0.5) * ch + canvasRect.top;
      minSx = Math.min(minSx, sx);
      maxSx = Math.max(maxSx, sx);
      minSy = Math.min(minSy, sy);
      maxSy = Math.max(maxSy, sy);
    }

    const cx = (minSx + maxSx) / 2;
    const cy = (minSy + maxSy) / 2;
    const w = maxSx - minSx;
    const h = maxSy - minSy;

    overlay.style.setProperty('--cta-cx', `${cx}px`);
    overlay.style.setProperty('--cta-cy', `${cy}px`);
    overlay.style.setProperty('--cta-w', `${w}px`);
    overlay.style.setProperty('--cta-h', `${h}px`);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    clearTimeout(this._contextTimer);

    if (this._onPointerMove) {
      window.removeEventListener('pointermove', this._onPointerMove);
      this._onPointerMove = null;
    }
    this.canvas.removeEventListener('pointermove', this._onHotspotMove);
    this.canvas.removeEventListener('pointerleave', this._onHotspotLeave);
    this.canvas.removeEventListener('click', this._onHotspotClick);
    if (this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
      this._onWindowResize = null;
    }
    if (this._reducedMotionMQ && this._onReducedMotionChange) {
      this._reducedMotionMQ.removeEventListener?.('change', this._onReducedMotionChange);
      this._onReducedMotionChange = null;
    }

    document.documentElement.style.removeProperty('--turn-energy');

    if (this._ctaTween) {
      this._ctaTween.kill();
      this._ctaTween = null;
    }

    if (this._scrollTrigger) {
      this._scrollTrigger.kill();
      this._scrollTrigger = null;
    }
    if (this._tl) {
      this._tl.kill();
      this._tl = null;
    }

    if (this._tickerFn) {
      gsap.ticker.remove(this._tickerFn);
      this._tickerFn = null;
    }
    gsap.ticker.lagSmoothing(500, 33);

    if (this.lenis) {
      this.lenis.destroy();
      this.lenis = null;
    }

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }

    if (this._onContextLost) {
      this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
      this._onContextLost = null;
    }
    if (this._onContextRestored) {
      this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
      this._onContextRestored = null;
    }

    if (this._ctaOverlayEl) {
      this._ctaOverlayEl.style.removeProperty('--cta-cx');
      this._ctaOverlayEl.style.removeProperty('--cta-cy');
      this._ctaOverlayEl.style.removeProperty('--cta-w');
      this._ctaOverlayEl.style.removeProperty('--cta-h');
    }

    if (process.env.NODE_ENV !== 'production' && window.__comic === this) {
      delete window.__comic;
    }
    if (this._perfEnabled && window.__comicPerf) {
      delete window.__comicPerf;
    }
    this._pageMatMap.clear();

    this._burst?.dispose();
    this._burst = null;
    if (this._env) {
      this._env.dispose();
      this._env = null;
    }
    this.env = null;

    if (this._lastPageHandle) {
      this._lastPageHandle.dispose();
      this._lastPageHandle = null;
    }
    if (this._lastPageMat) {
      this._lastPageMat.dispose();
      this._lastPageMat = null;
    }
    if (this._portalPrep) {
      this.backCoverGroup?.remove(this._portalPrep.group);
      this._portalPrep.mat.dispose();
      this._portalPrep.brkMat.dispose();
      for (const g of this._portalPrep.geos) g.dispose();
      this._portalPrep = null;
    }

    if (this._staples) {
      for (const st of this._staples) {
        this.book.remove(st);
      }
      this._staples = null;
    }
    if (this._stapleGeom) {
      this._stapleGeom.dispose();
      this._stapleGeom = null;
    }
    if (this._stapleMat) {
      this._stapleMat.dispose();
      this._stapleMat = null;
    }

    if (this.keyLight && this.keyLight.shadow) {
      this.keyLight.shadow.dispose();
    }

    for (const geom of this._leafGeometries) geom.dispose();
    for (const leaf of this.leaves) {
      if (leaf.backGeom !== leaf.geom) leaf.backGeom.dispose();
    }
    for (const mat of this._leafMaterials) mat.dispose();

    if (this._boardGeom) this._boardGeom.dispose();
    if (this._boardMaterials) {
      for (const m of this._boardMaterials) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    }
    if (this._spineGeom) this._spineGeom.dispose();
    if (this._spineMat) this._spineMat.dispose();
    if (this._bookExtraDisposables) {
      for (const d of this._bookExtraDisposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
      this._bookExtraDisposables.length = 0;
    }
    if (this.bookGlowLight) {
      this.scene?.remove(this.bookGlowLight);
      this.bookGlowLight = null;
    }
    if (this._bookEmbers && this._bookEmbers.points) {
      this.scene?.remove(this._bookEmbers.points);
      this._bookEmbers = null;
    }

    if (this._envRT) {
      if (this.scene) this.scene.environment = null;
      this._envRT.dispose();
      this._envRT = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
