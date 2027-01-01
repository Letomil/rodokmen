/* Rodokmeňovec – tlačidlo Späť v telefóne: zavrie to, čo je navrchu (okno, menu, profil, záložka), až na samotnom strome opustí aplikáciu.
   Každá otvorená vrstva má v histórii prehliadača jeden záznam {depth}. Zosúlaďuje ich len sync(): keď sa jedna vrstva zavrie a iná
   hneď otvorí, história sa nezmení, a po zavretí krížikom či tlačidlom sa nadbytočný záznam odstráni. */
(function () {
  'use strict';
  const RK = (globalThis.RK = globalThis.RK || {});

  const stack = [];
  let leaving = false; // beží vlastný krok späť
  let planned = false;
  const depth = () => (history.state && history.state.depth) || 0;

  function sync() {
    planned = false;
    if (leaving) return; // dorovná sa, keď vlastný krok späť dobehne
    syncDropdowns();
    if (depth() > stack.length) {
      leaving = true;
      history.go(stack.length - depth());
    } else while (depth() < stack.length) history.pushState({ depth: depth() + 1 }, '');
  }

  function plan() {
    if (planned) return;
    planned = true;
    queueMicrotask(sync);
  }

  /** Vrstva rozhrania. hide(): zavrie ju. canClose(): smie ju Späť zavrieť? level: nižšia vrstva sa zaradí pod vyššie. */
  function createLayer(o) {
    const level = o.level == null ? 2 : o.level;
    const layer = {
      level,
      dirty: o.dirty || (() => false),
      open() {
        if (stack.includes(layer)) return;
        const i = stack.findIndex((l) => l.level > level);
        stack.splice(i < 0 ? stack.length : i, 0, layer);
        plan();
      },
      /** Vrstva sa zavrela inak než tlačidlom Späť. */
      drop() {
        const i = stack.indexOf(layer);
        if (i < 0) return;
        stack.splice(i, 1);
        plan();
      },
      back() {
        if (o.canClose && !o.canClose()) return false;
        layer.drop();
        o.hide();
        return true;
      },
    };
    return layer;
  }

  // ---------- Menu a rozbaľovacie zoznamy ----------
  // Otvárajú sa a zatvárajú na mnohých miestach (aj prekreslením), preto sa sledujú priamo v stránke.
  const dropdowns = new Map();
  function syncDropdowns() {
    const open = new Set(document.querySelectorAll('.dropdown:not(.hidden)'));
    for (const [el, layer] of dropdowns) {
      if (open.has(el)) continue;
      dropdowns.delete(el);
      layer.drop();
    }
    for (const el of open) {
      if (dropdowns.has(el)) continue;
      const layer = createLayer({ hide: () => el.classList.add('hidden') });
      dropdowns.set(el, layer);
      layer.open();
    }
  }
  new MutationObserver(syncDropdowns).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });

  window.addEventListener('popstate', () => {
    if (leaving) leaving = false;
    else {
      syncDropdowns();
      while (stack.length > depth() && stack[stack.length - 1].back());
    }
    plan(); // vrstva, ktorá ostala otvorená, dostane záznam naspäť
  });

  history.scrollRestoration = 'manual'; // kroky v histórii nesmú hýbať stránkou
  plan(); // po obnovení stránky vrstvy nie sú, záznamy po nich áno

  RK.Back = { createLayer, unsaved: () => stack.some((l) => l.dirty()) };
})();
