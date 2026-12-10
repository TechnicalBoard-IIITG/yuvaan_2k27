import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function mount({ enabled = true, mobile = false } = {}) {
  const frames = new Map(), listeners = new Map(), values = new Map();
  let effect, cleanup, next = 0, time = 100;
  const window = { scrollY: 0, addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: key => listeners.delete(key) };
  const hero = { offsetHeight: 800, dataset: {}, style: { setProperty: (k, v) => values.set(k, v), removeProperty: k => values.delete(k) }, getBoundingClientRect: () => ({ top: 96 - window.scrollY }) };
  const document = { hidden: false, querySelector: () => ({ offsetHeight: 96 }), addEventListener: window.addEventListener, removeEventListener: window.removeEventListener };
  const exports = {};
  const source = readFileSync(new URL('../components/home/HeroSection.tsx', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, window, document, matchMedia: () => ({ matches: mobile }),
    requestAnimationFrame(fn) { frames.set(++next, fn); return next; }, cancelAnimationFrame(id) { frames.delete(id); },
    IntersectionObserver: class { constructor(fn) { this.fn = fn; } observe(target) { this.fn([{ target, isIntersecting: true }]); } disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    require(name) {
      if (name === 'react') return { useRef: () => ({ current: hero }), useEffect: fn => { effect = fn; } };
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.includes('useMotion')) return { useMotion: () => ({ enabled }) };
      if (name.endsWith('.css')) return { default: {} };
      if (name.startsWith('next/')) return { default: () => null };
      throw Error(name);
    },
  });
  const tree = exports.HeroSection(); cleanup = effect();
  return {
    values, listeners, frames, document, hero, tree,
    settle() { for (let i = 0; i < 70 && frames.size; i++) { time += 16; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(time)); } },
    scroll(y) { window.scrollY = y; listeners.get('scroll')?.(); this.settle(); },
    dispose() { cleanup?.(); },
  };
}

test('scroll reveals the outer rails and reversing restores the initial layout', () => {
  const app = mount();
  function assertReveal(expected) {
    assert.equal(app.values.get('--side-rail-fr'), expected + 'fr');
    assert.equal(Number(app.values.get('--side-rail-opacity')), expected);
  }
  app.settle();
  assertReveal(0);
  app.scroll(200);
  assertReveal(0.15625);
  app.scroll(800);
  assertReveal(1);
  app.scroll(0);
  assertReveal(0);
  assert.equal(app.hero.dataset.running, 'true');
  app.dispose();
  assert.equal(app.values.size, 0);
  assert.equal(app.frames.size, 0);
  assert.equal(app.listeners.size, 0);
});

test('mobile rail reveal clamps at both ends and the hero has no pause button', () => {
  const app = mount({ mobile: true });
  app.scroll(1200);
  assert.equal(app.values.get('--side-rail-fr'), '1fr');
  app.scroll(-100);
  assert.equal(app.values.get('--side-rail-fr'), '0fr');
  const nodes = [];
  const visit = node => { if (!node || typeof node !== 'object') return; nodes.push(node.type); const children = node.props?.children; (Array.isArray(children) ? children : [children]).forEach(visit); };
  visit(app.tree); assert.equal(nodes.includes('button'), false);
  app.dispose();
});

test('reduced motion installs no scroll animation work', () => {
  const app = mount({ enabled: false });
  assert.equal(app.listeners.size, 0); assert.equal(app.frames.size, 0);
});
