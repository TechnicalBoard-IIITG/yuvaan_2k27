import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function makeToonRamp() {
  const data = new Uint8Array([
    88,  88,  88, 255,
    140, 140, 140, 255,
    202, 202, 202, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function drawHalftoneCorner(ctx, w, h, angleDeg, spacing, maxR, color, cornerSize) {
  ctx.save();
  ctx.fillStyle = color;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  for (let y = 0; y <= h; y += spacing) {
    for (let x = 0; x <= w; x += spacing) {
      const dx = Math.min(x, w - x);
      const dy = Math.min(y, h - y);
      const dist = Math.hypot(dx, dy);
      if (dist < cornerSize) {
        const r = (1 - dist / cornerSize) * maxR;
        if (r > 0.6) {
          const rx = x + cos * 0.5;
          const ry = y + sin * 0.5;
          ctx.beginPath();
          ctx.arc(rx, ry, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

function makeWallTexture(baseHex, accentHex, hatchAlpha) {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  const wash = ctx.createLinearGradient(0, 0, 0, S);
  wash.addColorStop(0.0, 'rgba(130, 120, 220, 0.09)');
  wash.addColorStop(0.5, 'rgba(40, 32, 92, 0.04)');
  wash.addColorStop(1.0, 'rgba(8, 6, 20, 0.16)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = accentHex;
  for (let i = 0; i < 24; i++) {
    const x = (i * 73) % S;
    const y = (i * 119) % S;
    const w = 64 + (i % 5) * 28;
    const h = 8 + (i % 3) * 6;
    ctx.globalAlpha = 0.04 + (i % 3) * 0.015;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = `rgba(10, 8, 28, ${hatchAlpha})`;
  ctx.lineWidth = 1.4;
  for (let i = -S; i < S * 2; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S * 0.28, S);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(10, 8, 26, 0.13)';
  const step = 20;
  for (let y = 10; y < S; y += step) {
    const offset = ((y / step) % 2) * (step * 0.5);
    for (let x = offset; x < S; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeDeskTexture() {
  const W = 512, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#322962';
  ctx.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y += 6) {
    const v = Math.sin(y * 0.17) * 0.5 + 0.5;
    ctx.fillStyle = v > 0.5 ? 'rgba(92, 82, 180, 0.06)' : 'rgba(10, 8, 26, 0.07)';
    ctx.fillRect(0, y, W, 3 + (y % 4));
  }
  ctx.strokeStyle = 'rgba(16, 12, 40, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 42; i++) {
    const x = (i * 97) % W;
    const y = (i * 61) % H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 28 + (i % 4) * 14, y + ((i % 3) - 1) * 3); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  return tex;
}

function makeFloorTexture() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181336';
  ctx.fillRect(0, 0, S, S);

  const rows = 8;
  const plankH = S / rows;
  const tones = ['#1b153c', '#181336', '#201944', '#161131', '#1e1840', '#191439'];
  let seed = 4219;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  for (let r = 0; r < rows; r++) {
    const y = r * plankH;
    const offset = ((r % 3) * 170 + Math.floor(rand() * 36)) % S;
    for (let x = -S; x < S * 2; x += 256) {
      const px = x + offset;
      ctx.fillStyle = tones[(r * 5 + Math.floor((x + S) / 256) + Math.floor(rand() * tones.length)) % tones.length];
      ctx.fillRect(px, y, 256, plankH);

      // Faint upper bevel so plank edges catch dim room light softly
      ctx.fillStyle = 'rgba(118, 102, 198, 0.09)';
      ctx.fillRect(px, y + 1, 256, 2);

      // Understated wood grain streaks
      for (let g = 0; g < 6; g++) {
        const gy = y + 6 + rand() * (plankH - 12);
        const gx = px + rand() * 80;
        const gw = 90 + rand() * 140;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(92, 78, 168, 0.06)' : 'rgba(8, 6, 20, 0.14)';
        ctx.fillRect(gx, gy, gw, 1.5);
      }

      // Staggered butt joint
      ctx.fillStyle = 'rgba(6, 4, 16, 0.58)';
      ctx.fillRect(px, y, 2, plankH);
    }

    // Horizontal plank separation groove
    ctx.fillStyle = 'rgba(6, 4, 16, 0.62)';
    ctx.fillRect(0, y, S, 2.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export function createEnvironment({ scene, camera, renderer, config, isMobile }) {
  const theme = config.theme || {};
  // Decide compact portrait placement once at init, before static geometry merging.
  const portraitLayout = (camera.aspect || 1) < 0.85;
  const disposables = [];
  const outlineMeshes = [];
  const staticMeshes = [];
  let _disposed = false;
  const matHover = new THREE.MeshBasicMaterial({ color: '#ffd400', side: THREE.BackSide, toneMapped: false });
  disposables.push(matHover);
  const hotspots = {};
  const separate = new Set();

  function addHotspot(key, parent, boxes, movable = []) {
    const hits = boxes.map(([size, center]) => {
      const hit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(...size)));
      hit.position.set(...center);
      hit.visible = false;
      hit.userData.hotspot = key;
      parent.add(hit);
      return hit;
    });
    for (const group of movable) group.traverse((node) => separate.add(node));
    const outlines = [];
    parent.traverse((node) => { if (outlineMeshes.includes(node)) outlines.push(node); });
    hotspots[key] = { hits, outlines, scales: outlines.map((node) => node.scale.x), glow: 0, energy: 0, on: true };
  }
  let _qualityTier = 'high';

  const trackGeo = (geo) => { disposables.push(geo); return geo; };
  const trackMat = (mat) => { disposables.push(mat); return mat; };
  const trackTex = (tex) => { disposables.push(tex); return tex; };

  const toonRamp = trackTex(makeToonRamp());
  const matOutline = trackMat(new THREE.MeshBasicMaterial({
    color: '#080614',
    side: THREE.BackSide,
    toneMapped: false,
  }));

  function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], receiveShadow = false, opts = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    if (opts.outlineScale) {
      const ol = new THREE.Mesh(geo, matOutline);
      ol.position.copy(mesh.position);
      ol.rotation.copy(mesh.rotation);
      ol.scale.setScalar(opts.outlineScale);
      parent.add(ol);
      outlineMeshes.push(ol);
    }
    if (!opts.dynamic) {
      staticMeshes.push(mesh);
    }
    return mesh;
  }
  function addBox(parent, w, h, d, mat, pos, rot = [0, 0, 0], receiveShadow = false, opts = {}) {
    return addMesh(parent, trackGeo(new THREE.BoxGeometry(w, h, d)), mat, pos, rot, receiveShadow, opts);
  }
  function addRBox(parent, w, h, d, r, mat, pos, rot = [0, 0, 0], receiveShadow = false, segs = 2, opts = {}) {
    return addMesh(parent, trackGeo(new RoundedBoxGeometry(w, h, d, segs, r)), mat, pos, rot, receiveShadow, opts);
  }
  function addFrame4(parent, innerW, innerH, borderW, depth, zFront, mat) {
    const zC = zFront - depth / 2;
    addBox(parent, innerW + borderW * 2, borderW, depth, mat, [0, (innerH + borderW) / 2, zC]);
    addBox(parent, innerW + borderW * 2, borderW, depth, mat, [0, -(innerH + borderW) / 2, zC]);
    addBox(parent, borderW, innerH, depth, mat, [-(innerW + borderW) / 2, 0, zC]);
    addBox(parent, borderW, innerH, depth, mat, [(innerW + borderW) / 2, 0, zC]);
  }

  const mToon = (color, opts = {}) => trackMat(new THREE.MeshToonMaterial({
    color,
    gradientMap: toonRamp,
    ...opts,
  }));
  const mStd = (color, opts = {}) => trackMat(new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.35,
    metalness: opts.metalness ?? 0.55,
    ...opts,
  }));
  const mBasic = (color, opts = {}) => trackMat(new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    ...opts,
  }));

  let dome = null;
  if (theme.dome !== false) {
    const domeGeo = trackGeo(new THREE.SphereGeometry(68, 28, 20));
    const domeMat = trackMat(new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uVoid:       { value: new THREE.Color(theme.void || '#0d0b1a') },
        uViolet:     { value: new THREE.Color(theme.violet || '#3b1a7a') },
        uMagenta:    { value: new THREE.Color('#b833cc') },
        uCyan:       { value: new THREE.Color(theme.cyan || '#00e5ff') },
        uFogColor:   { value: (scene.fog && scene.fog.color) ? scene.fog.color.clone() : new THREE.Color('#0d0b1a') },
        uCta:        { value: 0 },
        uTurnEnergy: { value: 0 },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uVoid, uViolet, uMagenta, uCyan, uFogColor;
        uniform float uCta, uTurnEnergy;
        varying vec3 vLocalPos;
        void main() {
          vec3 dir = normalize(vLocalPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uFogColor, uVoid * 0.62, smoothstep(0.0, 0.55, h));
          vec3 glowCenter = normalize(vec3(0.0, 0.14, -1.0));
          float dGlow = max(0.0, dot(dir, glowCenter));
          vec3 splitTint = mix(uCyan, uMagenta, smoothstep(-0.55, 0.55, dir.x));
          float boost = 1.0 + 0.35 * uCta + 0.45 * uTurnEnergy;
          col += uViolet * pow(dGlow, 2.4) * 0.42 * boost;
          col += splitTint * pow(dGlow, 6.0) * 0.12 * boost;
          col = mix(uFogColor, col, smoothstep(-0.04, 0.12, dir.y));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }));
    dome = new THREE.Mesh(domeGeo, domeMat);
    dome.renderOrder = -100;
    dome.frustumCulled = false;
    scene.add(dome);
  }

  const csCanvas = document.createElement('canvas'); csCanvas.width = 64; csCanvas.height = 64;
  const csCtx = csCanvas.getContext('2d');
  const csGrad = csCtx.createRadialGradient(32, 32, 4, 32, 32, 31);
  csGrad.addColorStop(0.0, 'rgba(4, 3, 14, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(4, 3, 14, 0.36)');
  csGrad.addColorStop(1.0, 'rgba(4, 3, 14, 0.0)');
  csCtx.fillStyle = csGrad; csCtx.fillRect(0, 0, 64, 64);
  const contactShadowTex = trackTex(new THREE.CanvasTexture(csCanvas));
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = trackMat(new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  function addContactShadow(parent, x, y, z, sx, sz, rotY = 0) {
    const m = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    m.position.set(x, y, z);
    m.scale.set(sx, 1, sz);
    m.rotation.y = rotY;
    parent.add(m);
    return m;
  }

  const matW = 8.46;
  const matD = 5.66;
  const matCornerR = 0.28;
  const matCenterZ = -0.15;
  const deskTopY = -0.046;
  let desk = null;
  let deskRubber = null;
  let matShadowDecal = null;
  {
    const texW = 1024, texH = 683;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const traceRoundRect = (c2d, x, y, w, h, r) => {
      c2d.beginPath();
      c2d.moveTo(x + r, y);
      c2d.lineTo(x + w - r, y);
      c2d.quadraticCurveTo(x + w, y, x + w, y + r);
      c2d.lineTo(x + w, y + h - r);
      c2d.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c2d.lineTo(x + r, y + h);
      c2d.quadraticCurveTo(x, y + h, x, y + h - r);
      c2d.lineTo(x, y + r);
      c2d.quadraticCurveTo(x, y, x + r, y);
      c2d.closePath();
    };

    const makeRoundRectShape = (w, h, r) => {
      const s = new THREE.Shape();
      const hw = w / 2, hh = h / 2;
      s.moveTo(-hw + r, -hh);
      s.lineTo(hw - r, -hh);
      s.quadraticCurveTo(hw, -hh, hw, -hh + r);
      s.lineTo(hw, hh - r);
      s.quadraticCurveTo(hw, hh, hw - r, hh);
      s.lineTo(-hw + r, hh);
      s.quadraticCurveTo(-hw, hh, -hw, hh - r);
      s.lineTo(-hw, -hh + r);
      s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      return s;
    };

    const c = document.createElement('canvas'); c.width = texW; c.height = texH;
    const ctx = c.getContext('2d');

    const baseGrad = ctx.createLinearGradient(0, 0, texW, texH);
    baseGrad.addColorStop(0.0, '#181e2e');
    baseGrad.addColorStop(0.45, '#141926');
    baseGrad.addColorStop(1.0, '#0f131f');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, texW, texH);

    const warmBounce = ctx.createRadialGradient(texW * 0.08, texH * 0.22, 10, texW * 0.08, texH * 0.22, texW * 0.45);
    warmBounce.addColorStop(0, 'rgba(255, 204, 130, 0.055)');
    warmBounce.addColorStop(1, 'rgba(255, 204, 130, 0)');
    ctx.fillStyle = warmBounce;
    ctx.fillRect(0, 0, texW, texH);

    const coolBounce = ctx.createRadialGradient(texW * 0.90, texH * 0.14, 10, texW * 0.90, texH * 0.14, texW * 0.42);
    coolBounce.addColorStop(0, 'rgba(0, 200, 230, 0.045)');
    coolBounce.addColorStop(1, 'rgba(0, 200, 230, 0)');
    ctx.fillStyle = coolBounce;
    ctx.fillRect(0, 0, texW, texH);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.016)';
    ctx.beginPath();
    ctx.moveTo(texW * 0.68, 0);
    ctx.lineTo(texW * 0.84, 0);
    ctx.lineTo(texW * 0.58, texH);
    ctx.lineTo(texW * 0.42, texH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(200, 215, 240, 0.018)';
    for (let y = 0; y < texH; y += 3) ctx.fillRect(0, y, texW, 1);
    ctx.fillStyle = 'rgba(8, 10, 18, 0.028)';
    for (let x = 0; x < texW; x += 3) ctx.fillRect(x, 0, 1, texH);

    let seed = 1337;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 6500; i++) {
      const gx = rand() * texW;
      const gy = rand() * texH;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(200, 216, 240, 0.028)' : 'rgba(4, 6, 12, 0.045)';
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }

    drawHalftoneCorner(ctx, texW, texH, 45, 20, 2.5, 'rgba(6, 8, 16, 0.30)', texH * 0.28);

    const pad = 34;
    const pxR = Math.round((matCornerR / matW) * texW);
    ctx.save();
    traceRoundRect(ctx, pad, pad, texW - pad * 2, texH - pad * 2, Math.max(8, pxR - 14));
    ctx.clip();

    const stepMinor = 32;
    const stepMajor = 128;
    const ox = texW / 2;
    const oy = texH / 2;

    ctx.strokeStyle = 'rgba(150, 174, 206, 0.085)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let dx = -Math.ceil(ox / stepMinor) * stepMinor; dx <= ox; dx += stepMinor) {
      if (Math.abs(dx) % stepMajor === 0) continue;
      const x = Math.round(ox + dx) + 0.5;
      ctx.moveTo(x, pad); ctx.lineTo(x, texH - pad);
    }
    for (let dy = -Math.ceil(oy / stepMinor) * stepMinor; dy <= oy; dy += stepMinor) {
      if (Math.abs(dy) % stepMajor === 0) continue;
      const y = Math.round(oy + dy) + 0.5;
      ctx.moveTo(pad, y); ctx.lineTo(texW - pad, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(165, 190, 222, 0.165)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let dx = -Math.ceil(ox / stepMajor) * stepMajor; dx <= ox; dx += stepMajor) {
      const x = Math.round(ox + dx) + 0.5;
      ctx.moveTo(x, pad); ctx.lineTo(x, texH - pad);
    }
    for (let dy = -Math.ceil(oy / stepMajor) * stepMajor; dy <= oy; dy += stepMajor) {
      const y = Math.round(oy + dy) + 0.5;
      ctx.moveTo(pad, y); ctx.lineTo(texW - pad, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 204, 232, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let dx = -Math.ceil(ox / stepMajor) * stepMajor; dx <= ox; dx += stepMajor) {
      for (let dy = -Math.ceil(oy / stepMajor) * stepMajor; dy <= oy; dy += stepMajor) {
        const x = ox + dx, y = oy + dy;
        ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(155, 180, 212, 0.14)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(pad + 18, texH - pad - 18, 96, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.beginPath();
    for (const deg of [15, 30, 45, 60, 75]) {
      const rad = -(deg * Math.PI) / 180;
      ctx.moveTo(pad + 18 + Math.cos(rad) * 78, texH - pad - 18 + Math.sin(rad) * 78);
      ctx.lineTo(pad + 18 + Math.cos(rad) * 96, texH - pad - 18 + Math.sin(rad) * 96);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(168, 192, 224, 0.28)';
    ctx.fillStyle = 'rgba(168, 192, 224, 0.36)';
    ctx.font = '700 10px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const rulerStep = 16;
    for (let i = 0, x = pad + 32; x < texW - pad - 24; i++, x += rulerStep) {
      const isMajor = (i % 4 === 0);
      const isMid = (i % 2 === 0);
      const tickH = isMajor ? 10 : isMid ? 6 : 3.5;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, texH - pad);
      ctx.lineTo(x + 0.5, texH - pad - tickH);
      ctx.moveTo(x + 0.5, pad);
      ctx.lineTo(x + 0.5, pad + (isMajor ? 7 : 3));
      ctx.stroke();
      if (isMajor && i > 0) {
        ctx.fillText(String(i * 5), x, texH - pad - 12);
      }
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0, y = texH - pad - 32; y > pad + 24; i++, y -= rulerStep) {
      const isMajor = (i % 4 === 0);
      const isMid = (i % 2 === 0);
      const tickW = isMajor ? 10 : isMid ? 6 : 3.5;
      ctx.beginPath();
      ctx.moveTo(pad, y + 0.5);
      ctx.lineTo(pad + tickW, y + 0.5);
      ctx.moveTo(texW - pad, y + 0.5);
      ctx.lineTo(texW - pad - (isMajor ? 7 : 3), y + 0.5);
      ctx.stroke();
      if (isMajor && i > 0) {
        ctx.fillText(String(i * 5), pad + 13, y);
      }
    }

    ctx.fillStyle = 'rgba(0, 206, 230, 0.44)';
    ctx.fillRect(ox - 1, pad, 2, 14);
    ctx.fillRect(ox - 1, texH - pad - 14, 2, 14);
    ctx.fillRect(pad, oy - 1, 14, 2);
    ctx.fillRect(texW - pad - 14, oy - 1, 14, 2);

    ctx.fillStyle = 'rgba(165, 190, 222, 0.32)';
    ctx.font = '700 10px "Space Grotesk", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('DRAFTING GRID  //  MM', texW - pad - 54, texH - pad - 14);

    ctx.fillStyle = 'rgba(0, 206, 230, 0.50)';
    ctx.fillRect(texW - pad - 46, texH - pad - 21, 24, 3);
    ctx.restore();

    ctx.strokeStyle = 'rgba(148, 174, 208, 0.19)';
    ctx.lineWidth = 1.5;
    traceRoundRect(ctx, pad, pad, texW - pad * 2, texH - pad * 2, Math.max(8, pxR - 14));
    ctx.stroke();

    const drawRegCorner = (cx, cy, sx, sy) => {
      ctx.strokeStyle = 'rgba(0, 210, 232, 0.48)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + sx * 18, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 210, 232, 0.55)';
      ctx.beginPath();
      ctx.arc(cx + sx * 8, cy + sy * 8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    };
    const rm = 48;
    drawRegCorner(rm, rm, 1, 1);
    drawRegCorner(texW - rm, rm, -1, 1);
    drawRegCorner(rm, texH - rm, 1, -1);
    drawRegCorner(texW - rm, texH - rm, -1, -1);

    ctx.strokeStyle = 'rgba(8, 10, 18, 0.65)';
    ctx.lineWidth = 6;
    traceRoundRect(ctx, 10, 10, texW - 20, texH - 20, Math.max(12, pxR - 4));
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = 'rgba(168, 190, 218, 0.46)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([9, 7]);
    traceRoundRect(ctx, 19, 19, texW - 38, texH - 38, Math.max(10, pxR - 8));
    ctx.stroke();
    ctx.restore();

    const deskTex = trackTex(new THREE.CanvasTexture(c));
    deskTex.colorSpace = THREE.SRGBColorSpace;
    deskTex.anisotropy = maxAniso;

    const baseShape = makeRoundRectShape(matW, matD, matCornerR);
    const rubberGeo = trackGeo(new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.013,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 12,
    }));
    rubberGeo.rotateX(-Math.PI / 2);
    rubberGeo.translate(0, 0.013, 0);
    const rubberMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0d111d'),
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.14,
    }));
    deskRubber = new THREE.Mesh(rubberGeo, rubberMat);
    deskRubber.position.set(0, deskTopY + 0.0005, matCenterZ);
    deskRubber.receiveShadow = true;
    deskRubber.castShadow = true;
    scene.add(deskRubber);

    const shC = document.createElement('canvas'); shC.width = 256; shC.height = 172;
    const shCtx = shC.getContext('2d');
    shCtx.clearRect(0, 0, 256, 172);
    shCtx.save();
    shCtx.shadowColor = 'rgba(2, 2, 10, 0.88)';
    shCtx.shadowBlur = 14;
    shCtx.fillStyle = 'rgba(2, 2, 10, 0.82)';
    traceRoundRect(shCtx, 14, 14, 228, 144, 16);
    shCtx.fill();
    shCtx.restore();
    const shTex = trackTex(new THREE.CanvasTexture(shC));
    const shGeo = trackGeo(new THREE.PlaneGeometry(matW + 0.56, matD + 0.52));
    shGeo.rotateX(-Math.PI / 2);
    matShadowDecal = new THREE.Mesh(shGeo, trackMat(new THREE.MeshBasicMaterial({
      map: shTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })));
    matShadowDecal.position.set(0, deskTopY + 0.0008, matCenterZ + 0.02);
    scene.add(matShadowDecal);

    const topW = matW - 0.036;
    const topD = matD - 0.036;
    const topGeo = trackGeo(new THREE.ShapeGeometry(makeRoundRectShape(topW, topD, matCornerR - 0.016), 12));
    const pos = topGeo.attributes.position;
    const uv = topGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / topW + 0.5, pos.getY(i) / topD + 0.5);
    }
    uv.needsUpdate = true;
    topGeo.rotateX(-Math.PI / 2);

    const deskMat = trackMat(new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.08,
    }));
    desk = new THREE.Mesh(topGeo, deskMat);
    desk.receiveShadow = true;
    desk.position.set(0, -0.001, matCenterZ);
    scene.add(desk);
  }

  let riftDecal = null;
  let riftDecalMat = null;
  {
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = 512;
    const rx = rc.getContext('2d');
    const rg = rx.createRadialGradient(256, 256, 28, 256, 256, 248);
    rg.addColorStop(0.00, 'rgba(255, 38, 62, 0.72)');
    rg.addColorStop(0.32, 'rgba(224, 17, 43, 0.44)');
    rg.addColorStop(0.62, 'rgba(168, 10, 31, 0.16)');
    rg.addColorStop(1.00, 'rgba(168, 10, 31, 0.00)');
    rx.fillStyle = rg;
    rx.fillRect(0, 0, 512, 512);

    rx.fillStyle = 'rgba(255, 42, 74, 0.34)';
    for (let y = 24; y < 488; y += 18) {
      for (let x = 24; x < 488; x += 18) {
        const d = Math.hypot(x - 256, y - 256);
        if (d > 110 && d < 228) {
          const r = Math.sin(((d - 110) / 118) * Math.PI) * 3.8;
          if (r > 0.8) {
            rx.beginPath(); rx.arc(x, y, r, 0, Math.PI * 2); rx.fill();
          }
        }
      }
    }
    const riftTex = trackTex(new THREE.CanvasTexture(rc));
    riftTex.colorSpace = THREE.SRGBColorSpace;
    const riftGeo = trackGeo(new THREE.PlaneGeometry(7.2, 6.2));
    riftGeo.rotateX(-Math.PI / 2);
    riftDecalMat = trackMat(new THREE.MeshBasicMaterial({
      map: riftTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    riftDecal = new THREE.Mesh(riftGeo, riftDecalMat);
    riftDecal.position.set(0, 0.0018, 0.02);
    riftDecal.visible = false;
    scene.add(riftDecal);
  }

  const roomGroup = new THREE.Group();
  roomGroup.name = 'corner-room-stylized';
  scene.add(roomGroup);

  const wallBackTex = trackTex(makeWallTexture('#352e70', '#594ca8', 0.14));
  wallBackTex.repeat.set(3, 2);
  const wallSideTex = trackTex(makeWallTexture('#2a235e', '#4a3e94', 0.17));
  wallSideTex.repeat.set(4, 2);
  const deskWoodTex = trackTex(makeDeskTexture());
  const floorWoodTex = trackTex(makeFloorTexture());

  const matBackWall    = mToon('#ffffff', { map: wallBackTex });
  const matSideWallL   = mToon('#d8d4f0', { map: wallSideTex });
  const matSideWallR   = mToon('#e8e4ff', { map: wallSideTex });
  const matCeiling     = mToon('#171336');
  const matFloor       = mToon('#ffffff', { map: floorWoodTex });
  const matTrimDark    = mToon('#130f2e');
  const matSoffit      = mToon('#362c75');
  const matDeskTop     = mToon('#ffffff', { map: deskWoodTex });
  const matDeskEdge    = mToon('#4d3f9c');
  const matDeskLeg     = mToon('#221c4b');
  const matCabinet     = mToon('#2f2763');
  const matMatRim      = mToon('#0c091c');
  const matPadDark     = mToon('#161430');
  const matTape        = mToon('#5e6db5');
  const matWinFrame    = mToon('#131030');
  const matWinSill     = mToon('#3c317a');
  const matBlind       = mToon('#313b7a');
  const matChassisDark = mToon('#1e244d');
  const matChassisRear = mToon('#2b336b');
  const matBezel       = mToon('#131736');
  const matRubber      = mToon('#14172f');
  const matMetal       = mStd('#7382bd', { roughness: 0.28, metalness: 0.72, envMapIntensity: 0.9 });
  const matPropSlate   = mToon('#3a4580');
  const matPropPlum    = mToon('#4b338a');
  const matPropTeal    = mToon('#227c99');
  const matPropCyan    = mToon('#22badb');
  const matPropAmber   = mToon('#e0a040');
  const matPropCream   = mToon('#e4dced');
  const matPropLeaf    = mToon('#26a396');
  const matCord        = mToon('#14152e');
  const matChairFabric = mToon('#3e357c');
  const matChairMetal  = mStd('#353c66', { roughness: 0.36, metalness: 0.55, envMapIntensity: 0.6 });
  const matCyanGlow    = mBasic('#00e5ff');
  const matAmberGlow   = mBasic('#ffc86b');
  const matCyanWash    = mBasic('#00e5ff', { transparent: true, opacity: 0.11, depthWrite: false });
  const matVioletWash  = mBasic('#8e4dff', { transparent: true, opacity: 0.14, depthWrite: false });

  const glCanvas = document.createElement('canvas'); glCanvas.width = 128; glCanvas.height = 128;
  const gx = glCanvas.getContext('2d');
  const gg = gx.createLinearGradient(0, 0, 128, 128);
  gg.addColorStop(0.00, 'rgba(180,245,255,0)');
  gg.addColorStop(0.28, 'rgba(180,245,255,0.16)');
  gg.addColorStop(0.36, 'rgba(255,255,255,0.22)');
  gg.addColorStop(0.45, 'rgba(180,245,255,0.03)');
  gg.addColorStop(1.00, 'rgba(180,245,255,0)');
  gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128);
  const glassTex = trackTex(new THREE.CanvasTexture(glCanvas));
  glassTex.colorSpace = THREE.SRGBColorSpace;
  const matScreenGlass = trackMat(new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, opacity: 0.44, depthWrite: false }));

  const wallZ = -7.2, wallLeftX = -11.5, wallRightX = 12.5, wallFrontZ = 25.0;
  const floorY = -4.6, wallTopY = 13.2, wallH = wallTopY - floorY, wallT = 0.48;
  const sideLen = wallFrontZ - wallZ, roomW = wallRightX - wallLeftX;
  const roomCX = (wallLeftX + wallRightX) / 2, sideCZ = (wallZ + wallFrontZ) / 2;

  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(48, 46)), matFloor, [roomCX, floorY, 8.0], [-Math.PI / 2, 0, 0]);
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(roomW + 4, sideLen + 4)), matCeiling, [roomCX, wallTopY - 0.1, sideCZ], [Math.PI / 2, 0, 0]);

  const winX0 = -9.6, winX1 = -2.5, winY0 = 1.5, winY1 = 7.6;
  const winW = winX1 - winX0, winH = winY1 - winY0;
  const winCX = (winX0 + winX1) / 2, winCY = (winY0 + winY1) / 2, backZ = wallZ - wallT / 2;

  addBox(roomGroup, winX0 - wallLeftX, wallH, wallT, matBackWall, [(wallLeftX + winX0) / 2, floorY + wallH / 2, backZ]);
  addBox(roomGroup, wallRightX - winX1, wallH, wallT, matBackWall, [(winX1 + wallRightX) / 2, floorY + wallH / 2, backZ]);
  addBox(roomGroup, winW, winY0 - floorY, wallT, matBackWall, [winCX, floorY + (winY0 - floorY) / 2, backZ]);
  addBox(roomGroup, winW, wallTopY - winY1, wallT, matBackWall, [winCX, winY1 + (wallTopY - winY1) / 2, backZ]);

  addBox(roomGroup, roomW, 0.26, 0.14, matSoffit, [roomCX, 0.90, wallZ + 0.07]);
  addBox(roomGroup, roomW, 0.72, 0.22, matTrimDark, [roomCX, floorY + 0.36, wallZ + 0.11]);
  addBox(roomGroup, roomW + 0.8, 0.84, 0.82, matSoffit, [roomCX, 9.45, wallZ + 0.40]);
  addBox(roomGroup, 0.44, wallH, 0.44, matTrimDark, [wallLeftX + 0.06, floorY + wallH / 2, wallZ + 0.08]);
  addBox(roomGroup, 0.44, wallH, 0.44, matTrimDark, [wallRightX - 0.06, floorY + wallH / 2, wallZ + 0.08]);

  addBox(roomGroup, wallT, wallH, sideLen, matSideWallL, [wallLeftX - wallT / 2, floorY + wallH / 2, sideCZ]);
  addBox(roomGroup, 0.22, 0.72, sideLen, matTrimDark, [wallLeftX + 0.11, floorY + 0.36, sideCZ]);
  addBox(roomGroup, 0.14, 0.26, sideLen, matSoffit, [wallLeftX + 0.07, 0.90, sideCZ]);
  addBox(roomGroup, 0.72, 0.84, sideLen, matSoffit, [wallLeftX + 0.34, 9.45, sideCZ]);

  addBox(roomGroup, wallT, wallH, sideLen, matSideWallR, [wallRightX + wallT / 2, floorY + wallH / 2, sideCZ]);
  addBox(roomGroup, 0.22, 0.72, sideLen, matTrimDark, [wallRightX - 0.11, floorY + 0.36, sideCZ]);
  addBox(roomGroup, 0.14, 0.26, sideLen, matSoffit, [wallRightX - 0.07, 0.90, sideCZ]);
  addBox(roomGroup, 0.72, 0.84, sideLen, matSoffit, [wallRightX - 0.34, 9.45, sideCZ]);

  const frameT = 0.26, frameD = 0.76, frameZ = wallZ - 0.16;
  addBox(roomGroup, winW + frameT * 2, frameT, frameD, matWinFrame, [winCX, winY1 + frameT / 2, frameZ]);
  addBox(roomGroup, winW + frameT * 2, frameT, frameD, matWinFrame, [winCX, winY0 - frameT / 2, frameZ]);
  addBox(roomGroup, frameT, winH, frameD, matWinFrame, [winX0 - frameT / 2, winCY, frameZ]);
  addBox(roomGroup, frameT, winH, frameD, matWinFrame, [winX1 + frameT / 2, winCY, frameZ]);
  addRBox(roomGroup, winW + 1.1, 0.26, 1.12, 0.05, matWinSill, [winCX, winY0 - 0.19, wallZ + 0.24]);
  addContactShadow(roomGroup, winX1 - 0.85, winY0 - 0.055, wallZ + 0.35, 0.76, 0.76);
  addMesh(roomGroup, trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(0.28, 0.38),
    new THREE.Vector2(0.30, 0.44), new THREE.Vector2(0.24, 0.44), new THREE.Vector2(0.22, 0.32), new THREE.Vector2(0, 0.32),
  ], 14)), matPropCream, [winX1 - 0.85, winY0 - 0.06, wallZ + 0.35]);
  for (const [fx, fz, rz, rx] of [[0, 0, 0.12, 0], [-0.14, 0.08, 0.55, 0.2], [0.14, -0.06, -0.5, -0.2]]) {
    addMesh(roomGroup, trackGeo(new THREE.ConeGeometry(0.14, 0.48, 5)), matPropLeaf, [winX1 - 0.85 + fx, winY0 + 0.44, wallZ + 0.35 + fz], [rx, 0, rz]);
  }
  addBox(roomGroup, 0.17, winH, 0.20, matWinFrame, [winX0 + winW * 0.46, winCY, wallZ - 0.15], [0, 0, 0.015]);
  addBox(roomGroup, winW, 0.16, 0.20, matWinFrame, [winCX, winY0 + winH * 0.38, wallZ - 0.15]);
  const blindSlatGeo = trackGeo(new RoundedBoxGeometry(winW - 0.16, 0.06, 0.28, 1, 0.018));
  for (let b = 0; b < 5; b++) addMesh(roomGroup, blindSlatGeo, matBlind, [winCX, winY1 - 0.26 - b * 0.32, wallZ - 0.12], [0.42, 0, 0]);
  addBox(roomGroup, 0.03, 1.55, 0.03, matMetal, [winX0 + 1.15, winY1 - 0.88, wallZ - 0.04]);
  addBox(roomGroup, 0.03, 1.55, 0.03, matMetal, [winX1 - 1.15, winY1 - 0.88, wallZ - 0.04]);
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(winW, winH)), matCyanWash, [winCX, winCY, wallZ - 0.50], [0, 0, 0], false, { dynamic: true });
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(winW, winH)), matScreenGlass, [winCX, winCY, wallZ - 0.46], [0, 0, 0], false, { dynamic: true });

  const drapeGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.30, 7.0, 12));
  const drapeMat = mToon('#32266b');
  for (let d = 0; d < 3; d++) {
    addMesh(roomGroup, drapeGeo, drapeMat, [winX0 - 0.92 + d * 0.30, winCY + 0.08, wallZ + 0.22 + (d % 2) * 0.10], [0, 0, -0.02 + d * 0.01]);
  }

  const windowFillLight = new THREE.PointLight(0x6fc4ff, 30, 16, 2);
  windowFillLight.position.set(-6.05, 4.45, -5.65);
  windowFillLight.castShadow = false;
  scene.add(windowFillLight);
  disposables.push(windowFillLight);

  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 256; skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  const sg = skyCtx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, '#090c26'); sg.addColorStop(0.50, '#181e54');
  sg.addColorStop(0.80, '#2e2770'); sg.addColorStop(1.0, '#16668a');
  skyCtx.fillStyle = sg; skyCtx.fillRect(0, 0, 256, 256);
  skyCtx.fillStyle = 'rgba(217, 248, 255, 0.45)';
  for (let i = 0; i < 24; i++) {
    skyCtx.beginPath(); skyCtx.arc((i * 53 + 17) % 256, (i * 37 + 11) % 140, 1 + (i % 2), 0, Math.PI * 2); skyCtx.fill();
  }
  const skyTex = trackTex(new THREE.CanvasTexture(skyCanvas));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(winW + 7.5, winH + 5.5)), mBasic('#ffffff', { map: skyTex }), [winCX, winCY + 0.1, -12.6]);
  addMesh(roomGroup, trackGeo(new THREE.CircleGeometry(0.78, 24)), mBasic('#d9f8ff'), [winCX - 1.55, winCY + 1.35, -12.0]);
  addMesh(roomGroup, trackGeo(new THREE.CircleGeometry(1.4, 24)), mBasic('#00e5ff', { transparent: true, opacity: 0.13, depthWrite: false }), [winCX - 1.55, winCY + 1.35, -12.05], [0, 0, 0], false, { dynamic: true });

  const matCityFar = mBasic('#1a1540'), matCityMid = mBasic('#121233'), matCityNear = mBasic('#0a0c24');
  const addTower = (x, w, h, z, tilt, mat, wins = []) => {
    const grp = new THREE.Group();
    grp.position.set(x, winY0 - 1.0, z);
    grp.rotation.z = tilt;
    addBox(grp, w, h, 0.24, mat, [0, h / 2, 0]);
    for (const [wx, wy, wm] of wins) addBox(grp, 0.24, 0.16, 0.04, wm, [wx, wy, 0.14]);
    roomGroup.add(grp);
  };
  addTower(-10.4, 1.9, 5.4, -11.4, 0.04, matCityFar); addTower(-8.1, 1.8, 6.8, -11.4, -0.03, matCityFar);
  addTower(-6.0, 1.5, 4.9, -11.4, 0.05, matCityFar); addTower(-4.0, 2.1, 6.3, -11.4, -0.03, matCityFar); addTower(-1.8, 2.0, 5.2, -11.4, 0.04, matCityFar);
  addTower(-9.4, 1.6, 4.5, -10.1, -0.03, matCityMid, [[0.1, 1.6, matCyanGlow]]);
  addTower(-7.2, 1.7, 5.4, -10.1, 0.03, matCityMid, [[-0.25, 2.0, matCyanGlow], [0.3, 3.0, matAmberGlow]]);
  addTower(-5.1, 1.4, 4.1, -10.1, -0.05, matCityMid, [[0.0, 1.8, matAmberGlow]]);
  addTower(-3.1, 1.8, 4.9, -10.1, 0.04, matCityMid, [[-0.3, 2.5, matCyanGlow], [0.28, 1.4, matCyanGlow]]);
  addTower(-8.6, 1.5, 3.4, -8.8, 0.03, matCityNear, [[-0.2, 1.2, matAmberGlow], [0.25, 1.8, matCyanGlow]]);
  addTower(-6.6, 1.7, 4.2, -8.8, -0.04, matCityNear, [[-0.35, 1.4, matCyanGlow], [0.28, 1.4, matCyanGlow], [0.1, 2.3, matAmberGlow], [-0.2, 2.8, matCyanGlow]]);
  addTower(-4.7, 1.35, 3.1, -8.8, 0.05, matCityNear, [[0.0, 1.1, matCyanGlow], [0.2, 1.9, matAmberGlow]]);
  addTower(-2.9, 1.7, 3.9, -8.8, -0.03, matCityNear, [[-0.28, 1.5, matAmberGlow], [0.25, 2.2, matCyanGlow]]);

  const deskW = 19.6, deskD = 9.2, deskH = 0.50, deskZ = -2.2;
  addRBox(roomGroup, deskW, deskH, deskD, 0.07, matDeskTop, [0, deskTopY - deskH / 2, deskZ], [0, 0, 0], true, 2, { dynamic: true });
  addRBox(roomGroup, deskW + 0.14, 0.16, 0.18, 0.04, matDeskEdge, [0, deskTopY - 0.10, deskZ + deskD / 2 + 0.03], [0, 0, 0], false, 2, { outlineScale: 1.012 });
  addRBox(roomGroup, 0.18, 0.16, deskD + 0.14, 0.04, matDeskEdge, [-deskW / 2 - 0.03, deskTopY - 0.10, deskZ]);
  addRBox(roomGroup, 0.18, 0.16, deskD + 0.14, 0.04, matDeskEdge, [ deskW / 2 + 0.03, deskTopY - 0.10, deskZ]);

  const apronBotY = deskTopY - deskH;
  addBox(roomGroup, deskW - 1.4, 0.36, deskD - 1.4, matDeskLeg, [0, apronBotY - 0.18, deskZ - 0.1]);
  const legH = apronBotY - floorY, legY = floorY + legH / 2;
  const legGeo = trackGeo(new RoundedBoxGeometry(0.48, legH, 0.54, 1, 0.06));
  addMesh(roomGroup, legGeo, matDeskLeg, [-8.5, legY, 1.4],  [0, 0, -0.05]);
  addMesh(roomGroup, legGeo, matDeskLeg, [-8.6, legY, -5.8], [0, 0, -0.04]);
  addMesh(roomGroup, legGeo, matDeskLeg, [ 8.5, legY, 1.4],  [0, 0,  0.05]);
  addMesh(roomGroup, legGeo, matDeskLeg, [ 8.6, legY, -5.8], [0, 0,  0.04]);
  addBox(roomGroup, 16.8, 0.34, 0.38, matDeskLeg, [0, floorY + 0.95, -5.8]);
  addContactShadow(roomGroup, -8.5, floorY + 0.025, 1.4, 1.6, 1.6);
  addContactShadow(roomGroup,  8.5, floorY + 0.025, 1.4, 1.6, 1.6);
  addContactShadow(roomGroup,  6.4, floorY + 0.025, -2.0, 5.2, 7.6);
  addRBox(roomGroup, 3.6, legH - 0.25, 6.2, 0.08, matCabinet, [6.4, floorY + (legH - 0.25) / 2, -2.0]);
  for (const dy of [1.05, 2.75]) {
    addRBox(roomGroup, 3.12, 1.46, 0.16, 0.04, matPropSlate, [6.4, floorY + dy, 1.12]);
    addBox(roomGroup, 0.96, 0.10, 0.10, matMetal, [6.4, floorY + dy + 0.16, 1.28]);
    addBox(roomGroup, 0.10, 0.10, 0.14, matMetal, [5.98, floorY + dy + 0.16, 1.22]);
    addBox(roomGroup, 0.10, 0.10, 0.14, matMetal, [6.82, floorY + dy + 0.16, 1.22]);
  }

  const deskProps = new THREE.Group();
  deskProps.name = 'desk-props';
  deskProps.position.y = deskTopY;
  roomGroup.add(deskProps);

  const lampGroup = new THREE.Group();
  lampGroup.position.set(-6.85, 0, -4.15);
  lampGroup.rotation.y = 0.52;
  addContactShadow(deskProps, -6.85, 0.002, -4.15, 2.7, 2.7);
  addMesh(lampGroup, trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.96, 0), new THREE.Vector2(0.94, 0.10),
    new THREE.Vector2(0.76, 0.24), new THREE.Vector2(0.46, 0.30), new THREE.Vector2(0, 0.30),
  ], 22)), matPropPlum, [0, 0, 0], [0, 0, 0], false, { outlineScale: 1.035 });
  addRBox(lampGroup, 0.28, 0.11, 0.26, 0.03, matPropAmber, [0.40, 0.28, 0.20]);
  addMesh(lampGroup, trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 16)), matMetal, [0, 0.34, 0], [Math.PI / 2, 0, 0]);

  const arm1 = new THREE.Group(); arm1.position.set(0, 0.34, 0); arm1.rotation.z = 0.34;
  addRBox(arm1, 0.14, 2.15, 0.10, 0.03, matPropSlate, [0, 1.075, -0.10]);
  addRBox(arm1, 0.14, 2.15, 0.10, 0.03, matPropSlate, [0, 1.075,  0.10]);
  addBox(arm1, 0.12, 0.10, 0.22, matMetal, [0, 1.08, 0]);
  lampGroup.add(arm1);

  addMesh(lampGroup, trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.34, 22)), matPropAmber, [-0.71, 2.30, 0], [Math.PI / 2, 0, 0], false, { outlineScale: 1.055 });
  addMesh(lampGroup, trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.40, 14)), matMetal, [-0.71, 2.30, 0], [Math.PI / 2, 0, 0]);

  const arm2 = new THREE.Group(); arm2.position.set(-0.71, 2.30, 0); arm2.rotation.z = -0.80;
  addRBox(arm2, 0.18, 2.24, 0.18, 0.04, matPropSlate, [0, 1.12, 0]);
  lampGroup.add(arm2);
  addMesh(lampGroup, trackGeo(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 16)), matMetal, [0.84, 3.80, 0], [Math.PI / 2, 0, 0]);

  const matBulb = mBasic('#ffc86b');
  const shadePivot = new THREE.Group();
  shadePivot.position.set(0.88, 3.74, 0.0);
  shadePivot.rotation.z = 0.84;
  const shadeGeo = trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.56), new THREE.Vector2(0.24, 0.56), new THREE.Vector2(0.32, 0.46),
    new THREE.Vector2(0.38, 0.24), new THREE.Vector2(0.88, -0.46), new THREE.Vector2(0.95, -0.50),
    new THREE.Vector2(0.94, -0.55), new THREE.Vector2(0.84, -0.55), new THREE.Vector2(0.79, -0.47),
    new THREE.Vector2(0.31, 0.22), new THREE.Vector2(0.22, 0.40), new THREE.Vector2(0.0, 0.42),
  ], 24));
  addMesh(shadePivot, shadeGeo, matPropPlum);
  const shadeOutlineGeo = trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.595), new THREE.Vector2(0.26, 0.595), new THREE.Vector2(0.355, 0.48),
    new THREE.Vector2(0.415, 0.255), new THREE.Vector2(0.92, -0.45), new THREE.Vector2(0.985, -0.505),
    new THREE.Vector2(0.975, -0.575),
  ].reverse(), 24));
  const shadeOutline = new THREE.Mesh(shadeOutlineGeo, matOutline);
  shadePivot.add(shadeOutline);
  outlineMeshes.push(shadeOutline);
  addMesh(shadePivot, trackGeo(new THREE.TorusGeometry(0.89, 0.045, 10, 26)), matPropAmber, [0, -0.52, 0], [Math.PI / 2, 0, 0]);
  addMesh(shadePivot, trackGeo(new THREE.SphereGeometry(0.26, 14, 12)), matBulb, [0, -0.05, 0]);
  lampGroup.add(shadePivot);

  const lampCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.09, -0.25), new THREE.Vector3(-1.45, 0.06, -0.95),
    new THREE.Vector3(-2.37, 0.03, -2.28), new THREE.Vector3(-2.42, -0.60, -2.31),
  ]);
  addMesh(lampGroup, trackGeo(new THREE.TubeGeometry(lampCordCurve, 14, 0.042, 6, false)), matCord);

  const poolCanvas = document.createElement('canvas'); poolCanvas.width = 128; poolCanvas.height = 128;
  const px = poolCanvas.getContext('2d');
  const pg = px.createRadialGradient(64, 64, 8, 64, 64, 62);
  pg.addColorStop(0, 'rgba(255, 198, 107, 0.34)'); pg.addColorStop(0.55, 'rgba(255, 180, 90, 0.12)'); pg.addColorStop(1, 'rgba(255, 180, 90, 0)');
  px.fillStyle = pg; px.fillRect(0, 0, 128, 128);
  const poolTex = trackTex(new THREE.CanvasTexture(poolCanvas)); poolTex.colorSpace = THREE.SRGBColorSpace;
  const matPool = mBasic('#ffffff', { map: poolTex, transparent: true, depthWrite: false });
  addMesh(lampGroup, trackGeo(new THREE.PlaneGeometry(4.4, 4.4)), matPool, [1.15, 0.004, 0.35], [-Math.PI / 2, 0, 0], false, { dynamic: true });
  deskProps.add(lampGroup);
  addHotspot('lamp', lampGroup, [[[2.1, 0.45, 2.1], [0, 0.2, 0]], [[1.0, 2.0, 0.6], [-0.35, 1.3, 0]], [[1.9, 1.7, 0.6], [0.1, 3.0, 0]], [[2.2, 1.9, 1.9], [1.1, 3.7, 0]]], [shadePivot]);

  const lampLight = new THREE.PointLight(0xffc478, 26, 11, 2);
  lampLight.position.set(-5.55, 2.65, -4.35);
  lampLight.castShadow = false;
  scene.add(lampLight);
  disposables.push(lampLight);

  const hpGroup = new THREE.Group();
  hpGroup.position.set(-5.75, 0, -0.55);
  hpGroup.rotation.y = 0.44;
  addContactShadow(deskProps, -5.75, 0.002, -0.55, 1.85, 1.70, 0.44);
  addRBox(hpGroup, 0.96, 0.12, 0.94, 0.04, matChassisDark, [0, 0.06, 0]);
  addRBox(hpGroup, 0.14, 1.32, 0.14, 0.035, matMetal, [0, 0.76, -0.14]);
  addRBox(hpGroup, 0.56, 0.10, 0.28, 0.04, matPropCyan, [0, 1.42, 0.00]);
  addMesh(hpGroup, trackGeo(new THREE.TorusGeometry(0.54, 0.10, 12, 24, Math.PI)), matPropPlum, [0, 1.08, 0.02], [0, 0, 0], false, { outlineScale: 1.045 });
  addMesh(hpGroup, trackGeo(new THREE.TorusGeometry(0.46, 0.052, 8, 22, Math.PI)), matRubber, [0, 1.08, 0.02]);
  for (const sx of [-0.52, 0.52]) {
    const cupShell = new THREE.Group();
    cupShell.position.set(sx, 0.92, 0.02);
    addMesh(cupShell, trackGeo(new THREE.CylinderGeometry(0.32, 0.35, 0.24, 18)), matChassisDark, [sx < 0 ? -0.04 : 0.04, 0, 0], [0, 0, Math.PI / 2], false, { outlineScale: 1.055 });
    addMesh(cupShell, trackGeo(new THREE.TorusGeometry(0.24, 0.085, 10, 20)), matRubber, [sx < 0 ? 0.11 : -0.11, 0, 0], [0, Math.PI / 2, 0]);
    addMesh(cupShell, trackGeo(new THREE.TorusGeometry(0.21, 0.032, 8, 20)), sx < 0 ? matPropCyan : matPropAmber, [sx < 0 ? -0.17 : 0.17, 0, 0], [0, Math.PI / 2, 0]);
    hpGroup.add(cupShell);
  }
  deskProps.add(hpGroup);
  addHotspot('headphones', hpGroup, [[[1.5, 1.75, 1.1], [0, 0.85, 0]]]);

  const mugGroup = new THREE.Group();
  mugGroup.position.set(-7.35, 0, -1.55);
  addContactShadow(deskProps, -7.35, 0.002, -1.55, 1.45, 1.45);
  addMesh(mugGroup, trackGeo(new THREE.CylinderGeometry(0.48, 0.50, 0.05, 22)), matPropPlum, [0, 0.025, 0]);
  addMesh(mugGroup, trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0.05), new THREE.Vector2(0.30, 0.05), new THREE.Vector2(0.35, 0.68),
    new THREE.Vector2(0.36, 0.72), new THREE.Vector2(0.32, 0.75), new THREE.Vector2(0.28, 0.72),
    new THREE.Vector2(0.26, 0.14), new THREE.Vector2(0, 0.14),
  ], 22)), matPropCream, [0, 0, 0], [0, 0, 0], false, { outlineScale: 1.045 });
  addMesh(mugGroup, trackGeo(new THREE.CircleGeometry(0.28, 18)), mStd('#1c120e', { roughness: 0.18, metalness: 0.08 }), [0, 0.60, 0], [-Math.PI / 2, 0, 0]);
  addMesh(mugGroup, trackGeo(new THREE.TorusGeometry(0.19, 0.052, 10, 18, Math.PI)), matPropAmber, [-0.33, 0.40, 0], [0, 0, Math.PI / 2]);
  deskProps.add(mugGroup);
  addHotspot('mug', mugGroup, [[[1.3, 1.2, 1.3], [0, 0.55, 0]]], [mugGroup]);

  const steamCanvas = document.createElement('canvas'); steamCanvas.width = 64; steamCanvas.height = 64;
  const stx = steamCanvas.getContext('2d');
  const steamGrad = stx.createRadialGradient(32, 32, 2, 32, 32, 30);
  steamGrad.addColorStop(0, 'rgba(255, 244, 224, 0.8)'); steamGrad.addColorStop(1, 'rgba(255, 244, 224, 0)');
  stx.fillStyle = steamGrad; stx.fillRect(0, 0, 64, 64);
  const steamTex = trackTex(new THREE.CanvasTexture(steamCanvas));
  const steam = Array.from({ length: 6 }, (_, i) => {
    const puff = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })));
    puff.visible = false;
    puff.userData.offset = i / 6;
    mugGroup.add(puff);
    return puff;
  });

  const cupGroup = new THREE.Group();
  const [cupX, cupZ] = portraitLayout ? [-4.95, -4.05] : [-8.35, 0.55];
  cupGroup.position.set(cupX, 0, cupZ);
  addContactShadow(deskProps, cupX, 0.002, cupZ, 1.45, 1.45);
  addMesh(cupGroup, trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.38, 0), new THREE.Vector2(0.45, 0.90),
    new THREE.Vector2(0.46, 0.96), new THREE.Vector2(0.41, 0.98), new THREE.Vector2(0.37, 0.94),
    new THREE.Vector2(0.32, 0.12), new THREE.Vector2(0, 0.12),
  ], 18)), matPropSlate);
  addMesh(cupGroup, trackGeo(new THREE.TorusGeometry(0.43, 0.04, 8, 22)), matPropCyan, [0, 0.95, 0], [Math.PI / 2, 0, 0]);
  for (const [px0, pz0, rz, rx, pm, h, py] of [
    [-0.12, 0.06, 0.24, -0.14, matPropAmber, 1.401, 0.814], [0.14, -0.06, -0.20, 0.16, matPropCream, 1.338, 0.787],
    [0.02, 0.12, 0.08, 0.30, matPropTeal, 1.427, 0.819], [-0.04, -0.12, -0.12, -0.26, matPropPlum, 1.323, 0.775],
  ]) {
    const pgGrp = new THREE.Group(); pgGrp.position.set(px0, py, pz0); pgGrp.rotation.set(rx, 0, rz);
    addMesh(pgGrp, trackGeo(new THREE.CylinderGeometry(0.055, 0.05, h, 8)), pm);
    addMesh(pgGrp, trackGeo(new THREE.ConeGeometry(0.055, 0.18, 8)), matPropCream, [0, h / 2 + 0.09, 0]);
    cupGroup.add(pgGrp);
  }
  deskProps.add(cupGroup);

  const toolGroup = new THREE.Group();
  toolGroup.position.set(-7.02, 0, 1.48);
  toolGroup.rotation.y = 0.04;
  addContactShadow(deskProps, -7.02, 0.002, 1.48, 2.8, 1.5, 0.04);
  addRBox(toolGroup, 2.38, 0.04, 0.36, 0.012, matPropAmber, [0, 0.02, 0]);
  addRBox(toolGroup, 0.56, 0.13, 0.32, 0.03, matPropCream, [0.48, 0.065, -0.44], [0, -0.25, 0]);
  addRBox(toolGroup, 0.24, 0.14, 0.34, 0.025, matPropTeal, [0.335, 0.07, -0.477], [0, -0.25, 0]);
  const marker = new THREE.Group(); marker.position.set(-0.3, 0.07, 0.42); marker.rotation.set(0, -0.18, Math.PI / 2);
  addMesh(marker, trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 10)), matPropCyan);
  addMesh(marker, trackGeo(new THREE.CylinderGeometry(0.076, 0.076, 0.32, 10)), matChassisDark, [0, 0.62, 0]);
  toolGroup.add(marker);
  deskProps.add(toolGroup);

  const drawSketchPaperBase = (ctx, w, h, seed = 1, bg = '#eae2d2') => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(255,252,244,0.18)');
    vg.addColorStop(1, 'rgba(130,118,98,0.18)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const sx = ((seed * 97 + i * 131) % 80 + 10) / 100 * w;
      const sy = ((seed * 61 + i * 193) % 80 + 10) / 100 * h;
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, w * 0.14);
      sg.addColorStop(0, 'rgba(72, 68, 78, 0.08)');
      sg.addColorStop(1, 'rgba(72, 68, 78, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - w * 0.16, sy - w * 0.16, w * 0.32, w * 0.32);
    }
    ctx.fillStyle = 'rgba(70, 62, 54, 0.10)';
    for (let i = 0; i < 120; i++) {
      const px = ((seed * 53 + i * 79) % 1000) / 1000 * w;
      const py = ((seed * 37 + i * 173) % 1000) / 1000 * h;
      ctx.fillRect(px, py, 1.5, 1.5);
    }
  };
  const sketchStroke = (ctx, x0, y0, x1, y1, color = '#2b2936', lw = 2, passes = 2, jitter = 1.6) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let p = 0; p < passes; p++) {
      ctx.lineWidth = p === 0 ? lw : Math.max(0.8, lw * 0.65);
      ctx.globalAlpha = p === 0 ? 0.86 : 0.42;
      const j = (p + 1) * jitter;
      const mx = (x0 + x1) * 0.5 + ((x0 * 13 + y1 * 7 + p * 19) % 5 - 2) * j * 0.45;
      const my = (y0 + y1) * 0.5 + ((y0 * 11 + x1 * 5 + p * 23) % 5 - 2) * j * 0.45;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    }
    ctx.restore();
  };
  const sketchOval = (ctx, cx, cy, rx, ry, color, lw = 1.6, alpha = 0.55) => {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx + 1.4, cy - 1.1, rx * 1.02, ry * 0.98, 0.06, 0.2, Math.PI * 2.1); ctx.stroke();
    ctx.restore();
  };
  const sketchHatch = (ctx, x, y, w, h, step, color = 'rgba(42,40,52,0.34)', lw = 1.2) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    for (let i = -h; i < w + h; i += step) {
      ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h * 0.55, y); ctx.stroke();
    }
    ctx.restore();
  };

  const drawSheetA = (ctx, w, h) => {
    drawSketchPaperBase(ctx, w, h, 3, '#ece5d8');
    ctx.strokeStyle = 'rgba(72, 118, 168, 0.22)'; ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 24; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(182, 84, 92, 0.28)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(52, 0); ctx.lineTo(52, h); ctx.stroke();
    ctx.fillStyle = 'rgba(42, 38, 56, 0.78)';
    ctx.font = 'italic 22px "Segoe Print", "Bradley Hand", cursive';
    ctx.fillText('to-do:', 68, 60);
    sketchStroke(ctx, 68, 66, 152, 68, '#36324a', 2, 1, 1);
    const items = ['ink panels 1-3', 'sharpen 2B lead', 'buy fineliner', 'fix scan crop', 'desk lamps?'];
    ctx.font = '18px "Segoe Print", "Bradley Hand", cursive';
    items.forEach((t, i) => {
      const yy = 112 + i * 54;
      ctx.strokeStyle = '#3d3952'; ctx.lineWidth = 2; ctx.strokeRect(68, yy - 15, 16, 16);
      if (i < 2) { sketchStroke(ctx, 69, yy - 8, 76, yy - 2, '#2d5c88', 2.4, 1); sketchStroke(ctx, 76, yy - 2, 88, yy - 18, '#2d5c88', 2.4, 1); }
      ctx.fillStyle = i < 2 ? 'rgba(62,58,76,0.48)' : 'rgba(42,38,56,0.78)';
      ctx.fillText(t, 96, yy);
      if (i < 2) sketchStroke(ctx, 94, yy - 6, 224, yy - 5, 'rgba(62,58,76,0.45)', 1.5, 1);
    });
    ctx.strokeStyle = 'rgba(42, 38, 56, 0.35)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(68, h - 104, w - 110, 68);
    sketchStroke(ctx, 88, h - 54, w - 80, h - 86, 'rgba(64, 118, 168, 0.35)', 1.8, 1);
  };

  const drawSheetB = (ctx, w, h) => {
    drawSketchPaperBase(ctx, w, h, 7, '#e8dfd0');
    const blue = 'rgba(68, 128, 192, 0.42)';
    const lead = '#2c2934';
    const soft = 'rgba(54, 50, 62, 0.34)';

    ctx.fillStyle = 'rgba(44, 41, 52, 0.72)';
    ctx.font = 'italic 20px "Segoe Print", "Bradley Hand", cursive';
    ctx.fillText('cowl study — draft 2', 28, 36);
    sketchStroke(ctx, 28, 42, 232, 44, soft, 1.5, 1);

    const fx = 148, fy = 198;
    sketchOval(ctx, fx, fy - 14, 68, 76, blue, 1.6, 0.56);
    sketchStroke(ctx, fx, fy - 134, fx, fy + 106, blue, 1.3, 1);
    sketchStroke(ctx, fx - 92, fy - 18, fx + 92, fy - 18, blue, 1.3, 1);
    sketchStroke(ctx, fx - 82, fy + 38, fx + 82, fy + 38, blue, 1.1, 1);
    ctx.save(); ctx.strokeStyle = lead; ctx.lineWidth = 3.0; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(fx - 64, fy - 24);
    ctx.lineTo(fx - 68, fy - 122); ctx.lineTo(fx - 40, fy - 70);
    ctx.quadraticCurveTo(fx, fy - 86, fx + 40, fy - 70);
    ctx.lineTo(fx + 68, fy - 122); ctx.lineTo(fx + 64, fy - 24);
    ctx.quadraticCurveTo(fx + 68, fy + 48, fx + 42, fy + 76);
    ctx.lineTo(fx, fy + 94); ctx.lineTo(fx - 42, fy + 76);
    ctx.quadraticCurveTo(fx - 68, fy + 48, fx - 64, fy - 24);
    ctx.stroke();
    ctx.globalAlpha = 0.35; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(fx - 70, fy - 128); ctx.lineTo(fx - 36, fy - 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fx + 71, fy - 126); ctx.lineTo(fx + 35, fy - 64); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(34, 31, 44, 0.78)';
    ctx.beginPath();
    ctx.moveTo(fx - 64, fy - 20); ctx.lineTo(fx - 44, fy - 66); ctx.lineTo(fx + 44, fy - 66); ctx.lineTo(fx + 64, fy - 20);
    ctx.lineTo(fx + 52, fy + 26); ctx.lineTo(fx + 18, fy + 16); ctx.lineTo(fx, fy + 30); ctx.lineTo(fx - 18, fy + 16); ctx.lineTo(fx - 52, fy + 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eae2d2';
    ctx.beginPath(); ctx.moveTo(fx - 44, fy - 14); ctx.lineTo(fx - 12, fy - 4); ctx.lineTo(fx - 38, fy + 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(fx + 44, fy - 14); ctx.lineTo(fx + 12, fy - 4); ctx.lineTo(fx + 38, fy + 2); ctx.closePath(); ctx.fill();
    ctx.restore();
    sketchStroke(ctx, fx - 24, fy + 56, fx + 24, fy + 54, lead, 2.2, 2, 1);
    sketchStroke(ctx, fx - 12, fy + 68, fx + 12, fy + 67, soft, 1.6, 1);
    sketchHatch(ctx, fx + 14, fy + 22, 42, 60, 7, 'rgba(42,38,52,0.34)', 1.2);

    const tx = 368, ty = 324;
    sketchOval(ctx, tx, ty - 10, 74, 82, blue, 1.6, 0.56);
    ctx.save(); ctx.strokeStyle = blue; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.moveTo(tx - 24, ty - 118); ctx.quadraticCurveTo(tx - 58, ty - 8, tx - 32, ty + 98); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 88, ty - 26); ctx.quadraticCurveTo(tx - 32, ty - 8, tx + 84, ty - 20); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.strokeStyle = lead; ctx.lineWidth = 3.0; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tx - 58, ty - 12);
    ctx.lineTo(tx - 54, ty - 122); ctx.lineTo(tx - 32, ty - 72);
    ctx.quadraticCurveTo(tx + 8, ty - 92, tx + 42, ty - 74);
    ctx.lineTo(tx + 78, ty - 134); ctx.lineTo(tx + 72, ty - 24);
    ctx.quadraticCurveTo(tx + 76, ty + 46, tx + 42, ty + 84);
    ctx.lineTo(tx - 34, ty + 94); ctx.lineTo(tx - 62, ty + 48); ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(34, 31, 44, 0.80)';
    ctx.beginPath();
    ctx.moveTo(tx - 58, ty - 16); ctx.lineTo(tx - 40, ty - 70); ctx.lineTo(tx + 56, ty - 68);
    ctx.lineTo(tx + 70, ty - 20); ctx.lineTo(tx + 56, ty + 52); ctx.lineTo(tx + 10, ty + 62);
    ctx.lineTo(tx + 8, ty + 16); ctx.lineTo(tx - 34, ty + 20); ctx.lineTo(tx - 48, ty + 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eae2d2';
    ctx.beginPath(); ctx.moveTo(tx - 48, ty - 12); ctx.lineTo(tx - 28, ty - 2); ctx.lineTo(tx - 44, fy * 0 + ty + 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx + 8, ty - 6); ctx.lineTo(tx - 16, ty + 1); ctx.lineTo(tx + 4, ty + 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    sketchStroke(ctx, tx - 44, ty + 52, tx - 4, ty + 50, lead, 2.2, 2, 1);
    sketchHatch(ctx, tx + 8, ty + 12, 58, 72, 6, 'rgba(36,34,48,0.40)', 1.3);
    sketchStroke(ctx, tx + 62, ty + 52, tx + 116, ty + 108, lead, 2.8, 2);
    sketchStroke(ctx, tx - 42, ty + 90, tx - 92, ty + 118, soft, 2.0, 1);

    const gx = 140, gy = 486;
    ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = '#403c4a'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(gx - 54, gy - 10); ctx.lineTo(gx - 70, gy - 98); ctx.lineTo(gx - 30, gy - 54);
    ctx.quadraticCurveTo(gx + 6, gy - 68, gx + 40, gy - 50);
    ctx.lineTo(gx + 60, gy - 104); ctx.lineTo(gx + 54, gy - 10);
    ctx.lineTo(gx + 28, gy + 64); ctx.lineTo(gx - 12, gy + 74); ctx.lineTo(gx - 48, gy + 44); ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = blue; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(gx, gy - 8, 56, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    sketchStroke(ctx, gx + 54, gy - 96, gx + 88, gy - 118, '#a8343c', 2.0, 1);
    sketchStroke(ctx, gx + 88, gy - 118, gx + 74, gy - 114, '#a8343c', 2.0, 1);

    ctx.fillStyle = 'rgba(42, 38, 52, 0.72)';
    ctx.font = 'italic 18px "Segoe Print", "Bradley Hand", cursive';
    ctx.fillText('ears taller?', 226, 118);
    sketchStroke(ctx, 214, 108, 224, 114, soft, 1.4, 1);
    ctx.fillText('sharper brow', 284, 186);
    ctx.fillText('3/4 cheek', 252, 466);
    ctx.fillText('old tilt x', 74, 594);
    sketchStroke(ctx, 28, 336, 206, 338, 'rgba(68,128,192,0.28)', 1.2, 1);
    ctx.fillText('shadow edge ↓', 344, 540);
    sketchHatch(ctx, 326, 560, 130, 48, 8, 'rgba(42,38,52,0.20)', 1.0);
  };

  const drawSheetC = (ctx, w, h) => {
    drawSketchPaperBase(ctx, w, h, 11, '#e9e1d2');
    const blue = 'rgba(68, 128, 192, 0.44)';
    const lead = '#2c2934';
    const redMark = 'rgba(176, 44, 54, 0.52)';

    ctx.fillStyle = 'rgba(42, 38, 52, 0.62)';
    ctx.font = 'italic 17px "Segoe Print", "Bradley Hand", cursive';
    ctx.fillText('gesture thumbs', 24, 34);

    const drawPose = (px, py, mode) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(44, 41, 52, 0.20)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-58, -62, 116, 124);
      ctx.strokeStyle = 'rgba(44, 41, 52, 0.38)'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
      if (mode % 2 === 0) { ctx.beginPath(); ctx.moveTo(14, -28); ctx.lineTo(52, -62); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(-16, -24); ctx.lineTo(-54, -58); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.strokeStyle = blue; ctx.lineWidth = 2.0;
      const poses = [
        { arc: [-24, 36, 18, -28], head: [14, -26], torso: [4, -4, 0.45], limbs: [[10,-12, 38,-40], [4,-10, -24,-2], [-4,10, -22,30], [-2,10, 14,34], [14,34, 2,50]] },
        { arc: [-10, 32, 8, -22], head: [-2, -20], torso: [0, 4, -0.15], limbs: [[0,-6, -34,18], [0,-6, 30,22], [-4,18, -32,34], [-32,34, -18,48], [6,18, 34,36]] },
        { arc: [-38, 38, 34, -36], head: [20, -26], torso: [2, -2, 0.78], limbs: [[10,-14, 42,-42], [2,-8, -34,-2], [-8,12, -40,26], [-4,10, -18,38], [-18,38, -2,52]] },
        { arc: [0, -46, 0, 42], head: [0, 26], torso: [0, 0, 0.05], limbs: [[-6,8, -28,-12], [6,8, 28,-8], [-4,-14, -24,-40], [4,-14, 22,-42], [-24,-40, -8,-52]] },
        { arc: [-34, -34, 36, 38], head: [-20, -28], torso: [-6, -2, -0.62], limbs: [[-14,-12, -40,-2], [-4,-14, 24,-34], [6,14, 38,34], [-2,16, -24,38], [38,34, 46,44]] },
        { arc: [-26, 26, 26, -20], head: [18, -12], torso: [-2, 6, 0.92], limbs: [[10,-4, 36,-28], [6,2, -28,-22], [-14,14, -40,36], [-10,12, 16,38], [16,38, 28,22]] },
      ];
      const p = poses[mode];
      ctx.beginPath(); ctx.moveTo(p.arc[0], p.arc[1]); ctx.quadraticCurveTo(0, 0, p.arc[2], p.arc[3]); ctx.stroke();
      ctx.strokeStyle = lead; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (const [x0, y0, x1, y1] of p.limbs) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
      ctx.save(); ctx.translate(p.torso[0], p.torso[1]); ctx.rotate(p.torso[2]);
      ctx.fillStyle = mode % 2 === 0 ? 'rgba(176,44,54,0.22)' : 'rgba(44,41,52,0.14)';
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = lead; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(176,44,54,0.26)';
      ctx.beginPath(); ctx.arc(p.head[0], p.head[1], 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = lead; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#eae2d2'; ctx.fillRect(p.head[0] - 4, p.head[1] - 2, 3, 2); ctx.fillRect(p.head[0] + 1, p.head[1] - 2, 3, 2);
      ctx.restore();
    };

    const thumbCoords = [
      [196, 116], [332, 116], [438, 128],
      [112, 268], [248, 268], [386, 268],
    ];
    thumbCoords.forEach(([x, y], i) => drawPose(x, y, i));
    ctx.strokeStyle = redMark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(386, 268, 56, 0, Math.PI * 2); ctx.stroke();

    const hx = 368, hy = 508;
    sketchStroke(ctx, hx - 60, hy + 88, hx - 20, hy + 20, blue, 1.4, 1);
    ctx.save(); ctx.strokeStyle = lead; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 24, hy + 94); ctx.lineTo(hx - 14, hy + 34); ctx.lineTo(hx + 34, hy + 26); ctx.lineTo(hx + 44, hy + 90); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx - 14, hy + 34); ctx.lineTo(hx - 24, hy - 34); ctx.lineTo(hx - 6, hy - 36); ctx.lineTo(hx + 4, hy + 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx + 22, hy + 24); ctx.lineTo(hx + 40, hy - 26); ctx.lineTo(hx + 54, hy - 22); ctx.lineTo(hx + 36, hy + 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx - 18, hy + 50); ctx.lineTo(hx - 62, hy + 24); ctx.lineTo(hx - 54, hy + 10); ctx.lineTo(hx - 16, hy + 32); ctx.stroke();
    ctx.fillStyle = 'rgba(44, 41, 52, 0.14)';
    ctx.beginPath(); ctx.ellipse(hx + 10, hy + 36, 9, 14, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx + 24, hy + 34, 8, 13, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = redMark; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx + 10, hy + 68, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(42, 38, 52, 0.68)';
    ctx.font = 'italic 16px "Segoe Print", "Bradley Hand", cursive';
    ctx.fillText('thumb low?', hx - 74, hy - 44);
    ctx.fillText('hand study', hx - 20, hy + 118);

    const drawAnimeEye = (ex, ey, s) => {
      ctx.save(); ctx.translate(ex, ey); ctx.scale(s, s);
      ctx.strokeStyle = lead; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-26, -4); ctx.quadraticCurveTo(0, -18, 28, -2); ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-18, 14); ctx.quadraticCurveTo(0, 18, 18, 12); ctx.stroke();
      ctx.fillStyle = 'rgba(42, 38, 52, 0.72)';
      ctx.beginPath(); ctx.ellipse(2, 2, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eae2d2';
      ctx.beginPath(); ctx.arc(-4, -3, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    drawAnimeEye(86, 446, 0.92);
    drawAnimeEye(172, 446, 0.92);
    const ax = 128, ay = 554;
    sketchOval(ctx, ax, ay - 10, 44, 44, blue, 1.5, 0.52);
    sketchStroke(ctx, ax, ay - 62, ax, ay + 66, blue, 1.3, 1);
    sketchStroke(ctx, ax - 54, ay + 2, ax + 54, ay + 2, blue, 1.3, 1);
    ctx.save(); ctx.strokeStyle = lead; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ax - 42, ay - 2); ctx.lineTo(ax - 34, ay + 34); ctx.lineTo(ax, ay + 62); ctx.lineTo(ax + 34, ay + 34); ctx.lineTo(ax + 42, ay - 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax - 48, ay - 14); ctx.lineTo(ax - 24, ay - 56); ctx.lineTo(ax - 6, ay - 24);
    ctx.lineTo(ax + 12, ay - 62); ctx.lineTo(ax + 24, ay - 24); ctx.lineTo(ax + 50, ay - 16);
    ctx.stroke();
    ctx.restore();
  };

  const makeSheetTex = (w, h, drawFn) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    drawFn(cv.getContext('2d'), w, h);
    const tex = trackTex(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
    return mToon('#ffffff', { map: tex });
  };
  const paperPlainMat = makeSheetTex(256, 332, (c, w, h) => {
    drawSketchPaperBase(c, w, h, 1, '#e4dccb');
    c.strokeStyle = 'rgba(68, 128, 192, 0.20)'; c.lineWidth = 1.5;
    c.strokeRect(18, 18, w - 36, h - 36);
    for (let y = 52; y < h - 20; y += 34) { c.beginPath(); c.moveTo(18, y); c.lineTo(w - 18, y); c.stroke(); }
  });
  const sheetBMat = makeSheetTex(512, 664, drawSheetB);
  const sheetCMat = makeSheetTex(512, 660, drawSheetC);
  const sheetAMat = makeSheetTex(384, 468, drawSheetA);

  const loosePapers = [];
  for (const [i, s] of [
    { name: 'desk-sheet-under', pos: [-5.38, 0.008, -2.55], rotY:  0.18, w: 1.48, d: 1.92, mat: paperPlainMat, push: [-0.22, 0.16, -0.14], tilt: [ 0.08,  0.14] },
    { name: 'desk-sheet-b',     pos: [-5.18, 0.024, -2.18], rotY: -0.12, w: 1.42, d: 1.84, mat: sheetBMat,     push: [-0.14, 0.24,  0.10], tilt: [-0.10,  0.18] },
    { name: 'desk-sheet-c',     pos: [-5.12, 0.008,  0.82], rotY:  0.22, w: 1.38, d: 1.78, mat: sheetCMat,     push: [-0.25, 0.18,  0.18], tilt: [ 0.11, -0.12] },
    { name: 'desk-sheet-a',     pos: [ 5.32, 0.008,  1.42], rotY: -0.24, w: 1.36, d: 1.66, mat: sheetAMat,     push: [ 0.24, 0.20,  0.15], tilt: [-0.09, -0.16] },
  ].entries()) {
    const m = addBox(deskProps, s.w, 0.016, s.d, s.mat, s.pos, [0, s.rotY, 0], false, { dynamic: true });
    m.name = s.name;
    loosePapers.push({ mesh: m, basePos: [...s.pos], baseRotY: s.rotY, push: s.push, tilt: s.tilt, phase: i * 1.7 });
  }

  const monitorGroup = new THREE.Group();
  const [monX, monZ, monRotY] = portraitLayout ? [4.90, -4.70, -0.30] : [5.95, -4.45, -0.44];
  monitorGroup.position.set(monX, 0, monZ);
  monitorGroup.rotation.y = monRotY;
  addContactShadow(deskProps, monX, 0.002, monZ, 3.2, 2.2, monRotY);
  addRBox(monitorGroup, 1.92, 0.13, 1.24, 0.05, matChassisDark, [0, 0.065, 0.04]);
  addRBox(monitorGroup, 1.20, 0.06, 0.72, 0.025, matMetal, [0, 0.145, -0.10]);
  addRBox(monitorGroup, 0.38, 1.38, 0.24, 0.05, matChassisRear, [0, 0.84, -0.34], [0.18, 0, 0]);
  addRBox(monitorGroup, 0.82, 0.56, 0.18, 0.04, matMetal, [0, 1.72, -0.38]);

  const monHead = new THREE.Group();
  monHead.position.set(0, 2.02, -0.04);
  monHead.rotation.x = -0.05;
  addRBox(monHead, 3.92, 2.34, 0.24, 0.06, matChassisDark, [0, 0, -0.02], [0, 0, 0], false, 2, { outlineScale: 1.028 });
  addRBox(monHead, 2.86, 1.54, 0.22, 0.08, matChassisRear, [0, 0.04, -0.20]);
  addBox(monHead, 2.40, 0.08, 0.05, matCyanGlow, [0, 0.55, -0.32]);
  const bezelGroup = new THREE.Group();
  addFrame4(bezelGroup, 3.50, 1.92, 0.21, 0.14, 0.24, matBezel);
  addRBox(bezelGroup, 3.92, 0.26, 0.15, 0.03, matBezel, [0, -1.07, 0.175]);
  addBox(bezelGroup, 0.16, 0.045, 0.03, matCyanGlow, [1.56, -1.07, 0.255]);
  addRBox(bezelGroup, 0.07, 1.88, 0.28, 0.02, matPropCyan, [-1.96, 0, 0.08]);
  addRBox(bezelGroup, 0.07, 1.88, 0.28, 0.02, matPropCyan, [ 1.96, 0, 0.08]);
  monHead.add(bezelGroup);

  const monCanvas = document.createElement('canvas'); monCanvas.width = 512; monCanvas.height = 282;
  const mx = monCanvas.getContext('2d');
  const monitorScreens = [
    () => {
      mx.fillStyle = '#070c1f'; mx.fillRect(0, 0, 512, 282);
      mx.fillStyle = '#14204a'; mx.fillRect(0, 0, 512, 34);
      mx.fillStyle = '#00e5ff'; mx.fillRect(16, 11, 12, 12);
      mx.fillStyle = '#ffc66b'; mx.fillRect(36, 11, 12, 12);
      mx.fillStyle = '#8b5cf6'; mx.fillRect(56, 11, 12, 12);
      mx.fillStyle = '#0d1634'; mx.fillRect(18, 50, 282, 212);
      mx.strokeStyle = 'rgba(0,229,255,0.12)'; mx.lineWidth = 1;
      for (let y = 80; y < 250; y += 34) { mx.beginPath(); mx.moveTo(26, y); mx.lineTo(292, y); mx.stroke(); }
      [0.35, 0.65, 0.45, 0.86, 0.62, 0.94, 0.50, 0.74, 0.58].forEach((v, i) => {
        mx.fillStyle = i === 5 ? '#ffc66b' : '#00e5ff';
        const bh = Math.round(v * 148);
        mx.fillRect(36 + i * 28, 244 - bh, 18, bh);
      });
      mx.fillStyle = '#121738'; mx.fillRect(318, 50, 176, 112);
      mx.fillStyle = '#00e5ff'; mx.fillRect(334, 70, 108, 14);
      mx.fillStyle = '#5c72c9'; mx.fillRect(334, 96, 138, 10); mx.fillRect(334, 116, 86, 10); mx.fillRect(334, 136, 122, 10);
      mx.fillStyle = '#211747'; mx.fillRect(318, 176, 176, 86);
      mx.fillStyle = '#ffc66b'; mx.fillRect(334, 198, 68, 42);
      mx.fillStyle = '#00e5ff'; mx.fillRect(416, 198, 60, 18);
      mx.fillStyle = '#7c4dff'; mx.fillRect(416, 222, 60, 18);
    },
    () => {
      mx.fillStyle = '#e0112b'; mx.fillRect(0, 0, 512, 282);
      mx.fillStyle = '#09070d';
      mx.beginPath(); mx.moveTo(0, 196); mx.lineTo(512, 128); mx.lineTo(512, 282); mx.lineTo(0, 282); mx.fill();
      mx.fillStyle = '#f6efe0'; mx.textAlign = 'center'; mx.font = '400 112px "Bangers", Impact, sans-serif';
      mx.fillText("YUVAAN '27", 256, 150);
      mx.font = '700 25px "Space Grotesk", sans-serif'; mx.fillText('IIIT GUWAHATI', 256, 232);
    },
    () => {
      mx.fillStyle = '#071510'; mx.fillRect(0, 0, 512, 282);
      mx.fillStyle = '#5cf2a0'; mx.textAlign = 'left'; mx.font = '700 25px "Space Grotesk", monospace';
      ['> git push origin main', '  everything up to date', '> date', '  03:12 AM', '> sleep', '  permission denied'].forEach((line, i) => mx.fillText(line, 34, 52 + i * 38));
    },
  ];
  let monitorIndex = 0;
  let monitorKick = 0;
  monitorScreens[0]();
  const monTex = trackTex(new THREE.CanvasTexture(monCanvas)); monTex.colorSpace = THREE.SRGBColorSpace;
  const monScreenMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: monTex },
      uSignal: { value: 0 },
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
      uniform sampler2D uMap;
      uniform float uSignal;
      uniform float uTime;
      uniform float uReduced;
      varying vec2 vUv;

      void main() {
        float sig = clamp(uSignal, 0.0, 1.0);
        float t = uTime * (1.0 - uReduced);
        vec2 uv = vUv;
        uv.x += sin(vUv.y * 9.0 + t * 2.2) * 0.006 * sig;
        float split = 0.005 * sig;
        vec3 col = vec3(
          texture2D(uMap, uv + vec2(split, 0.0)).r,
          texture2D(uMap, uv).g,
          texture2D(uMap, uv - vec2(split, 0.0)).b
        );
        vec3 crimson = vec3(0.95, 0.08, 0.20);
        float light = dot(col, vec3(0.3, 0.55, 0.15));
        col = mix(col, crimson * (0.12 + light * 1.5), sig * 0.72);
        float sweep = fract(t * 0.22);
        col += crimson * exp(-pow((vUv.y - 1.2 + sweep * 1.4) / 0.09, 2.0)) * sig * 0.35;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false,
  }));
  addMesh(monHead, trackGeo(new THREE.PlaneGeometry(3.52, 1.94)), monScreenMat, [0, 0, 0.115], [0, 0, 0], false, { dynamic: true });
  addMesh(monHead, trackGeo(new THREE.PlaneGeometry(3.52, 1.94)), matScreenGlass, [0, 0, 0.165], [0, 0, 0], false, { dynamic: true });
  const monBackWashMat = mBasic('#00e5ff', { transparent: true, opacity: 0.11, depthWrite: false });
  addMesh(monHead, trackGeo(new THREE.PlaneGeometry(4.8, 3.0)), monBackWashMat, [0, 0, -0.35], [0, Math.PI, 0], false, { dynamic: true });
  monitorGroup.add(monHead);
  addHotspot('monitor', monHead, [[[4.0, 2.5, 0.6], [0, 0, 0.1]]]);

  const monCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 1.50, -0.46), new THREE.Vector3(0.18, 0.72, -0.95),
    new THREE.Vector3(0.34, 0.14, -2.85), new THREE.Vector3(0.36, -0.65, -2.96),
  ]);
  addMesh(monitorGroup, trackGeo(new THREE.TubeGeometry(monCordCurve, 14, 0.048, 6, false)), matCord);
  deskProps.add(monitorGroup);

  const wooferDrivers = [];
  const wooferGeo = trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0.00, 0.045), new THREE.Vector2(0.085, 0.036), new THREE.Vector2(0.105, -0.02),
    new THREE.Vector2(0.24, -0.105), new THREE.Vector2(0.28, -0.035), new THREE.Vector2(0.31, 0.03),
    new THREE.Vector2(0.34, 0.00), new THREE.Vector2(0.36, 0.00),
  ], 24));
  const tweeterGeo = trackGeo(new THREE.LatheGeometry([
    new THREE.Vector2(0.00, 0.055), new THREE.Vector2(0.075, 0.036), new THREE.Vector2(0.095, -0.015),
    new THREE.Vector2(0.155, 0.00), new THREE.Vector2(0.18, 0.02),
  ], 22));
  function addSpeaker(pos, rotY) {
    const sp = new THREE.Group(); sp.position.set(...pos); sp.rotation.y = rotY;
    addContactShadow(deskProps, pos[0], 0.002, pos[2], 1.75, 1.65, rotY);
    for (const fx of [-0.36, 0.36]) for (const fz of [-0.30, 0.30]) {
      addMesh(sp, trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.06, 10)), matRubber, [fx, 0.03, fz]);
    }
    addRBox(sp, 1.08, 1.62, 1.02, 0.08, matChassisDark, [0, 0.87, 0], [0, 0, 0], false, 2, { outlineScale: 1.045 });
    const baffle = new THREE.Group(); baffle.position.set(0, 0.87, 0);
    addFrame4(baffle, 0.88, 1.42, 0.09, 0.10, 0.56, matBezel);
    sp.add(baffle);
    const wCone = addMesh(sp, wooferGeo, matRubber, [0, 0.70, 0.49], [Math.PI / 2, 0, 0], false, { dynamic: true });
    addMesh(sp, trackGeo(new THREE.TorusGeometry(0.325, 0.024, 10, 26)), matPropCyan, [0, 0.70, 0.515]);
    const wCap = addMesh(sp, trackGeo(new THREE.SphereGeometry(0.082, 12, 10)), matPropSlate, [0, 0.70, 0.48], [0, 0, 0], false, { dynamic: true });
    wooferDrivers.push({ cone: wCone, cap: wCap, coneZ: 0.49, capZ: 0.48 });
    addMesh(sp, tweeterGeo, matMetal, [0, 1.31, 0.49], [Math.PI / 2, 0, 0]);
    addMesh(sp, trackGeo(new THREE.TorusGeometry(0.15, 0.022, 10, 22)), matPropAmber, [0, 1.31, 0.515]);
    addRBox(sp, 0.46, 0.07, 0.06, 0.02, matTrimDark, [0, 0.23, 0.50]);
    deskProps.add(sp);
  }
  if (portraitLayout) {
    addSpeaker([2.25, 0, -5.30], -0.18);
    addSpeaker([7.35, 0, -4.25], -0.42);
  } else {
    addSpeaker([3.35, 0, -5.55], -0.20);
    addSpeaker([8.65, 0, -3.55], -0.68);
  }

  const rightCornerFill = new THREE.PointLight(0x8284ff, 14, 11.0, 2);
  rightCornerFill.position.set(9.8, 0.0, -0.2);
  rightCornerFill.castShadow = false;
  scene.add(rightCornerFill);
  disposables.push(rightCornerFill);

  const kbGroup = new THREE.Group();
  const [kbX, kbZ] = portraitLayout ? [5.20, -2.15] : [5.85, -2.05];
  kbGroup.position.set(kbX, 0, kbZ);
  kbGroup.rotation.y = portraitLayout ? -0.22 : -0.28;
  addContactShadow(deskProps, kbX, 0.002, kbZ, 2.95, 1.48, portraitLayout ? -0.22 : -0.28);
  const kbShape = new THREE.Shape();
  kbShape.moveTo(-0.46, 0.0); kbShape.lineTo(0.46, 0.0); kbShape.lineTo(0.46, 0.17); kbShape.lineTo(-0.46, 0.09); kbShape.closePath();
  const kbGeo = trackGeo(new THREE.ExtrudeGeometry(kbShape, { depth: 2.34, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 }));
  kbGeo.rotateY(Math.PI / 2); kbGeo.translate(-1.17, 0.0, 0.0);
  addMesh(kbGroup, kbGeo, matChassisDark);

  const keyGeo = trackGeo(new RoundedBoxGeometry(0.148, 0.076, 0.148, 1, 0.02));
  const keyMat = mToon('#ffffff');
  const keySpecs = [];
  const rowZ = [-0.28, -0.10, 0.08, 0.26];
  const rowY = [0.168, 0.152, 0.136, 0.120];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 12; c++) {
      let colHex = '#3a4580';
      if (r === 0 && c === 0) colHex = '#e0a040';
      else if (r === 1 && c === 11) colHex = '#22badb';
      else if (r === 0 && c === 11) colHex = '#5645a3';
      keySpecs.push({ x: -1.00 + c * (2.00 / 11), y: rowY[r], z: rowZ[r], sx: 1.0, col: colHex });
    }
  }
  for (const k of [
    { x: -0.95, sx: 1.35, col: '#4d3e94' }, { x: -0.71, sx: 1.08, col: '#3a4580' },
    { x: -0.12, sx: 4.80, col: '#22badb' },
    { x:  0.46, sx: 1.08, col: '#3a4580' }, { x:  0.66, sx: 0.98, col: '#323c70' },
    { x:  0.84, sx: 0.98, col: '#323c70' }, { x:  1.01, sx: 0.98, col: '#323c70' },
  ]) keySpecs.push({ x: k.x, y: rowY[3], z: rowZ[3], sx: k.sx, col: k.col });

  const keyInst = new THREE.InstancedMesh(keyGeo, keyMat, keySpecs.length);
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  keySpecs.forEach((k, i) => {
    dummy.position.set(k.x, k.y, k.z); dummy.rotation.set(0.085, 0, 0); dummy.scale.set(k.sx, 1, 1); dummy.updateMatrix();
    keyInst.setMatrixAt(i, dummy.matrix); keyInst.setColorAt(i, tmpCol.set(k.col));
  });
  keyInst.instanceMatrix.needsUpdate = true;
  if (keyInst.instanceColor) keyInst.instanceColor.needsUpdate = true;
  kbGroup.add(keyInst);
  deskProps.add(kbGroup);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(portraitLayout ? 6.95 : 7.90, 0, portraitLayout ? -1.70 : -1.55); mouseGroup.rotation.y = portraitLayout ? -0.22 : -0.28;
  if (portraitLayout) mouseGroup.scale.set(0.86, 1, 0.86);
  addRBox(mouseGroup, 1.44, 0.032, 1.24, 0.015, matPadDark, [0, 0.016, 0]);
  addContactShadow(mouseGroup, 0.08, 0.034, 0.04, 0.68, 0.96);
  const mouseShell = addMesh(mouseGroup, trackGeo(new THREE.SphereGeometry(0.26, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)), matPropSlate, [0.08, 0.04, 0.04], [0, 0, 0], false, { dynamic: true });
  mouseShell.scale.set(0.95, 0.78, 1.42);
  addMesh(mouseGroup, trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12)), matCyanGlow, [0.08, 0.21, -0.11], [0, 0, Math.PI / 2]);
  deskProps.add(mouseGroup);

  const tabGroup = new THREE.Group();
  tabGroup.position.set(5.55, 0, -0.25); tabGroup.rotation.y = -0.22;
  addContactShadow(deskProps, 5.55, 0.002, -0.25, 2.25, 1.48, -0.22);
  addRBox(tabGroup, 1.84, 0.09, 1.14, 0.03, matChassisDark, [0, 0.074, 0], [0.05, 0, 0]);
  addRBox(tabGroup, 0.24, 0.054, 0.14, 0.012, matRubber, [-0.72, 0.027, -0.46]);
  addRBox(tabGroup, 0.24, 0.054, 0.14, 0.012, matRubber, [ 0.72, 0.027, -0.46]);
  const tabSurf = new THREE.Group(); tabSurf.position.set(0, 0.119, 0); tabSurf.rotation.x = 0.05;
  const tabFrame = new THREE.Group();
  tabFrame.position.set(0.08, 0.006, 0);
  tabFrame.rotation.x = -Math.PI / 2;
  addFrame4(tabFrame, 1.32, 0.80, 0.075, 0.036, 0.030, matBezel);
  tabSurf.add(tabFrame);
  addBox(tabSurf, 1.32, 0.012, 0.80, mStd('#111836', { roughness: 0.20, metalness: 0.14, envMapIntensity: 0.65 }), [0.08, 0.006, 0]);
  for (let b = 0; b < 4; b++) addRBox(tabSurf, 0.09, 0.03, 0.12, 0.01, b === 0 ? matPropCyan : matPropSlate, [-0.74, 0.016, -0.27 + b * 0.18]);
  tabGroup.add(tabSurf);
  const stylus = new THREE.Group(); stylus.position.set(0.18, 0.161, 0.12); stylus.rotation.set(0.05, -0.58, Math.PI / 2);
  addMesh(stylus, trackGeo(new THREE.CylinderGeometry(0.034, 0.038, 1.05, 10)), matPropCyan);
  addMesh(stylus, trackGeo(new THREE.ConeGeometry(0.036, 0.14, 10)), matMetal, [0, -0.59, 0], [Math.PI, 0, 0]);
  tabGroup.add(stylus);
  deskProps.add(tabGroup);

  const stackGroup = new THREE.Group(); stackGroup.position.set(8.05, 0, 0.65); stackGroup.rotation.y = 0.28;
  addContactShadow(deskProps, 8.05, 0.002, 0.65, 2.75, 2.25, 0.28);
  const addHardcover = (w, h, d, coverMat, pos, rotY = 0) => {
    const bg = new THREE.Group(); bg.position.set(...pos); bg.rotation.y = rotY;
    addRBox(bg, w, h, d, 0.02, coverMat, [0, 0, 0]);
    addBox(bg, w - 0.12, h - 0.07, d - 0.08, matPropCream, [0.04, 0, 0.06]);
    stackGroup.add(bg);
  };
  addHardcover(2.10, 0.28, 1.58, matChassisDark, [0, 0.14, 0], 0);
  addHardcover(1.86, 0.25, 1.36, matPropPlum, [0.08, 0.40, -0.05], -0.20);
  addHardcover(1.60, 0.22, 1.20, matPropTeal, [-0.04, 0.63, 0.02], 0.16);
  deskProps.add(stackGroup);

  const rugCanvas = document.createElement('canvas'); rugCanvas.width = 320; rugCanvas.height = 200;
  const rx = rugCanvas.getContext('2d');
  rx.fillStyle = '#1f1942'; rx.fillRect(0, 0, 320, 200);
  rx.strokeStyle = '#392d6e'; rx.lineWidth = 12; rx.strokeRect(12, 12, 296, 176);
  rx.strokeStyle = '#246078'; rx.lineWidth = 5; rx.strokeRect(28, 28, 264, 144);
  rx.fillStyle = '#2a2257';
  rx.beginPath(); rx.moveTo(48, 152); rx.lineTo(160, 44); rx.lineTo(272, 152); rx.closePath(); rx.fill();
  drawHalftoneCorner(rx, 320, 200, 45, 14, 3.0, 'rgba(10, 8, 24, 0.35)', 70);
  const rugTex = trackTex(new THREE.CanvasTexture(rugCanvas)); rugTex.colorSpace = THREE.SRGBColorSpace;
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(17.5, 10.6)), mToon('#ffffff', { map: rugTex }), [0.2, floorY + 0.02, 4.4], [-Math.PI / 2, 0, 0]);

  const chairGroup = new THREE.Group(); chairGroup.position.set(-4.6, floorY, 6.4); chairGroup.rotation.y = 0.68;
  addContactShadow(roomGroup, -4.6, floorY + 0.026, 6.4, 3.8, 3.8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addRBox(chairGroup, 1.48, 0.14, 0.22, 0.04, matChairMetal, [Math.cos(a) * 0.72, 0.22, Math.sin(a) * 0.72], [0, -a, 0]);
    addMesh(chairGroup, trackGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 12)), matRubber, [Math.cos(a) * 1.38, 0.15, Math.sin(a) * 1.38], [Math.PI / 2, 0, 0]);
  }
  addMesh(chairGroup, trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.95, 12)), matChairMetal, [0, 1.25, 0]);
  addRBox(chairGroup, 2.38, 0.36, 2.28, 0.12, matChairFabric, [0, 2.32, 0], [0, 0, 0], false, 2, { outlineScale: 1.032 });
  addRBox(chairGroup, 2.40, 0.09, 2.30, 0.04, matPropCyan, [0, 2.16, 0]);
  addRBox(chairGroup, 0.16, 1.45, 0.14, 0.04, matChairMetal, [-0.55, 2.85, -1.16], [-0.14, 0, 0]);
  addRBox(chairGroup, 0.16, 1.45, 0.14, 0.04, matChairMetal, [ 0.55, 2.85, -1.16], [-0.14, 0, 0]);
  addRBox(chairGroup, 2.26, 1.86, 0.34, 0.14, matChairFabric, [0, 3.30, -1.04], [-0.14, 0, 0], false, 2, { outlineScale: 1.035 });
  addRBox(chairGroup, 2.20, 0.14, 0.36, 0.06, matPropAmber, [0, 4.18, -1.16], [-0.14, 0, 0]);
  roomGroup.add(chairGroup);

  const bagGroup = new THREE.Group();
  const [bagX, bagZ] = portraitLayout ? [5.35, 2.85] : [8.8, 2.2];
  bagGroup.position.set(bagX, floorY, bagZ); bagGroup.rotation.set(-0.04, -0.52, -0.02);
  addContactShadow(roomGroup, bagX, floorY + 0.026, bagZ, 2.7, 2.0);
  addRBox(bagGroup, 1.56, 2.16, 0.90, 0.22, matPropTeal, [0, 1.12, 0]);
  addRBox(bagGroup, 1.24, 0.98, 0.38, 0.14, matPropAmber, [0, 0.68, 0.48]);
  addRBox(bagGroup, 0.92, 0.10, 0.12, 0.04, matPropCyan, [0, 1.14, 0.66]);
  addRBox(bagGroup, 0.22, 0.78, 0.54, 0.08, matPropSlate, [-0.80, 0.72, 0.04]);
  addMesh(bagGroup, trackGeo(new THREE.TorusGeometry(0.24, 0.06, 8, 14, Math.PI)), matPropSlate, [0, 2.20, -0.10]);
  roomGroup.add(bagGroup);

  const boardGroup = new THREE.Group(); boardGroup.position.set(wallRightX - 0.67, floorY + 0.048, 1.8); boardGroup.rotation.set(0.05, -0.10, -0.16);
  addContactShadow(roomGroup, 11.90, floorY + 0.026, 1.82, 1.08, 1.65, -0.10);
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.08, -1.85); deckShape.quadraticCurveTo(0.08, -1.55, 0.06, -1.15); deckShape.lineTo(0.06, 1.15);
  deckShape.quadraticCurveTo(0.08, 1.55, -0.08, 1.85); deckShape.lineTo(-0.18, 1.80); deckShape.quadraticCurveTo(-0.02, 1.50, -0.04, 1.15);
  deckShape.lineTo(-0.04, -1.15); deckShape.quadraticCurveTo(-0.02, -1.50, -0.18, -1.80); deckShape.closePath();
  const skDeckGeo = trackGeo(new THREE.ExtrudeGeometry(deckShape, { depth: 1.02, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 }));
  skDeckGeo.translate(0, 1.85, -0.51);
  addMesh(boardGroup, skDeckGeo, matPropPlum);
  addBox(boardGroup, 0.03, 2.30, 0.80, matPropCyan, [-0.07, 1.85, 0]);
  for (const wy of [0.85, 2.85]) {
    addBox(boardGroup, 0.14, 0.14, 0.64, matMetal, [-0.14, wy, 0]);
    for (const wz of [-0.36, 0.36]) addMesh(boardGroup, trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 14)), matPropAmber, [-0.22, wy, wz], [0, 0, Math.PI / 2]);
  }
  roomGroup.add(boardGroup);

  const matFrameOuter = mToon('#2d2461');
  const matFrameLip   = mToon('#4b3e91');
  const matFrameMat   = mToon('#ded5c4');
  const matFrameBack  = matTrimDark;
  const matPosterGlass = trackMat(new THREE.MeshBasicMaterial({
    map: glassTex,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  }));
  let sharedTextureLoader = null;

  function addLayeredFrame(parent, pos, rot, innerW, innerH, optsOrDrawFn = {}) {
    const opts = typeof optsOrDrawFn === 'function' ? { drawFn: optsOrDrawFn } : optsOrDrawFn;
    const matBorder = opts.matBorder ?? 0.14;
    const frameW    = opts.frameW ?? 0.14;
    const depth     = opts.depth ?? 0.18;
    const artW      = Math.max(0.12, innerW - matBorder * 2);
    const artH      = Math.max(0.12, innerH - matBorder * 2);
    const outerW    = innerW + frameW * 2;
    const outerH    = innerH + frameW * 2;
    const backD     = depth < 0.14 ? 0.018 : 0.026;
    const artZ      = backD + 0.010;
    const matD      = depth < 0.14 ? 0.020 : 0.030;
    const matZFront = artZ + 0.004 + matD;
    const glassZ    = matZFront + Math.min(0.030, Math.max(0.014, (depth - matZFront) * 0.44));
    const lipD      = depth < 0.14 ? 0.024 : 0.034;
    const lipZFront = depth + (depth < 0.14 ? 0.020 : 0.030);
    const lipInset  = Math.min(0.036, frameW * 0.26);
    const lipW      = frameW * 0.56;

    const pgGrp = new THREE.Group();
    pgGrp.name = opts.name || 'frame-poster';
    pgGrp.position.set(...pos);
    pgGrp.rotation.set(...rot);

    addBox(pgGrp, outerW, outerH, backD, matFrameBack, [0, 0, backD / 2]);

    const texW = opts.texWidth || 512;
    const cv = document.createElement('canvas');
    cv.width = texW;
    cv.height = Math.max(64, Math.round(texW * (artH / artW)));
    if (opts.drawFn) opts.drawFn(cv.getContext('2d'), cv.width, cv.height);
    const pTex = trackTex(new THREE.CanvasTexture(cv));
    pTex.colorSpace = THREE.SRGBColorSpace;
    const artMat = mToon('#ffffff', { map: pTex });
    const artMesh = addMesh(
      pgGrp,
      trackGeo(new THREE.PlaneGeometry(artW + 0.024, artH + 0.024)),
      artMat,
      [0, 0, artZ],
      [0, 0, 0],
      false,
      { dynamic: true },
    );

    if (opts.url) {
      if (!sharedTextureLoader) sharedTextureLoader = new THREE.TextureLoader();
      sharedTextureLoader.load(
        opts.url,
        (loadedTex) => {
          if (_disposed) { loadedTex.dispose(); return; }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
          trackTex(loadedTex);
          const prevTex = artMat.map;
          artMat.map = loadedTex;
          artMat.needsUpdate = true;
          if (prevTex && prevTex !== loadedTex) {
            const idx = disposables.indexOf(prevTex);
            if (idx !== -1) disposables.splice(idx, 1);
            prevTex.dispose();
          }
        },
        undefined,
        () => { },
      );
    }

    if (matBorder > 0.005) {
      addFrame4(pgGrp, artW, artH, matBorder, matD, matZFront, opts.matBoardMat || matFrameMat);
    }

    addMesh(
      pgGrp,
      trackGeo(new THREE.PlaneGeometry(innerW, innerH)),
      matPosterGlass,
      [0, 0, glassZ],
      [0, 0, 0],
      false,
      { dynamic: true },
    );

    addFrame4(pgGrp, innerW, innerH, frameW, depth, depth, matFrameOuter);
    addFrame4(pgGrp, innerW + lipInset * 2, innerH + lipInset * 2, lipW, lipD, lipZFront, matFrameLip);

    pgGrp.userData = { slot: pgGrp.name, artworkUrl: opts.url || null, artMesh, artMat };
    parent.add(pgGrp);
    return pgGrp;
  }
  const addFramedPoster = addLayeredFrame;

  const drawFrameBorder = (c, w, h, color = '#12102a') => {
    c.strokeStyle = color;
    c.lineWidth = Math.max(4, Math.round(w * 0.016));
    c.strokeRect(w * 0.04, h * 0.03, w * 0.92, h * 0.94);
  };
  const drawShelfEmblem = (c, w, h) => {
    c.fillStyle = '#19143a';
    c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, 45, 20, 5.2, 'rgba(214, 31, 56, 0.22)', w * 0.62);
    c.strokeStyle = '#ede4d3';
    c.lineWidth = w * 0.042;
    c.beginPath(); c.arc(w * 0.5, h * 0.5, w * 0.30, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#d61f38';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.14);
    c.lineTo(w * 0.78, h * 0.5);
    c.lineTo(w * 0.5, h * 0.86);
    c.lineTo(w * 0.22, h * 0.5);
    c.closePath(); c.fill();
    c.fillStyle = '#14102c';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.30);
    c.lineTo(w * 0.64, h * 0.5);
    c.lineTo(w * 0.5, h * 0.70);
    c.lineTo(w * 0.36, h * 0.5);
    c.closePath(); c.fill();
    c.fillStyle = '#ede4d3';
    c.beginPath(); c.arc(w * 0.5, h * 0.5, w * 0.068, 0, Math.PI * 2); c.fill();
  };
  const drawDiptychSignal = (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#16143d'); g.addColorStop(0.65, '#221852'); g.addColorStop(1, '#120e2b');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, 30, 22, 6.2, 'rgba(0, 213, 238, 0.18)', w * 0.82);
    c.strokeStyle = 'rgba(0, 213, 238, 0.52)';
    c.lineWidth = 7;
    for (let i = 1; i <= 4; i++) {
      c.beginPath();
      c.arc(w * 0.96, h * 0.45, w * (0.18 * i), Math.PI * 0.58, Math.PI * 1.42);
      c.stroke();
    }
    c.fillStyle = '#ede4d3';
    for (let i = 0; i < 6; i++) {
      const bw = w * (0.22 + ((i * 19) % 45) / 100);
      c.globalAlpha = i === 3 ? 0.92 : 0.36;
      c.fillRect(w * 0.10, h * (0.26 + i * 0.068), bw, h * 0.018);
    }
    c.globalAlpha = 1;
    c.fillStyle = '#d61f38';
    c.fillRect(w * 0.64, h * 0.09, w * 0.055, h * 0.66);
    c.fillRect(w * 0.64, h * 0.43, w * 0.36, h * 0.036);
    c.fillStyle = '#ede4d3';
    c.beginPath(); c.arc(w * 0.668, h * 0.448, w * 0.058, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#120e2b';
    c.beginPath(); c.arc(w * 0.668, h * 0.448, w * 0.025, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0d0b20'; c.fillRect(w * 0.06, h * 0.82, w * 0.88, h * 0.12);
    c.fillStyle = '#d61f38'; c.fillRect(w * 0.06, h * 0.82, w * 0.035, h * 0.12);
    c.fillStyle = '#ede4d3';
    c.font = `900 ${Math.round(w * 0.102)}px "Arial Narrow", Impact, sans-serif`;
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText('THE SIGNAL', w * 0.13, h * 0.882);
    drawFrameBorder(c, w, h, 'rgba(237, 228, 211, 0.25)');
  };
  const drawDiptychAwakening = (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1e1342'); g.addColorStop(0.55, '#19123a'); g.addColorStop(1, '#2b1026');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, -30, 22, 6.2, 'rgba(214, 31, 56, 0.22)', w * 0.84);
    c.fillStyle = '#d61f38';
    c.fillRect(0, h * 0.43, w * 0.28, h * 0.036);
    c.fillStyle = '#0b0818';
    c.beginPath();
    c.moveTo(w * 0.72, h * 0.06); c.lineTo(w * 0.88, h * 0.06);
    c.lineTo(w * 0.36, h * 0.78); c.lineTo(w * 0.18, h * 0.78);
    c.closePath(); c.fill();
    c.fillStyle = '#d61f38';
    c.beginPath();
    c.moveTo(w * 0.66, h * 0.10); c.lineTo(w * 0.76, h * 0.10);
    c.lineTo(w * 0.41, h * 0.74); c.lineTo(w * 0.29, h * 0.74);
    c.closePath(); c.fill();
    c.fillStyle = '#ede4d3';
    c.beginPath(); c.moveTo(w * 0.44, h * 0.26); c.lineTo(w * 0.62, h * 0.18); c.lineTo(w * 0.50, h * 0.38); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(w * 0.58, h * 0.48); c.lineTo(w * 0.79, h * 0.44); c.lineTo(w * 0.64, h * 0.60); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0, 213, 238, 0.55)'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(w * 0.18, h * 0.20); c.lineTo(w * 0.38, h * 0.32); c.stroke();
    c.fillStyle = '#0d0b20'; c.fillRect(w * 0.06, h * 0.82, w * 0.88, h * 0.12);
    c.fillStyle = '#00d5ee'; c.fillRect(w * 0.06, h * 0.82, w * 0.035, h * 0.12);
    c.fillStyle = '#ede4d3';
    c.font = `900 ${Math.round(w * 0.088)}px "Arial Narrow", Impact, sans-serif`;
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText('THE AWAKENING', w * 0.13, h * 0.882);
    drawFrameBorder(c, w, h, 'rgba(237, 228, 211, 0.25)');
  };
  const drawPosterSky = (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#102466'); g.addColorStop(1, '#2d1c6e');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, 45, 20, 6.2, 'rgba(0, 229, 255, 0.25)', w * 0.72);
    c.fillStyle = '#00e5ff'; c.beginPath(); c.arc(w * 0.52, h * 0.27, w * 0.21, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e0a040'; c.beginPath(); c.arc(w * 0.22, h * 0.17, w * 0.045, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0f1336';
    c.fillRect(w * 0.12, h * 0.44, w * 0.22, h * 0.56);
    c.fillRect(w * 0.39, h * 0.35, w * 0.26, h * 0.65);
    c.fillRect(w * 0.70, h * 0.49, w * 0.18, h * 0.51);
    c.strokeStyle = 'rgba(0, 229, 255, 0.45)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(w * 0.39, h * 0.35); c.lineTo(w * 0.65, h * 0.35); c.stroke();
    c.fillStyle = '#7c4dff'; c.fillRect(0, h * 0.86, w, h * 0.14);
  };
  const drawPosterWave = (c, w, h) => {
    c.fillStyle = '#201a52'; c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, 45, 20, 5.8, 'rgba(124, 77, 255, 0.28)', w * 0.68);
    c.strokeStyle = '#00e5ff'; c.lineWidth = 14;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(0, h * (0.28 + i * 0.16));
      c.lineTo(w * 0.5, h * (0.14 + i * 0.16));
      c.lineTo(w, h * (0.34 + i * 0.16));
      c.stroke();
    }
    c.fillStyle = '#38bdf8'; c.fillRect(w * 0.14, h * 0.10, w * 0.34, h * 0.10);
  };
  const drawPosterHero = (c, w, h) => {
    c.fillStyle = '#151238'; c.fillRect(0, 0, w, h);
    drawHalftoneCorner(c, w, h, 40, 22, 6.5, 'rgba(0, 213, 238, 0.18)', w * 0.72);
    c.save();
    c.fillStyle = '#d61f38';
    c.beginPath();
    c.moveTo(-w * 0.1, h * 0.62); c.lineTo(w * 1.1, h * 0.34);
    c.lineTo(w * 1.1, h * 0.50); c.lineTo(-w * 0.1, h * 0.78);
    c.closePath(); c.fill();
    c.restore();
    c.strokeStyle = '#ede4d3'; c.lineWidth = 12;
    c.strokeRect(w * 0.14, h * 0.12, w * 0.72, h * 0.70);
    c.fillStyle = '#0e0b24';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.24); c.lineTo(w * 0.78, h * 0.47);
    c.lineTo(w * 0.5, h * 0.70); c.lineTo(w * 0.22, h * 0.47);
    c.closePath(); c.fill();
    c.fillStyle = '#ede4d3';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.32); c.lineTo(w * 0.67, h * 0.47);
    c.lineTo(w * 0.5, h * 0.62); c.lineTo(w * 0.33, h * 0.47);
    c.closePath(); c.fill();
    c.fillStyle = '#d61f38';
    c.fillRect(w * 0.18, h * 0.16, w * 0.26, h * 0.036);
    c.fillStyle = '#00d5ee';
    c.fillRect(w * 0.56, h * 0.75, w * 0.26, h * 0.028);
    c.fillStyle = '#ede4d3';
    c.font = `700 ${Math.round(w * 0.062)}px "Arial Narrow", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('ISSUE ARCHIVE // 01', w * 0.5, h * 0.895);
  };
  const drawPosterSpiderMask = (c, w, h) => {
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1e2752');
    bg.addColorStop(1, '#12183a');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    drawHalftoneCorner(c, w, h, 38, Math.round(w * 0.044), w * 0.011, 'rgba(232, 223, 208, 0.11)', w * 0.72);
    drawHalftoneCorner(c, w, h, 42, Math.round(w * 0.050), w * 0.012, 'rgba(184, 37, 56, 0.16)', w * 0.56);

    const cx = w * 0.5;
    const cy = h * 0.435;

    c.save();
    c.fillStyle = '#e6ddce';
    c.beginPath();
    c.arc(cx, cy + h * 0.01, w * 0.415, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#0c0b16';
    c.lineWidth = w * 0.012;
    c.stroke();
    c.save();
    c.beginPath();
    c.arc(cx, cy + h * 0.01, w * 0.408, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = 'rgba(24, 32, 72, 0.08)';
    const bgStep = Math.round(w * 0.032);
    for (let y = Math.round(cy - w * 0.42); y < cy + w * 0.42; y += bgStep) {
      for (let x = Math.round(cx - w * 0.42); x < cx + w * 0.42; x += bgStep) {
        const dist = Math.hypot(x - (cx + w * 0.25), y - (cy - h * 0.16));
        if (dist < w * 0.36) {
          c.beginPath();
          c.arc(x, y, (1 - dist / (w * 0.36)) * (w * 0.0085), 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    c.restore();
    c.restore();

    c.save();
    c.beginPath();
    c.rect(w * 0.055, h * 0.040, w * 0.89, h * 0.92);
    c.clip();

    const bustPath = () => {
      c.beginPath();
      c.moveTo(w * 0.01, h);
      c.quadraticCurveTo(w * 0.04, h * 0.77, cx - w * 0.20, h * 0.70);
      c.lineTo(cx - w * 0.175, h * 0.635);
      c.lineTo(cx + w * 0.175, h * 0.635);
      c.lineTo(cx + w * 0.20, h * 0.70);
      c.quadraticCurveTo(w * 0.96, h * 0.77, w * 0.99, h);
      c.closePath();
    };
    c.fillStyle = '#1b2b61';
    bustPath();
    c.fill();

    c.save();
    bustPath();
    c.clip();
    c.fillStyle = 'rgba(9, 11, 28, 0.44)';
    c.fillRect(cx + w * 0.08, h * 0.62, w * 0.50, h * 0.42);
    c.strokeStyle = 'rgba(232, 223, 208, 0.34)';
    c.lineWidth = w * 0.014;
    c.beginPath();
    c.moveTo(w * 0.05, h * 0.92);
    c.quadraticCurveTo(w * 0.08, h * 0.78, cx - w * 0.19, h * 0.71);
    c.stroke();

    c.fillStyle = '#9c2032';
    c.beginPath();
    c.moveTo(cx - w * 0.185, h * 0.62);
    c.lineTo(cx + w * 0.185, h * 0.62);
    c.lineTo(cx + w * 0.295, h * 0.76);
    c.lineTo(cx + w * 0.22, h);
    c.lineTo(cx - w * 0.22, h);
    c.lineTo(cx - w * 0.295, h * 0.76);
    c.closePath();
    c.fill();

    c.fillStyle = 'rgba(12, 11, 22, 0.60)';
    c.beginPath();
    c.ellipse(cx + w * 0.02, cy + h * 0.255, w * 0.23, h * 0.088, 0, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = '#0c0b16';
    c.lineWidth = w * 0.0095;
    for (const dx of [-0.14, -0.07, 0, 0.07, 0.14]) {
      c.beginPath();
      c.moveTo(cx + w * dx, cy + h * 0.22);
      c.lineTo(cx + w * (dx * 1.48), h * 0.98);
      c.stroke();
    }
    for (let r = 0; r < 3; r++) {
      const yy = h * (0.76 + r * 0.075);
      c.beginPath();
      c.moveTo(cx - w * 0.30, yy);
      c.quadraticCurveTo(cx, yy + h * 0.030, cx + w * 0.30, yy);
      c.stroke();
    }

    c.strokeStyle = '#0c0b16';
    c.lineWidth = w * 0.016;
    c.beginPath();
    c.moveTo(cx - w * 0.185, h * 0.635);
    c.lineTo(cx - w * 0.295, h * 0.76);
    c.lineTo(cx - w * 0.22, h);
    c.moveTo(cx + w * 0.185, h * 0.635);
    c.lineTo(cx + w * 0.295, h * 0.76);
    c.lineTo(cx + w * 0.22, h);
    c.stroke();
    c.restore();

    c.strokeStyle = '#0c0b16';
    c.lineWidth = w * 0.018;
    bustPath();
    c.stroke();

    const headPath = () => {
      c.beginPath();
      c.moveTo(cx, cy - h * 0.270);
      c.bezierCurveTo(cx + w * 0.285, cy - h * 0.270, cx + w * 0.358, cy - h * 0.118, cx + w * 0.340, cy + h * 0.025);
      c.bezierCurveTo(cx + w * 0.320, cy + h * 0.160, cx + w * 0.195, cy + h * 0.268, cx, cy + h * 0.282);
      c.bezierCurveTo(cx - w * 0.195, cy + h * 0.268, cx - w * 0.320, cy + h * 0.160, cx - w * 0.340, cy + h * 0.025);
      c.bezierCurveTo(cx - w * 0.358, cy - h * 0.118, cx - w * 0.285, cy - h * 0.270, cx, cy - h * 0.270);
      c.closePath();
    };

    c.fillStyle = '#0c0b16';
    headPath();
    c.fill();

    c.save();
    headPath();
    c.clip();

    const maskGrad = c.createRadialGradient(
      cx - w * 0.11, cy - h * 0.10, w * 0.05,
      cx + w * 0.04, cy + h * 0.04, w * 0.44,
    );
    maskGrad.addColorStop(0.0, '#cc3245');
    maskGrad.addColorStop(0.56, '#ae2335');
    maskGrad.addColorStop(1.0, '#7a1524');
    c.fillStyle = maskGrad;
    c.fillRect(cx - w * 0.40, cy - h * 0.30, w * 0.80, h * 0.62);

    c.fillStyle = 'rgba(15, 17, 40, 0.34)';
    c.beginPath();
    c.ellipse(cx + w * 0.25, cy + h * 0.05, w * 0.21, h * 0.31, -0.12, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(12, 11, 22, 0.22)';
    const dotStep = Math.round(w * 0.026);
    for (let y = Math.round(cy - h * 0.26); y < cy + h * 0.28; y += dotStep) {
      for (let x = Math.round(cx + w * 0.02); x < cx + w * 0.35; x += dotStep) {
        const dx = (x - (cx + w * 0.03)) / (w * 0.32);
        const dy = (y - (cy + h * 0.02)) / (h * 0.28);
        const rad = Math.max(0, Math.min(1, dx * 0.85 + Math.abs(dy) * 0.26 - 0.18)) * (w * 0.0095);
        if (rad > 1.2) {
          c.beginPath();
          c.arc(x, y, rad, 0, Math.PI * 2);
          c.fill();
        }
      }
    }

    c.strokeStyle = 'rgba(235, 226, 210, 0.38)';
    c.lineWidth = w * 0.017;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - w * 0.22, cy - h * 0.195);
    c.quadraticCurveTo(cx - w * 0.33, cy - h * 0.055, cx - w * 0.295, cy + h * 0.115);
    c.stroke();

    const hubX = cx;
    const hubY = cy + h * 0.016;
    const spokeAnglesDeg = [-90, -60, -30, 0, 30, 60, 90, 120, 150, 180, 210, 240];
    const spokeR = w * 0.50;
    const ringRadii = [0.068, 0.145, 0.232, 0.328].map((r) => r * w);

    c.strokeStyle = '#0c0b16';
    c.lineCap = 'round';
    c.lineJoin = 'round';

    c.lineWidth = w * 0.010;
    for (const deg of spokeAnglesDeg) {
      const a = (deg * Math.PI) / 180;
      c.beginPath();
      c.moveTo(hubX, hubY);
      c.lineTo(hubX + Math.cos(a) * spokeR, hubY + Math.sin(a) * spokeR * 1.15);
      c.stroke();
    }

    for (let ri = 0; ri < ringRadii.length; ri++) {
      const r = ringRadii[ri];
      c.lineWidth = w * (0.0085 + ri * 0.001);
      for (let i = 0; i < spokeAnglesDeg.length; i++) {
        const a0 = (spokeAnglesDeg[i] * Math.PI) / 180;
        const nextDeg = i + 1 < spokeAnglesDeg.length ? spokeAnglesDeg[i + 1] : spokeAnglesDeg[0] + 360;
        const a1 = (nextDeg * Math.PI) / 180;
        const am = (a0 + a1) * 0.5;
        const midR = r * 0.84;
        c.beginPath();
        c.moveTo(hubX + Math.cos(a0) * r, hubY + Math.sin(a0) * r * 1.15);
        c.quadraticCurveTo(
          hubX + Math.cos(am) * midR,
          hubY + Math.sin(am) * midR * 1.15,
          hubX + Math.cos(a1) * r,
          hubY + Math.sin(a1) * r * 1.15,
        );
        c.stroke();
      }
    }
    c.restore();

    c.strokeStyle = '#0c0b16';
    c.lineWidth = w * 0.020;
    headPath();
    c.stroke();

    const drawLens = (side) => {
      const eyeOuter = () => {
        c.beginPath();
        c.moveTo(cx + side * w * 0.044, cy + h * 0.018);
        c.quadraticCurveTo(cx + side * w * 0.175, cy - h * 0.042, cx + side * w * 0.300, cy - h * 0.118);
        c.bezierCurveTo(cx + side * w * 0.292, cy + h * 0.018, cx + side * w * 0.195, cy + h * 0.080, cx + side * w * 0.044, cy + h * 0.018);
        c.closePath();
      };
      c.fillStyle = '#0c0b16';
      eyeOuter();
      c.fill();
      c.lineWidth = w * 0.026;
      c.lineJoin = 'round';
      c.strokeStyle = '#0c0b16';
      c.stroke();

      const eyeInner = () => {
        c.beginPath();
        c.moveTo(cx + side * w * 0.072, cy + h * 0.008);
        c.quadraticCurveTo(cx + side * w * 0.178, cy - h * 0.032, cx + side * w * 0.268, cy - h * 0.088);
        c.bezierCurveTo(cx + side * w * 0.258, cy + h * 0.008, cx + side * w * 0.184, cy + h * 0.054, cx + side * w * 0.072, cy + h * 0.008);
        c.closePath();
      };
      c.fillStyle = '#ede4d3';
      eyeInner();
      c.fill();

      c.save();
      eyeInner();
      c.clip();
      c.fillStyle = 'rgba(20, 26, 56, 0.13)';
      c.beginPath();
      c.ellipse(cx + side * w * 0.19, cy + h * 0.052, w * 0.155, h * 0.038, side * -0.22, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    drawLens(-1);
    drawLens(1);
    c.restore();

    c.strokeStyle = 'rgba(232, 223, 208, 0.40)';
    c.lineWidth = w * 0.0065;
    c.strokeRect(w * 0.055, h * 0.040, w * 0.89, h * 0.92);
  };

  const drawPosterPopPanels = (c, w, h) => {
    c.fillStyle = '#18143b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#227c99';
    c.beginPath(); c.moveTo(w * 0.08, h * 0.06); c.lineTo(w * 0.92, h * 0.06); c.lineTo(w * 0.92, h * 0.36); c.lineTo(w * 0.08, h * 0.44); c.closePath(); c.fill();
    c.fillStyle = '#d61f38';
    c.beginPath(); c.moveTo(w * 0.08, h * 0.48); c.lineTo(w * 0.54, h * 0.43); c.lineTo(w * 0.48, h * 0.93); c.lineTo(w * 0.08, h * 0.93); c.closePath(); c.fill();
    c.fillStyle = '#e0a040';
    c.beginPath(); c.moveTo(w * 0.59, h * 0.42); c.lineTo(w * 0.92, h * 0.39); c.lineTo(w * 0.92, h * 0.93); c.lineTo(w * 0.53, h * 0.93); c.closePath(); c.fill();
    drawHalftoneCorner(c, w, h, 35, 22, 6.0, 'rgba(16, 12, 38, 0.34)', w * 0.78);
    c.strokeStyle = '#ede4d3'; c.lineWidth = 10;
    c.beginPath(); c.moveTo(w * 0.14, h * 0.14); c.lineTo(w * 0.76, h * 0.28); c.stroke();
  };
  const drawPosterBlueprint = (c, w, h) => {
    c.fillStyle = '#18244f'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0, 213, 238, 0.22)'; c.lineWidth = 3;
    for (let x = 0; x <= w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = '#ede4d3'; c.lineWidth = 9;
    c.beginPath(); c.arc(w * 0.5, h * 0.46, w * 0.28, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(w * 0.12, h * 0.46); c.lineTo(w * 0.88, h * 0.46); c.stroke();
    c.beginPath(); c.moveTo(w * 0.5, h * 0.16); c.lineTo(w * 0.5, h * 0.76); c.stroke();
    c.fillStyle = '#d61f38'; c.fillRect(w * 0.14, h * 0.82, w * 0.34, h * 0.045);
  };

  const drawNoteStudy = (c, w, h) => {
    drawSketchPaperBase(c, w, h, 31, '#efe7d6');
    const blue = 'rgba(66, 126, 188, 0.34)';
    const lead = '#232030';
    const soft = 'rgba(46, 42, 56, 0.42)';

    c.strokeStyle = 'rgba(66, 126, 188, 0.16)'; c.lineWidth = 1.2;
    for (let x = 28; x < w; x += 32) { c.beginPath(); c.moveTo(x, 12); c.lineTo(x, h - 12); c.stroke(); }
    for (let y = 28; y < h; y += 32) { c.beginPath(); c.moveTo(12, y); c.lineTo(w - 12, y); c.stroke(); }

    const hx = 148, hy = 160;
    sketchStroke(c, hx, 24, hx, h - 20, blue, 1.5, 1);
    sketchStroke(c, hx - 96, hy - 14, hx + 96, hy - 14, blue, 1.3, 1);
    sketchOval(c, hx, hy - 10, 78, 96, blue, 1.4, 0.40);

    const helmetShellPath = () => {
      c.beginPath();
      c.moveTo(hx - 78, hy - 34);
      c.quadraticCurveTo(hx - 74, hy - 108, hx, hy - 114);
      c.quadraticCurveTo(hx + 74, hy - 108, hx + 78, hy - 34);
      c.lineTo(hx + 74, hy + 42);
      c.lineTo(hx + 46, hy + 104);
      c.lineTo(hx, hy + 118);
      c.lineTo(hx - 46, hy + 104);
      c.lineTo(hx - 74, hy + 42);
      c.closePath();
    };
    const faceplatePath = () => {
      c.beginPath();
      c.moveTo(hx - 44, hy - 94);
      c.lineTo(hx - 24, hy - 58);
      c.lineTo(hx + 24, hy - 58);
      c.lineTo(hx + 44, hy - 94);
      c.lineTo(hx + 62, hy - 22);
      c.lineTo(hx + 44, hy + 72);
      c.lineTo(hx + 22, hy + 80);
      c.lineTo(hx + 18, hy + 102);
      c.lineTo(hx - 18, hy + 102);
      c.lineTo(hx - 22, hy + 80);
      c.lineTo(hx - 44, hy + 72);
      c.lineTo(hx - 62, hy - 22);
      c.closePath();
    };

    c.save();
    helmetShellPath();
    c.fillStyle = 'rgba(182, 42, 48, 0.72)';
    c.fill();
    faceplatePath();
    c.fillStyle = 'rgba(226, 178, 70, 0.86)';
    c.fill();
    c.fillStyle = 'rgba(248, 240, 222, 0.42)';
    c.beginPath();
    c.moveTo(hx - 36, hy - 48); c.lineTo(hx - 16, hy - 48);
    c.lineTo(hx - 34, hy + 56); c.lineTo(hx - 48, hy + 40);
    c.closePath(); c.fill();
    c.restore();

    sketchHatch(c, hx + 22, hy - 86, 56, 186, 9, 'rgba(34, 30, 44, 0.28)', 1.5);

    c.save();
    c.strokeStyle = lead; c.lineCap = 'round'; c.lineJoin = 'round';
    c.lineWidth = 4.0; helmetShellPath(); c.stroke();
    c.lineWidth = 3.2; faceplatePath(); c.stroke();
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(hx - 60, hy - 20); c.lineTo(hx - 16, hy - 2);
    c.moveTo(hx + 60, hy - 20); c.lineTo(hx + 16, hy - 2);
    c.moveTo(hx - 24, hy + 58); c.lineTo(hx + 24, hy + 58);
    c.stroke();
    c.globalAlpha = 0.34; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(hx - 82, hy - 30); c.lineTo(hx - 70, hy + 50); c.stroke();
    c.beginPath(); c.moveTo(hx + 82, hy - 30); c.lineTo(hx + 70, hy + 50); c.stroke();
    c.restore();

    const drawSlit = (side) => {
      c.beginPath();
      c.moveTo(hx + side * 14, hy - 10);
      c.lineTo(hx + side * 48, hy - 20);
      c.lineTo(hx + side * 46, hy - 8);
      c.lineTo(hx + side * 16, hy - 2);
      c.closePath();
      c.fillStyle = '#58dcf0'; c.fill();
      c.strokeStyle = lead; c.lineWidth = 2.6; c.stroke();
    };
    drawSlit(-1); drawSlit(1);

    const rx = 330, ry = 180;
    c.save();
    c.strokeStyle = lead; c.lineWidth = 2.4; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(rx - 66, ry - 48); c.lineTo(rx - 22, ry - 64); c.lineTo(rx + 22, ry - 64); c.lineTo(rx + 66, ry - 48);
    c.lineTo(rx + 56, ry + 54); c.lineTo(rx, ry + 78); c.lineTo(rx - 56, ry + 54);
    c.closePath();
    c.fillStyle = 'rgba(182, 42, 48, 0.24)'; c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(rx - 62, ry - 12); c.lineTo(rx - 32, ry - 6);
    c.moveTo(rx + 62, ry - 12); c.lineTo(rx + 32, ry - 6);
    c.moveTo(rx - 34, ry + 64); c.lineTo(rx - 18, ry + 26);
    c.moveTo(rx + 34, ry + 64); c.lineTo(rx + 18, ry + 26);
    c.stroke();
    c.restore();

    sketchStroke(c, rx - 48, ry, rx + 48, ry, blue, 1.2, 1);
    sketchStroke(c, rx, ry - 48, rx, ry + 48, blue, 1.2, 1);
    c.fillStyle = '#2d3247';
    c.beginPath(); c.arc(rx, ry, 34, 0, Math.PI * 2); c.fill();
    c.strokeStyle = lead; c.lineWidth = 2.8; c.stroke();
    c.fillStyle = '#6fe6f7';
    c.beginPath(); c.arc(rx, ry, 23, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e8fbff';
    c.beginPath(); c.arc(rx, ry, 10, 0, Math.PI * 2); c.fill();
    c.strokeStyle = lead; c.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.beginPath();
      c.moveTo(rx + Math.cos(a) * 21, ry + Math.sin(a) * 21);
      c.lineTo(rx + Math.cos(a) * 33, ry + Math.sin(a) * 33);
      c.stroke();
    }

    const swatches = [
      { col: '#b82832', h: 46 },
      { col: '#e0b042', h: 46 },
      { col: '#4fd2e8', h: 30 },
      { col: '#282c42', h: 26 },
    ];
    let sy = 56;
    swatches.forEach((sw) => {
      c.fillStyle = sw.col;
      c.fillRect(422, sy, 64, sw.h);
      c.strokeStyle = lead; c.lineWidth = 2.4;
      c.strokeRect(422, sy, 64, sw.h);
      c.fillStyle = 'rgba(255, 250, 240, 0.22)';
      c.fillRect(426, sy + 4, 24, 6);
      sy += sw.h + 14;
    });

    c.fillStyle = soft;
    c.font = 'italic bold 21px "Segoe Print", "Bradley Hand", cursive';
    c.fillText('Mk study', 22, 34);
    sketchStroke(c, 22, 40, 114, 41, soft, 1.5, 1);
    c.font = 'italic 18px "Segoe Print", "Bradley Hand", cursive';
    c.fillText('core', 308, 102);
    sketchStroke(c, 330, 110, 330, 138, soft, 1.6, 1);
    c.fillText('colors', 422, 42);
  };

  const drawNoteLettering = (c, w, h) => {
    drawSketchPaperBase(c, w, h, 59, '#f5de70');
    c.fillStyle = 'rgba(198, 158, 34, 0.36)'; c.fillRect(0, 0, w, 46);
    c.save();
    c.translate(w * 0.49, h * 0.46);
    c.rotate(-0.075);
    c.fillStyle = '#191526';
    c.font = 'bold 94px "Segoe Print", "Comic Sans MS", cursive';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('fix', 0, -54);
    c.font = 'bold 80px "Segoe Print", "Comic Sans MS", cursive';
    c.fillText('hands!!', 6, 36);
    sketchStroke(c, -148, 86, 158, 78, '#b82534', 8.5, 2, 2.0);
    sketchStroke(c, -124, 104, 132, 98, '#b82534', 5.0, 1, 1.5);
    c.restore();
    const dx = 312, dy = 286;
    c.strokeStyle = '#332d42'; c.lineWidth = 3.2; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(dx - 10, dy + 32); c.lineTo(dx - 14, dy + 2);
    c.moveTo(dx - 14, dy + 2); c.lineTo(dx - 24, dy - 18);
    c.moveTo(dx - 4, dy + 2); c.lineTo(dx - 6, dy - 26);
    c.moveTo(dx + 8, dy + 2); c.lineTo(dx + 10, dy - 24);
    c.moveTo(dx + 18, dy + 8); c.lineTo(dx + 28, dy - 12);
    c.stroke();
    sketchStroke(c, dx - 30, dy - 2, dx + 34, dy - 14, '#b82534', 4.0, 1);
  };

  const shelf1 = new THREE.Group(); shelf1.position.set(5.45, 5.55, wallZ + 0.64); shelf1.rotation.z = 0.020;
  addRBox(shelf1, 6.65, 0.28, 1.28, 0.04, matSoffit, [0, 0, 0]);
  addRBox(shelf1, 0.22, 0.78, 0.90, 0.03, matTrimDark, [-2.4, -0.50, -0.16], [0.22, 0, 0]);
  addRBox(shelf1, 0.22, 0.78, 0.90, 0.03, matTrimDark, [ 2.4, -0.50, -0.16], [0.22, 0, 0]);
  const addShelfBook = (w, h, d, coverMat, pos, rotZ, bandMat = matPropCream) => {
    const bk = new THREE.Group();
    bk.position.set(pos[0], pos[1], pos[2]);
    bk.rotation.z = rotZ;
    const covT = 0.044;
    addRBox(bk, covT, h, d, 0.012, coverMat, [-(w - covT) / 2, 0, 0]);
    addRBox(bk, covT, h, d, 0.012, coverMat, [ (w - covT) / 2, 0, 0]);
    addRBox(bk, w, h, covT, 0.012, coverMat, [0, 0, (d - covT) / 2]);
    addBox(bk, w - covT * 2 + 0.01, h - 0.08, d - covT - 0.03, matPropCream, [0, -0.01, -covT / 2 + 0.005]);
    addBox(bk, w - 0.01, 0.055, 0.018, bandMat, [0,  h / 2 - 0.24, d / 2 + 0.006]);
    addBox(bk, w - 0.01, 0.055, 0.018, bandMat, [0, -h / 2 + 0.24, d / 2 + 0.006]);
    shelf1.add(bk);
  };
  addShelfBook(0.36, 1.56, 0.96, matPropTeal,  [-2.55, 0.92, 0],  0.05, matPropCream);
  addShelfBook(0.44, 1.82, 0.98, matPropPlum,  [-2.10, 1.05, 0],  0.03, matPropCream);
  addShelfBook(0.32, 1.44, 0.92, matPropAmber, [-1.68, 0.86, 0], -0.06, matTrimDark);
  addShelfBook(0.38, 1.66, 0.96, matPropSlate, [-1.18, 0.97, 0], -0.14, matPropCream);
  addBox(shelf1, 0.42, 0.04, 0.68, matTrimDark, [-1.08, 0.16, 0.0]);
  addBox(shelf1, 0.056, 1.18, 0.68, matMetal,   [-0.91, 0.73, 0.0]);
  addBox(shelf1, 0.08, 0.03, 0.70, matTrimDark, [-0.91, 1.32, 0.0]);
  const matMinionYellow = mToon('#f5d028');
  const matMinionBlue   = mToon('#285da8');
  const matMinionPocket = mToon('#1d4682');
  const matMinionBlack  = mToon('#14141d');
  const matMinionGoggle = mToon('#c2cbd6');
  const matMinionWhite  = mToon('#f5f3ed');
  const matMinionIris   = mToon('#5c3419');
  const matMinionPupil  = mToon('#0c0a12');
  const matMinionSpec   = mBasic('#ffffff');

  const addMinionFigurine = (parent, opts) => {
    const s = opts.scale ?? 0.70;
    const cylScale = opts.cylScale ?? 1.0;
    const radiusScale = opts.radiusScale ?? 1.0;
    const eyes = opts.eyes ?? 2;
    const hair = opts.hair ?? 'spiky';
    const [armLRZ, armLRX] = opts.armL ?? [-0.42, -0.14];
    const [armRRZ, armRRX] = opts.armR ?? [0.42, -0.14];

    const grp = new THREE.Group();
    grp.name = opts.name || 'minion-figurine';
    grp.position.set(...opts.pos);
    grp.rotation.y = opts.rotY ?? 0;

    const bodyR = 0.24 * s * radiusScale;
    const bodyCyl = 0.42 * s * cylScale;
    const shoeH = 0.095 * s;
    const legX = 0.090 * s * radiusScale;
    const bodyBottomY = 0.165 * s;
    const bodyCenterY = bodyBottomY + bodyR + bodyCyl * 0.5;
    const bodyTopY = bodyBottomY + bodyR * 2 + bodyCyl;

    // Boots resting flush at local y = 0 (shelf top surface)
    for (const side of [-1, 1]) {
      addRBox(grp, 0.118 * s, shoeH, 0.175 * s, 0.032 * s, matMinionBlack, [side * legX, shoeH * 0.5, 0.030 * s], [0, side * 0.08, 0]);
      const legH = bodyBottomY - shoeH + 0.10 * s;
      addMesh(grp, trackGeo(new THREE.CylinderGeometry(0.056 * s, 0.052 * s, legH, 10)), matMinionBlue, [side * legX, shoeH - 0.01 * s + legH * 0.5, 0]);
    }

    // Yellow capsule body with neat comic ink outline
    addMesh(grp, trackGeo(new THREE.CapsuleGeometry(bodyR, bodyCyl, 10, 18)), matMinionYellow, [0, bodyCenterY, 0], [0, 0, 0], false, { outlineScale: 1.065 });

    // Blue denim overalls (lower cap + waistband + tight front/back bibs + pocket + straps + buttons)
    const overallH = Math.max(0.10 * s, bodyCyl * 0.36);
    const hipY = bodyBottomY + bodyR;
    addMesh(grp, trackGeo(new THREE.SphereGeometry(bodyR * 1.042, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)), matMinionBlue, [0, hipY, 0], [0, 0, 0], false, { outlineScale: 1.042 });
    addMesh(grp, trackGeo(new THREE.CylinderGeometry(bodyR * 1.042, bodyR * 1.042, overallH, 18)), matMinionBlue, [0, hipY + overallH * 0.5, 0]);
    const bibH = Math.max(0.125 * s, bodyCyl * 0.40);
    const bibY = hipY + overallH + bibH * 0.34;
    addRBox(grp, bodyR * 1.06, bibH, 0.048 * s, 0.014 * s, matMinionBlue, [0, bibY, bodyR * 0.93]);
    addRBox(grp, bodyR * 1.06, bibH, 0.048 * s, 0.014 * s, matMinionBlue, [0, bibY, -bodyR * 0.93]);
    addRBox(grp, bodyR * 0.50, bibH * 0.52, 0.028 * s, 0.008 * s, matMinionPocket, [0, bibY - bibH * 0.06, bodyR * 1.00]);
    for (const side of [-1, 1]) {
      addRBox(grp, 0.056 * s, 0.038 * s, bodyR * 1.54, 0.009 * s, matMinionBlue, [side * bodyR * 0.53, bibY + bibH * 0.36, 0], [0.06, side * 0.08, side * -0.18]);
      addMesh(grp, trackGeo(new THREE.SphereGeometry(0.026 * s, 8, 6)), matMinionBlack, [side * bodyR * 0.40, bibY + bibH * 0.30, bodyR * 1.00]);
    }

    // Goggle strap & prominent metallic silver goggle(s)
    const eyeY = hipY + bodyCyl * 0.72 + bodyR * 0.16;
    addMesh(grp, trackGeo(new THREE.TorusGeometry(bodyR * 1.012, 0.038 * s, 8, 22)), matMinionBlack, [0, eyeY, 0], [Math.PI / 2, 0, 0]);
    const addEye = (ex, ez, rotY, gR, tube) => {
      const eg = new THREE.Group();
      eg.position.set(ex, eyeY, ez);
      eg.rotation.y = rotY;
      addMesh(eg, trackGeo(new THREE.CylinderGeometry(gR * 0.98, gR * 0.98, 0.052 * s, 16)), matMinionBlack, [0, 0, -0.008 * s], [Math.PI / 2, 0, 0]);
      addMesh(eg, trackGeo(new THREE.TorusGeometry(gR, tube, 10, 20)), matMinionGoggle, [0, 0, 0.020 * s]);
      addMesh(eg, trackGeo(new THREE.CircleGeometry(gR * 0.86, 16)), matMinionWhite, [0, 0, 0.022 * s]);
      addMesh(eg, trackGeo(new THREE.CircleGeometry(gR * 0.45, 14)), matMinionIris, [0, -0.004 * s, 0.026 * s]);
      addMesh(eg, trackGeo(new THREE.CircleGeometry(gR * 0.25, 12)), matMinionPupil, [0, -0.004 * s, 0.030 * s]);
      addMesh(eg, trackGeo(new THREE.CircleGeometry(gR * 0.12, 10)), matMinionSpec, [gR * 0.14, gR * 0.16, 0.034 * s]);
      grp.add(eg);
    };
    if (eyes === 1) {
      addEye(0, bodyR * 0.99, 0, 0.148 * s * radiusScale, 0.042 * s);
    } else {
      addEye(-0.095 * s * radiusScale, bodyR * 0.94, -0.20, 0.095 * s * radiusScale, 0.032 * s);
      addEye( 0.095 * s * radiusScale, bodyR * 0.94,  0.20, 0.095 * s * radiusScale, 0.032 * s);
    }

    // Smile arc beneath goggles
    addMesh(grp, trackGeo(new THREE.TorusGeometry(0.076 * s, 0.014 * s, 6, 12, Math.PI * 0.80)), matMinionBlack, [0, eyeY - 0.155 * s, bodyR * 0.98], [0, 0, Math.PI * 1.10]);

    // Natural playful posed arms + black gloves
    const armY = hipY + overallH + bibH * 0.20;
    const armLen = 0.25 * s;
    const addArm = (side, rz, rx) => {
      const ag = new THREE.Group();
      ag.position.set(side * bodyR * 0.94, armY, 0.01 * s);
      ag.rotation.set(rx, 0, rz);
      addMesh(ag, trackGeo(new THREE.CylinderGeometry(0.042 * s, 0.036 * s, armLen, 8)), matMinionYellow, [0, -armLen * 0.5, 0], [0, 0, 0], false, { outlineScale: 1.08 });
      addMesh(ag, trackGeo(new THREE.TorusGeometry(0.044 * s, 0.018 * s, 6, 12)), matMinionBlack, [0, -armLen, 0], [Math.PI / 2, 0, 0]);
      addMesh(ag, trackGeo(new THREE.SphereGeometry(0.056 * s, 10, 8)), matMinionBlack, [0, -armLen - 0.042 * s, 0]);
      grp.add(ag);
    };
    addArm(-1, armLRZ, armLRX);
    addArm( 1, armRRZ, armRRX);

    // Distinct hairstyles
    if (hair === 'spiky') {
      for (const [hx, hz, rx, rz, hLen] of [
        [-0.038, 0.01, 0.08, 0.22, 0.115],
        [ 0.000, -0.02, -0.14, 0.04, 0.130],
        [ 0.040, 0.02, 0.12, -0.20, 0.108],
      ]) {
        addMesh(grp, trackGeo(new THREE.CylinderGeometry(0.006 * s, 0.013 * s, hLen * s, 6)), matMinionBlack, [hx * s, bodyTopY + hLen * s * 0.30, hz * s], [rx, 0, rz]);
      }
    } else if (hair === 'parted') {
      for (const side of [-1, 1]) {
        addMesh(grp, trackGeo(new THREE.CylinderGeometry(0.006 * s, 0.014 * s, 0.105 * s, 6)), matMinionBlack, [side * 0.038 * s, bodyTopY + 0.014 * s, 0.01 * s], [0.08, 0, side * -0.92]);
      }
    }

    parent.add(grp);
  };

  addMinionFigurine(shelf1, { name: 'minion-kevin',  pos: [0.58, 0.14, 0.08], rotY:  0.22, scale: 0.72, cylScale: 1.24, radiusScale: 0.94, eyes: 2, hair: 'spiky',  armL: [-0.36, -0.10], armR: [2.20, -0.22] });
  addMinionFigurine(shelf1, { name: 'minion-bob',    pos: [1.06, 0.14, 0.20], rotY: -0.04, scale: 0.64, cylScale: 0.56, radiusScale: 1.08, eyes: 2, hair: 'bald',   armL: [-1.92, -0.28], armR: [1.92, -0.28] });
  addMinionFigurine(shelf1, { name: 'minion-stuart', pos: [1.54, 0.14, 0.09], rotY: -0.24, scale: 0.68, cylScale: 0.92, radiusScale: 1.00, eyes: 1, hair: 'parted', armL: [-0.46, -0.10], armR: [0.68, -0.30] });
  roomGroup.add(shelf1);

  const shelf2 = new THREE.Group(); shelf2.position.set(7.85, 7.65, wallZ + 0.54); shelf2.rotation.z = -0.025;
  addRBox(shelf2, 3.2, 0.24, 1.08, 0.04, matSoffit, [0, 0, 0]);
  addRBox(shelf2, 0.18, 0.64, 0.78, 0.03, matTrimDark, [-1.05, -0.43, -0.18], [0.22, 0, 0]);
  addRBox(shelf2, 0.18, 0.64, 0.78, 0.03, matTrimDark, [ 1.05, -0.43, -0.18], [0.22, 0, 0]);
  addRBox(shelf2, 0.98, 0.50, 0.74, 0.03, matPropTeal, [-0.66, 0.37, 0.02]);
  addBox(shelf2,  1.00, 0.028, 0.76, matTrimDark, [-0.66, 0.60, 0.02]);
  addRBox(shelf2, 1.04, 0.13, 0.80, 0.03, matChassisDark, [-0.66, 0.675, 0.02]);
  addBox(shelf2,  0.38, 0.17, 0.022, matPropCream, [-0.66, 0.36, 0.398]);
  addBox(shelf2,  0.16, 0.042, 0.028, matMetal,    [-0.66, 0.49, 0.402]);
  const caddy = new THREE.Group(); caddy.position.set(0.62, 0.12, 0.04); caddy.rotation.y = 0.18;
  addRBox(caddy, 0.86, 0.24, 0.66, 0.025, matPropSlate, [0, 0.12, 0]);
  addRBox(caddy, 0.86, 0.50, 0.32, 0.025, matPropSlate, [0, 0.25, -0.17]);
  addBox(caddy,  0.78, 0.02, 0.28, matTrimDark, [0, 0.24, 0.15]);
  addBox(caddy,  0.86, 0.055, 0.02, matPropCyan, [0, 0.15, 0.335]);
  addMesh(caddy, trackGeo(new THREE.CylinderGeometry(0.10, 0.10, 0.86, 12)), matPropCream, [-0.21, 0.56, -0.16], [0, 0, -0.12]);
  addMesh(caddy, trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 12)), matPropCyan,  [ 0.19, 0.41, -0.15]);
  addMesh(caddy, trackGeo(new THREE.CylinderGeometry(0.118, 0.118, 0.07, 12)), matPropAmber, [0.19, 0.71, -0.15]);
  addRBox(caddy, 0.42, 0.34, 0.08, 0.015, matPropTeal, [-0.06, 0.40, 0.16], [-0.14, 0, 0.04]);
  shelf2.add(caddy);
  roomGroup.add(shelf2);

  const memoGroup = new THREE.Group();
  memoGroup.name = 'pinboard-memo';
  memoGroup.position.set(0.15, 6.15, wallZ + 0.04);
  addFrame4(memoGroup, 3.82, 1.18, 0.15, 0.16, 0.16, matFrameOuter);
  addFrame4(memoGroup, 3.856, 1.216, 0.084, 0.032, 0.188, matFrameLip);
  addBox(memoGroup, 3.82, 1.18, 0.05, mToon('#322a66'), [0, 0, 0.04]);

  const makeCurvedNoteGeo = (w, h, curlAmp, twist) => {
    const geo = new THREE.PlaneGeometry(w, h, 3, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const u = px / w;
      const t = (h * 0.5 - py) / h;
      const dz = Math.pow(t, 2.0) * curlAmp + u * t * twist;
      pos.setZ(i, dz);
    }
    geo.computeVertexNormals();
    return trackGeo(geo);
  };
  const matPinHeadColors = [mToon('#d61f38'), matPropCyan];
  const noteShadowMat = trackMat(new THREE.MeshBasicMaterial({
    color: '#09061a',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  }));
  const pinStemGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.008, 0.068, 6));
  pinStemGeo.rotateX(Math.PI / 2);
  const pinHeadGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.034, 10));
  pinHeadGeo.rotateX(Math.PI / 2);
  const pinCollarGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.024, 8));
  pinCollarGeo.rotateX(Math.PI / 2);

  const noteSpecs = [
    { name: 'note-study',     x: -0.82, y:  0.00, w: 1.68, h: 0.98, cw: 512, ch: 312, rotZ:  0.025, curl: 0.055, twist:  0.016, draw: drawNoteStudy },
    { name: 'note-lettering', x:  1.06, y: -0.01, w: 1.04, h: 0.94, cw: 384, ch: 348, rotZ: -0.055, curl: 0.068, twist: -0.020, draw: drawNoteLettering },
  ];
  noteSpecs.forEach((n, idx) => {
    const ncv = document.createElement('canvas'); ncv.width = n.cw; ncv.height = n.ch;
    n.draw(ncv.getContext('2d'), ncv.width, ncv.height);
    const nTex = trackTex(new THREE.CanvasTexture(ncv));
    nTex.colorSpace = THREE.SRGBColorSpace;
    nTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
    const nGrp = new THREE.Group();
    nGrp.name = n.name;
    nGrp.position.set(n.x, n.y, 0.068);
    nGrp.rotation.z = n.rotZ;

    addMesh(nGrp, trackGeo(new THREE.PlaneGeometry(n.w, n.h)), noteShadowMat, [0.028, -0.032, 0.001], [0, 0, 0], false, { dynamic: true });
    addMesh(nGrp, makeCurvedNoteGeo(n.w, n.h, n.curl, n.twist), mToon('#ffffff', { map: nTex, side: THREE.DoubleSide }), [0, 0, 0.006], [0, 0, 0], false, { dynamic: true });
    const pinY = n.h * 0.5 - 0.11;
    addMesh(nGrp, pinStemGeo, matMetal, [0, pinY, 0.020]);
    addMesh(nGrp, pinCollarGeo, matPinHeadColors[idx % matPinHeadColors.length], [0, pinY, 0.046]);
    addMesh(nGrp, pinHeadGeo, matPinHeadColors[idx % matPinHeadColors.length], [0, pinY, 0.064]);
    memoGroup.add(nGrp);
  });
  addMesh(roomGroup, trackGeo(new THREE.PlaneGeometry(5.8, 2.3)), matVioletWash, [0.15, 6.15, wallZ + 0.02], [0, 0, 0], false, { dynamic: true });
  roomGroup.add(memoGroup);

  const clockGroup = new THREE.Group(); clockGroup.position.set(2.08, 7.98, wallZ + 0.10);
  addMesh(clockGroup, trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 24)), matTrimDark, [0, 0, 0], [Math.PI / 2, 0, 0]);
  addMesh(clockGroup, trackGeo(new THREE.TorusGeometry(0.64, 0.075, 10, 26)), matSoffit, [0, 0, 0.08]);
  addMesh(clockGroup, trackGeo(new THREE.CircleGeometry(0.58, 24)), matPropSlate, [0, 0, 0.04]);
  addBox(clockGroup, 0.06, 0.34, 0.04, matAmberGlow, [0, 0.13, 0.09]);
  addBox(clockGroup, 0.28, 0.06, 0.04, matCyanGlow, [0.10, 0, 0.09], [0, 0, -0.45]);
  addMesh(clockGroup, trackGeo(new THREE.SphereGeometry(0.055, 8, 6)), matMetal, [0, 0, 0.11]);
  roomGroup.add(clockGroup);

  addFramedPoster(roomGroup, [-0.55, 3.22, wallZ + 0.02], [0, 0, -0.015], 1.72, 2.38, { name: 'frame-signal',    matBorder: 0, drawFn: drawPosterSpiderMask, texWidth: 768 });
  addFramedPoster(roomGroup, [ 1.78, 3.22, wallZ + 0.02], [0, 0,  0.016], 1.72, 2.38, { name: 'frame-awakening', matBorder: 0, url: '/intro/room/poster-transformers.jpg', drawFn: drawDiptychAwakening, texWidth: 512 });

  const roomAssetBase = '/intro/';
  const ROOM_ART_MANIFEST = {
    'frame-yuvaan-hero':    { url: `${roomAssetBase}room/poster-got.jpg`, drawFn: drawDiptychSignal, texWidth: 512 },
    'frame-pop-secondary':  { url: `${roomAssetBase}room/poster-pop-naruto.jpg`, drawFn: drawPosterPopPanels, texWidth: 512 },
    'frame-left-secondary': { url: `${roomAssetBase}room/poster-left-bat-signal.jpg`, drawFn: drawPosterBlueprint, texWidth: 512 },
  };
  const HERO_POSTER_PREVIEWS = {
    batman: 'room/hero-concept-c-batman.jpg',
  };
  const heroPreviewKey = (typeof window !== 'undefined')
    ? new URLSearchParams(window.location.search).get('heroPoster')
    : null;
  const heroPreviewUrl = heroPreviewKey && HERO_POSTER_PREVIEWS[heroPreviewKey]
    ? `${roomAssetBase}${HERO_POSTER_PREVIEWS[heroPreviewKey]}`
    : null;

  addFramedPoster(roomGroup, [4.85, 4.32, wallZ + 0.02], [0, 0, -0.032], 1.28, 1.68, { name: 'frame-tech-creative', matBorder: 0.10, frameW: 0.11, drawFn: drawPosterSky });
  addFramedPoster(roomGroup, [10.75, 4.48, wallZ + 0.02], [0, 0,  0.045], 1.80, 2.00, { name: 'frame-ambient-back',  url: '/intro/room/poster-pokemon.jpg', drawFn: drawPosterWave, texWidth: 512 });
  addFramedPoster(roomGroup, [wallRightX - 0.02, 3.7, -2.4], [0, -Math.PI / 2,  0.03], 2.8, 3.9, { name: 'frame-yuvaan-hero',    matBorder: 0, ...ROOM_ART_MANIFEST['frame-yuvaan-hero'], ...(heroPreviewUrl ? { url: heroPreviewUrl } : {}) });
  addFramedPoster(roomGroup, [wallRightX - 0.02, 3.5,  3.8], [0, -Math.PI / 2, -0.04], 2.6, 3.5, { name: 'frame-pop-secondary',  ...ROOM_ART_MANIFEST['frame-pop-secondary'] });
  const pegW = 2.46, pegH = 1.76, pegBoardD = 0.09, pegFrameW = 0.07;
  const pegCanvas = document.createElement('canvas'); pegCanvas.width = 512; pegCanvas.height = 384;
  const pegCtx = pegCanvas.getContext('2d');
  const pegBg = pegCtx.createLinearGradient(0, 0, 0, 384);
  pegBg.addColorStop(0, '#27214f');
  pegBg.addColorStop(1, '#1c1738');
  pegCtx.fillStyle = pegBg;
  pegCtx.fillRect(0, 0, 512, 384);
  const pegEdgeL = pegCtx.createLinearGradient(0, 0, 18, 0);
  pegEdgeL.addColorStop(0, 'rgba(7,5,18,0.52)'); pegEdgeL.addColorStop(1, 'rgba(7,5,18,0)');
  pegCtx.fillStyle = pegEdgeL; pegCtx.fillRect(0, 0, 18, 384);
  const pegEdgeR = pegCtx.createLinearGradient(512, 0, 494, 0);
  pegEdgeR.addColorStop(0, 'rgba(7,5,18,0.52)'); pegEdgeR.addColorStop(1, 'rgba(7,5,18,0)');
  pegCtx.fillStyle = pegEdgeR; pegCtx.fillRect(494, 0, 18, 384);
  const pegEdgeT = pegCtx.createLinearGradient(0, 0, 0, 18);
  pegEdgeT.addColorStop(0, 'rgba(7,5,18,0.56)'); pegEdgeT.addColorStop(1, 'rgba(7,5,18,0)');
  pegCtx.fillStyle = pegEdgeT; pegCtx.fillRect(0, 0, 512, 18);
  const pegEdgeB = pegCtx.createLinearGradient(0, 384, 0, 368);
  pegEdgeB.addColorStop(0, 'rgba(7,5,18,0.34)'); pegEdgeB.addColorStop(1, 'rgba(7,5,18,0)');
  pegCtx.fillStyle = pegEdgeB; pegCtx.fillRect(0, 368, 512, 16);
  const pegCols = 14, pegRows = 10;
  const pegPadX = 32, pegPadY = 30;
  const pegStepX = (512 - pegPadX * 2) / (pegCols - 1);
  const pegStepY = (384 - pegPadY * 2) / (pegRows - 1);
  const pegRy = 5.4, pegRx = pegRy * ((pegH / 384) / (pegW / 512));
  for (let r = 0; r < pegRows; r++) {
    for (let c = 0; c < pegCols; c++) {
      const hx = pegPadX + c * pegStepX;
      const hy = pegPadY + r * pegStepY;
      pegCtx.fillStyle = 'rgba(154,148,220,0.28)';
      pegCtx.beginPath(); pegCtx.ellipse(hx, hy + 1.3, pegRx + 0.6, pegRy + 0.4, 0, 0, Math.PI * 2); pegCtx.fill();
      pegCtx.fillStyle = '#0e0b22';
      pegCtx.beginPath(); pegCtx.ellipse(hx, hy, pegRx, pegRy, 0, 0, Math.PI * 2); pegCtx.fill();
      pegCtx.fillStyle = '#080615';
      pegCtx.beginPath(); pegCtx.ellipse(hx, hy - 0.9, pegRx * 0.78, pegRy * 0.72, 0, 0, Math.PI * 2); pegCtx.fill();
    }
  }
  const pegTex = trackTex(new THREE.CanvasTexture(pegCanvas));
  pegTex.colorSpace = THREE.SRGBColorSpace;
  pegTex.wrapS = THREE.ClampToEdgeWrapping;
  pegTex.wrapT = THREE.ClampToEdgeWrapping;
  pegTex.minFilter = THREE.LinearMipmapLinearFilter;
  pegTex.magFilter = THREE.LinearFilter;
  pegTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const pegGrp = new THREE.Group();
  pegGrp.name = 'pegboard';
  pegGrp.position.set(wallRightX - 0.22, 2.05, 0.8);
  pegGrp.rotation.y = -Math.PI / 2;
  addBox(pegGrp, pegW, pegH, pegBoardD, mToon('#ffffff', { map: pegTex }), [0, 0, -0.015]);
  addFrame4(pegGrp, pegW, pegH, pegFrameW, 0.12, 0.06, matTrimDark);
  addFrame4(pegGrp, pegW, pegH, 0.036, 0.022, 0.082, matFrameLip);
  const pegStandoffGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 12));
  for (const sx of [-1.10, 1.10]) {
    for (const sy of [-0.74, 0.74]) {
      addMesh(pegGrp, pegStandoffGeo, matMetal, [sx, sy, -0.14], [Math.PI / 2, 0, 0]);
    }
  }

  const pegHoleX = (c) => ((pegPadX + c * pegStepX) / 512 - 0.5) * pegW;
  const pegHoleY = (r) => (0.5 - (pegPadY + r * pegStepY) / 384) * pegH;
  const pegFrontZ = pegBoardD / 2 - 0.015;
  const pegFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 8));
  const pegTipGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.056, 8));
  const addPegHook = (c, r, armLen = 0.085) => {
    const hx = pegHoleX(c), hy = pegHoleY(r);
    addMesh(pegGrp, pegFlangeGeo, matMetal, [hx, hy, pegFrontZ + 0.006], [Math.PI / 2, 0, 0]);
    const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, armLen + 0.012, 8));
    addMesh(pegGrp, shaftGeo, matMetal, [hx, hy, pegFrontZ + armLen / 2 - 0.004], [Math.PI / 2, 0, 0]);
    addMesh(pegGrp, pegTipGeo, matMetal, [hx, hy + 0.020, pegFrontZ + armLen]);
    return { hx, hy };
  };

  const rulerPeg = addPegHook(1, 2, 0.085);
  const rulerGrp = new THREE.Group();
  rulerGrp.position.set(rulerPeg.hx, rulerPeg.hy, pegFrontZ + 0.042);
  rulerGrp.rotation.z = -0.055;
  const rulerShape = new THREE.Shape();
  rulerShape.moveTo(-0.07, -0.08);
  rulerShape.lineTo( 1.05, -0.08);
  rulerShape.lineTo( 1.05,  0.08);
  rulerShape.lineTo(-0.07,  0.08);
  rulerShape.closePath();
  const rulerHole = new THREE.Path();
  rulerHole.absarc(0, 0, 0.028, 0, Math.PI * 2, true);
  rulerShape.holes.push(rulerHole);
  const rulerGeo = trackGeo(new THREE.ExtrudeGeometry(rulerShape, { depth: 0.030, bevelEnabled: false }));
  rulerGeo.translate(0, 0, -0.015);
  addMesh(rulerGrp, rulerGeo, matPropAmber);
  for (let t = 0; t < 9; t++) {
    const isMajor = (t % 4 === 0);
    const th = isMajor ? 0.082 : 0.052;
    addBox(rulerGrp, 0.018, th, 0.008, matTrimDark, [0.10 + t * 0.11, 0.08 - th / 2, 0.017]);
  }
  pegGrp.add(rulerGrp);

  const triPeg = addPegHook(10, 2, 0.085);
  const triShape = new THREE.Shape();
  triShape.moveTo(-0.16,  0.36);
  triShape.lineTo(-0.16, -0.52);
  triShape.lineTo( 0.52, -0.52);
  triShape.closePath();
  const triCutout = new THREE.Path();
  triCutout.moveTo(-0.04,  0.07);
  triCutout.lineTo( 0.30, -0.40);
  triCutout.lineTo(-0.04, -0.40);
  triCutout.closePath();
  triShape.holes.push(triCutout);
  const triGeo = trackGeo(new THREE.ExtrudeGeometry(triShape, { depth: 0.030, bevelEnabled: false }));
  triGeo.translate(0, 0, -0.015);
  addMesh(pegGrp, triGeo, matPropCyan, [triPeg.hx, triPeg.hy, pegFrontZ + 0.042]);

  const trayX = pegHoleX(3), trayBotY = -0.60, trayD = 0.24, trayW = 1.04;
  const clipL = addPegHook(1, 7, 0.024);
  const clipR = addPegHook(5, 7, 0.024);
  addBox(pegGrp, trayW, 0.030, trayD, matPropSlate, [trayX, trayBotY + 0.015, pegFrontZ + trayD / 2]);
  addBox(pegGrp, trayW, 0.215, 0.030, matTrimDark, [trayX, trayBotY + 0.1075, pegFrontZ + 0.015]);
  addBox(pegGrp, trayW, 0.105, 0.025, matPropSlate, [trayX, trayBotY + 0.0675, pegFrontZ + trayD - 0.0125]);
  addBox(pegGrp, 0.028, 0.105, trayD - 0.030, matPropSlate, [trayX - trayW / 2 + 0.014, trayBotY + 0.0675, pegFrontZ + 0.015 + (trayD - 0.030) / 2]);
  addBox(pegGrp, 0.028, 0.105, trayD - 0.030, matPropSlate, [trayX + trayW / 2 - 0.014, trayBotY + 0.0675, pegFrontZ + 0.015 + (trayD - 0.030) / 2]);
  addMesh(pegGrp, pegFlangeGeo, matMetal, [clipL.hx, clipL.hy, pegFrontZ + 0.034], [Math.PI / 2, 0, 0]);
  addMesh(pegGrp, pegFlangeGeo, matMetal, [clipR.hx, clipR.hy, pegFrontZ + 0.034], [Math.PI / 2, 0, 0]);
  const trayFloorY = trayBotY + 0.030;
  const markerGrp = new THREE.Group();
  markerGrp.position.set(trayX - 0.24, trayFloorY, pegFrontZ + 0.125);
  markerGrp.rotation.z = 0.16;
  addMesh(markerGrp, trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 10)), matPropCream, [0, 0.22, 0]);
  addMesh(markerGrp, trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 10)), matPropCyan, [0, 0.51, 0]);
  pegGrp.add(markerGrp);
  const brushGrp = new THREE.Group();
  brushGrp.position.set(trayX + 0.16, trayFloorY, pegFrontZ + 0.115);
  brushGrp.rotation.z = -0.19;
  addMesh(brushGrp, trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.48, 10)), matPropAmber, [0, 0.24, 0]);
  addMesh(brushGrp, trackGeo(new THREE.CylinderGeometry(0.024, 0.022, 0.09, 10)), matMetal, [0, 0.525, 0]);
  addMesh(brushGrp, trackGeo(new THREE.ConeGeometry(0.021, 0.085, 8)), matTrimDark, [0, 0.612, 0]);
  pegGrp.add(brushGrp);

  const tapePeg = addPegHook(10, 7, 0.132);
  addMesh(
    pegGrp,
    trackGeo(new THREE.TorusGeometry(0.140, 0.055, 10, 22)),
    matPropCream,
    [tapePeg.hx, tapePeg.hy - 0.070, pegFrontZ + 0.066],
  );

  addPegHook(12, 2, 0.078);
  addPegHook(7, 4, 0.078);
  addPegHook(12, 7, 0.078);

  roomGroup.add(pegGrp);
  addFramedPoster(roomGroup, [wallLeftX + 0.02, 3.6, -1.6], [0, Math.PI / 2, -0.025], 2.6, 3.6, { name: 'frame-left-secondary', ...ROOM_ART_MANIFEST['frame-left-secondary'] });

  roomGroup.updateMatrixWorld(true);
  const buckets = new Map();
  const normalizeForMerge = (src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    return g;
  };
  for (const m of staticMeshes) {
    if (!m.parent || m.isInstancedMesh || separate.has(m)) continue;
    const key = m.material.uuid;
    let bucket = buckets.get(key);
    if (!bucket) { bucket = { mat: m.material, geos: [], meshes: [] }; buckets.set(key, bucket); }
    const g = normalizeForMerge(m.geometry);
    g.applyMatrix4(m.matrixWorld);
    bucket.geos.push(g);
    bucket.meshes.push(m);
  }
  const mergedGroup = new THREE.Group();
  mergedGroup.name = 'room-static-merged';
  for (const { mat, geos, meshes } of buckets.values()) {
    if (geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    trackGeo(merged);
    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedGroup.add(mergedMesh);
    for (const m of meshes) m.parent.remove(m);
  }
  roomGroup.add(mergedGroup);

  const beams = [];
  if (theme.beams !== false) {
    const bc = document.createElement('canvas'); bc.width = 64; bc.height = 256;
    const bx = bc.getContext('2d');
    const vg = bx.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(0.15, 'rgba(255,255,255,0.85)');
    vg.addColorStop(0.55, 'rgba(255,255,255,1)'); vg.addColorStop(0.85, 'rgba(255,255,255,0.45)');
    vg.addColorStop(1, 'rgba(255,255,255,0)');
    bx.fillStyle = vg; bx.fillRect(0, 0, 64, 256);
    const imgData = bx.getImageData(0, 0, 64, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 64; x++) {
        const u = (x / 63) * 2 - 1;
        imgData.data[(y * 64 + x) * 4 + 3] = Math.round(imgData.data[(y * 64 + x) * 4 + 3] * Math.max(0, 1 - u * u) ** 2);
      }
    }
    bx.putImageData(imgData, 0, 0);
    const beamTex = trackTex(new THREE.CanvasTexture(bc));
    beamTex.wrapS = THREE.ClampToEdgeWrapping; beamTex.wrapT = THREE.ClampToEdgeWrapping;

    const beamConfigs = [
      { color: theme.cyan || '#00e5ff',    pos: [-8.0, 11.5, -4.5], rot: [-0.15, 0,  0.48], baseOpacity: 0.028, swaySpeed: 0.35, swayAmp: 0.04, swayPhase: 0.0 },
      { color: theme.yellow || '#ffd400',  pos: [-2.2, 12.0, -5.0], rot: [-0.12, 0,  0.14], baseOpacity: 0.022, swaySpeed: 0.42, swayAmp: 0.035, swayPhase: 1.8 },
      { color: '#bb33cc',                  pos: [ 3.4, 12.0, -5.0], rot: [-0.12, 0, -0.18], baseOpacity: 0.026, swaySpeed: 0.38, swayAmp: 0.04, swayPhase: 3.5 },
      { color: theme.cyan || '#00e5ff',    pos: [ 8.6, 11.5, -4.5], rot: [-0.15, 0, -0.46], baseOpacity: 0.030, swaySpeed: 0.32, swayAmp: 0.045, swayPhase: 5.1 },
    ];
    const count = isMobile ? 3 : 4;
    for (let i = 0; i < count; i++) {
      const cfg = beamConfigs[i];
      const mesh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 2.4, 18, 12, 1, true)),
        trackMat(new THREE.MeshBasicMaterial({
          color: new THREE.Color(cfg.color), map: beamTex, transparent: true, opacity: cfg.baseOpacity,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
        })),
      );
      mesh.position.set(...cfg.pos); mesh.rotation.set(...cfg.rot);
      mesh.renderOrder = -40; mesh.frustumCulled = false;
      scene.add(mesh);
      beams.push({ mesh, mat: mesh.material, ...cfg });
    }
  }

  const sc = document.createElement('canvas'); sc.width = 16; sc.height = 16;
  const sx = sc.getContext('2d');
  const g = sx.createRadialGradient(8, 8, 0, 8, 8, 8);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = g; sx.fillRect(0, 0, 16, 16);
  const sparkTex = trackTex(new THREE.CanvasTexture(sc));

  let sparks = null, sparkVelocities = null, sparkCount = 0;
  if (theme.particles !== false) {
    sparkCount = isMobile ? 70 : 150;
    const palette = [new THREE.Color(1, 1, 1), new THREE.Color(theme.cyan || '#00e5ff'), new THREE.Color('#bb33cc'), new THREE.Color(theme.yellow || '#ffd400')];
    const positions = new Float32Array(sparkCount * 3);
    const colors = new Float32Array(sparkCount * 3);
    sparkVelocities = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
      sparkVelocities[i * 3] = (Math.random() - 0.5) * 0.10;
      sparkVelocities[i * 3 + 1] = 0.02 + Math.random() * 0.05;
      sparkVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.10;
      const pc = palette[i % palette.length];
      colors[i * 3] = pc.r; colors[i * 3 + 1] = pc.g; colors[i * 3 + 2] = pc.b;
    }
    const sparkGeo = trackGeo(new THREE.BufferGeometry());
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    sparks = new THREE.Points(sparkGeo, trackMat(new THREE.PointsMaterial({
      map: sparkTex, size: 0.075, sizeAttenuation: true, transparent: true,
      opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true,
    })));
    sparks.frustumCulled = false;
    scene.add(sparks);
  }

  let hovered = null;
  let touched = false;
  let steamTime = 0;
  let lampLevel = 1;

  function setHover(key) {
    hovered = key;
  }

  function activate(key) {
    const spot = hotspots[key];
    if (!spot || _disposed) return false;
    touched = true;
    spot.energy = 1;
    spot.glow = 1;
    if (key === 'lamp') spot.on = !spot.on;
    if (key === 'monitor') {
      monitorIndex = (monitorIndex + 1) % monitorScreens.length;
      monitorScreens[monitorIndex]();
      monTex.needsUpdate = true;
      monitorKick = 1;
    }
    if (key === 'mug') steamTime = 6;
    return spot.on;
  }

  function updateHotspots(dt, time, progress, focus, reducedMotion) {
    const dim = 1 - focus * 0.6;
    const lamp = hotspots.lamp;
    lampLevel += ((lamp.on ? 1 : 0) - lampLevel) * Math.min(1, dt * 14);
    lampLight.intensity = 26 * lampLevel * dim;
    matBulb.color.setRGB(0.17 + 0.83 * lampLevel, 0.12 + 0.46 * lampLevel, 0.15 * (1 + lampLevel * 0.1));
    matPool.opacity = lampLevel * dim;
    windowFillLight.intensity = 30 * dim;
    rightCornerFill.intensity = 14 * dim;

    const inviting = !touched && !reducedMotion && progress < 0.08;
    const names = Object.keys(hotspots);
    for (let i = 0; i < names.length; i++) {
      const spot = hotspots[names[i]];
      const invite = inviting ? Math.max(0, Math.sin(time * 1.5 - i * 1.1)) ** 10 * 0.7 : 0;
      const target = hovered === names[i] ? 1 : invite;
      spot.glow += (target - spot.glow) * Math.min(1, dt * 9);
      spot.energy = Math.max(0, spot.energy - dt * 1.3);
      for (let k = 0; k < spot.outlines.length; k++) {
        const node = spot.outlines[k];
        node.material = spot.glow > 0.06 ? matHover : matOutline;
        node.scale.setScalar(spot.scales[k] * (1 + spot.glow * 0.035));
      }
    }
    const sway = reducedMotion ? 0 : 1;
    shadePivot.rotation.z = 0.84 + Math.sin(time * 15) * lamp.energy * 0.07 * sway;
    mugGroup.rotation.z = Math.sin(time * 19) * hotspots.mug.energy * 0.08 * sway;

    steamTime = Math.max(0, steamTime - dt);
    const strength = Math.min(1, steamTime / 1.5);
    for (const puff of steam) {
      puff.visible = strength > 0;
      if (!puff.visible) continue;
      const life = ((reducedMotion ? 0 : time * 0.4) + puff.userData.offset) % 1;
      puff.position.set(Math.sin(life * 5 + puff.userData.offset * 9) * 0.13, 0.75 + life * 1.5, 0);
      puff.scale.setScalar(0.45 + life * 0.8);
      puff.material.opacity = Math.sin(life * Math.PI) * 0.75 * strength;
    }
    monitorKick = Math.max(0, monitorKick - dt * 2.2);
  }

  function setQualityTier(tier) {
    if (_qualityTier === tier) return;
    _qualityTier = tier;
    if (tier === 'low') {
      if (sparks) sparks.visible = false;
      for (const ol of outlineMeshes) ol.visible = false;
      if (beams.length > 2) beams[beams.length - 1].mesh.visible = false;
    }
  }

  const tmpWashBase = new THREE.Color('#00e5ff');
  const tmpWashCrimson = new THREE.Color('#ff1e42');

  function update({ dt, time, progress = 0, awakeAmt = 0, crimsonAmt = 0, signalAmt = 0, focus = 0, ctaAmount = 0, turnEnergy = 0, reducedMotion = false }) {
    if (_disposed) return;
    updateHotspots(dt, time, progress, focus, reducedMotion);
    if (dome) {
      dome.position.copy(camera.position);
      dome.material.uniforms.uCta.value = ctaAmount;
      dome.material.uniforms.uTurnEnergy.value = turnEnergy * (1 - focus);
    }
    const sigBoost = Math.min(1, Math.max(Math.max(signalAmt, turnEnergy * 0.45) * (1 - focus), monitorKick * 0.8));
    if (monScreenMat) {
      monScreenMat.uniforms.uSignal.value = sigBoost;
      monScreenMat.uniforms.uTime.value = time;
      monScreenMat.uniforms.uReduced.value = reducedMotion ? 1.0 : 0.0;
    }
    if (monBackWashMat) {
      monBackWashMat.color.lerpColors(tmpWashBase, tmpWashCrimson, sigBoost * 0.78);
      monBackWashMat.opacity = 0.11 + sigBoost * 0.12;
    }
    if (riftDecal && riftDecalMat) {
      const footprintFade = 1 - focus * 0.75;
      const pulse = reducedMotion ? 1.0 : (0.90 + 0.10 * Math.sin(time * 4.2));
      const op = crimsonAmt * 0.72 * footprintFade * pulse;
      riftDecal.visible = op > 0.015;
      riftDecalMat.opacity = op;
      const sc = 0.86 + crimsonAmt * 0.24;
      riftDecal.scale.set(sc, 1, sc);
    }
    const wooferPulse = reducedMotion ? 0 : (Math.max(crimsonAmt * 0.65, turnEnergy) * (0.5 + 0.5 * Math.sin(time * 11.0)) * 0.032) * (1 - focus);
    for (let i = 0; i < wooferDrivers.length; i++) {
      const wd = wooferDrivers[i];
      wd.cone.position.z = wd.coneZ + wooferPulse;
      wd.cap.position.z = wd.capZ + wooferPulse;
    }

    const liftAmt = reducedMotion ? 0 : smoothstep(0.05, 1.0, awakeAmt);
    for (let i = 0; i < loosePapers.length; i++) {
      const p = loosePapers[i];
      const flutter = reducedMotion ? 0 : Math.sin(time * 5.2 + p.phase) * 0.025 * Math.sin(liftAmt * Math.PI);
      p.mesh.position.set(p.basePos[0] + p.push[0] * liftAmt, p.basePos[1] + p.push[1] * liftAmt + Math.max(0, flutter), p.basePos[2] + p.push[2] * liftAmt);
      p.mesh.rotation.set(p.tilt[0] * liftAmt + flutter * 0.8, p.baseRotY + (p.push[0] * 0.35) * liftAmt, p.tilt[1] * liftAmt);
    }
    for (const b of beams) {
      if (!b.mesh.visible) continue;
      if (!reducedMotion) {
        b.mesh.rotation.z = b.rot[2] + Math.sin(time * b.swaySpeed + b.swayPhase) * b.swayAmp;
        b.mesh.rotation.x = b.rot[0] + Math.cos(time * (b.swaySpeed * 0.75) + b.swayPhase) * (b.swayAmp * 0.5);
      }
      b.mat.opacity = Math.min(0.085, b.baseOpacity + (reducedMotion ? 0 : ctaAmount * 0.03 + turnEnergy * 0.04)) * (1 - focus * 0.8);
    }
    if (sparks) sparks.material.opacity = 0.45 * (1 - focus * 0.9);
    if (sparks && sparks.visible && !reducedMotion) {
      const posArr = sparks.geometry.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        const i3 = i * 3;
        posArr[i3] += sparkVelocities[i3] * dt;
        posArr[i3 + 1] += sparkVelocities[i3 + 1] * dt;
        posArr[i3 + 2] += sparkVelocities[i3 + 2] * dt;
        if (posArr[i3] > 9) posArr[i3] = -9; else if (posArr[i3] < -9) posArr[i3] = 9;
        if (posArr[i3 + 1] > 8) posArr[i3 + 1] = 0;
        if (posArr[i3 + 2] > 6) posArr[i3 + 2] = -6; else if (posArr[i3 + 2] < -6) posArr[i3 + 2] = 6;
      }
      sparks.geometry.attributes.position.needsUpdate = true;
    }
  }

  function resize() {}

  function dispose() {
    if (_disposed) return;
    _disposed = true;
    if (dome) scene.remove(dome);
    if (desk) scene.remove(desk);
    if (riftDecal) scene.remove(riftDecal);
    if (deskRubber) scene.remove(deskRubber);
    if (matShadowDecal) scene.remove(matShadowDecal);
    if (roomGroup) scene.remove(roomGroup);
    if (rightCornerFill) scene.remove(rightCornerFill);
    if (windowFillLight) scene.remove(windowFillLight);
    if (lampLight) scene.remove(lampLight);
    for (const b of beams) scene.remove(b.mesh);
    if (sparks) scene.remove(sparks);
    for (const d of disposables) { if (d && typeof d.dispose === 'function') d.dispose(); }
    disposables.length = 0;
    outlineMeshes.length = 0;
    staticMeshes.length = 0;
  }

  return { update, resize, dispose, setQualityTier, setHover, activate, hits: Object.values(hotspots).flatMap((spot) => spot.hits) };
}
