// The browser host runtime for the DSH board-games GitHub Pages site.
//
// Recreates the slice of the DeepSeek Harness Web Panel host that the plugin
// bundles touch, on top of the real Cordis framework (vendored ESM build):
//
//   - window.__ModuleLoader__  (app/loader.js, classic script, loaded first)
//   - Cordis root Context with two host services: `slots` and `locale`
//   - a require() shim for the bundles (chess-lite requires 'react')
//
// Everything is static: no backend, no external services. Static assets the
// node host halves would normally serve (chess-lite's Stockfish public/) are
// served directly by GitHub Pages because sync.mjs mirrors them to the exact
// document-relative path the client resolves against (document.baseURI).
import { Context } from '../vendor/cordis.js';
import { applyDefaultMode } from './defaults.js';

const React = window.React;
const ReactDOM = window.ReactDOM;

// ---------------------------------------------------------------------------
// locale service — mirrors the harness dictionary contract:
//   ctx.locale.register(ns, { en: {...}, zh: {...} }) → disposer
//   ctx.locale.bind(ns) → t(key) with en fallback, key fallback
// ---------------------------------------------------------------------------
function createLocaleService() {
  const dicts = new Map();
  const browserLang = (navigator.language || 'en').toLowerCase();
  const lang = browserLang.startsWith('zh') ? 'zh' : 'en';

  return {
    register(ns, table) {
      dicts.set(ns, table || {});
      return () => dicts.delete(ns);
    },
    bind(ns) {
      return (key) => {
        const table = dicts.get(ns) || {};
        const dict = table[lang] || table.en;
        if (dict && dict[key] != null) return dict[key];
        return key;
      };
    },
  };
}

// ---------------------------------------------------------------------------
// slots service — renders `sidebar.panellist` entries into the shell nav and
// `main` panel components into the content area with react-dom.
// ---------------------------------------------------------------------------
function createSlotsService() {
  const nav = document.getElementById('nav');
  const main = document.getElementById('main');
  const entries = []; // { spec, Component, el, root }
  let activeId = null;
  let mainRoot = null; // the single live react-dom root for #main

  function entryId(spec) {
    return spec.id || spec.key || spec.name;
  }

  function renderSidebar() {
    nav.textContent = '';
    const sorted = entries
      .filter((e) => e.spec.name === 'sidebar.panellist')
      .sort((a, b) => (a.spec.order || 0) - (b.spec.order || 0));
    for (const e of sorted) {
      const btn = document.createElement('button');
      btn.className = 'nav-btn' + (e.spec.id === activeId ? ' active' : '');
      btn.type = 'button';
      btn.title = e.spec.label ? e.spec.label() : entryId(e.spec);
      const label = e.spec.label ? e.spec.label() : entryId(e.spec);
      btn.setAttribute('aria-label', label);
      if (typeof e.Component === 'function') {
        const iconRoot = ReactDOM.createRoot(btn);
        iconRoot.render(React.createElement(e.Component, { size: 28 }));
        e.iconRoot = iconRoot;
      } else {
        btn.textContent = label.slice(0, 2);
      }
      btn.addEventListener('click', () => activate(e.spec.id || e.spec.key));
      e.navEl = btn;
      nav.appendChild(btn);
    }
  }

  function renderMain() {
    // Tear down the previous panel's root before touching the DOM: a stale
    // root left mounted would re-render its component into #main later.
    if (mainRoot) {
      mainRoot.unmount();
      mainRoot = null;
    }
    main.textContent = '';
    const e = entries.find(
      (x) => x.spec.name === 'main' && entryId(x.spec) === activeId,
    );
    if (!e) {
      const placeholder = document.createElement('p');
      placeholder.className = 'placeholder';
      placeholder.textContent = 'Select a game from the sidebar.';
      main.appendChild(placeholder);
      return;
    }
    mainRoot = ReactDOM.createRoot(main);
    const props = typeof e.spec.inject === 'function' ? e.spec.inject() : {};
    mainRoot.render(React.createElement(e.Component, props));
    applyDefaultMode(entryId(e.spec), main);
  }

  function activate(id) {
    if (activeId === id) return;
    activeId = id;
    for (const e of entries) {
      if (e.navEl) e.navEl.classList.toggle('active', entryId(e.spec) === id);
    }
    renderMain();
  }

  return {
    /**
     * Register a panel/provider. Returns a disposer, per the Cordis effect
     * contract the bundles rely on.
     */
    register(spec, Component) {
      const e = { spec, Component, root: null, iconRoot: null };
      entries.push(e);
      if (spec.name === 'main' && activeId == null) {
        activeId = entryId(spec);
        renderSidebar(); // refresh the active highlight now that one exists
      }
      renderSidebar();
      renderMain();
      return () => {
        const i = entries.indexOf(e);
        if (i >= 0) entries.splice(i, 1);
        if (e.root) setTimeout(() => e.root.unmount(), 0);
        if (e.iconRoot) setTimeout(() => e.iconRoot.unmount(), 0);
        if (entryId(spec) === activeId) {
          activeId = entries.length
            ? entryId(entries[0].spec)
            : null;
        }
        renderSidebar();
        renderMain();
      };
    },
    /**
     * Harness-style slot injection: invoke the guard immediately (the bundles
     * pass `() => ctx.slots.register(...)` which already returns a disposer).
     */
    inject(name, guard) {
      return guard();
    },
  };
}

// ---------------------------------------------------------------------------
// require() shim for the bundles.
// ---------------------------------------------------------------------------
function makeRequire() {
  const mods = {
    react: React,
    'react-dom': ReactDOM,
  };
  return function require(id) {
    const mod = mods[id];
    if (mod === undefined) throw new Error(`[host] unknown module "${id}"`);
    // CJS interop: some bundles reach for `.default`.
    return new Proxy(mod, {
      get(target, prop, receiver) {
        if (prop === 'default' && !(('default' in target) && target.default)) {
          return target;
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  };
}

// ---------------------------------------------------------------------------
// Boot: drain modules, run each factory, load the surface onto Cordis.
// ---------------------------------------------------------------------------
async function boot() {
  const root = new Context();
  root.provide('locale', createLocaleService());
  root.provide('slots', createSlotsService());

  const modules = window.__ModuleLoader__.drain();
  for (const { id, factory } of modules) {
    try {
      const surface = factory(makeRequire());
      if (!surface || typeof surface.apply !== 'function') {
        throw new Error('factory did not return a Cordis plugin surface');
      }
      const fiber = root.plugin(surface);
      await fiber.settle();
      if (fiber.state === 'FAILED') {
        throw fiber._getFailure ? fiber._getFailure() : new Error('load failed');
      }
      console.log(`[host] loaded ${id}`);
    } catch (err) {
      console.error(`[host] failed to load ${id}`, err);
    }
  }

  document.getElementById('status').hidden = true;
}

// The bootstrap (index.html) injects the plugin bundles listed in
// plugins/list.json and then calls __ModuleLoader__.finish(); boot once they
// have all registered.
window.__ModuleLoader__.whenReady().then(() => {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
});