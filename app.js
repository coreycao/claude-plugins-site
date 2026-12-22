/* Claude Plugins field guide — rendering, filtering, and interactions. */
(() => {
  'use strict';

  const DATA = window.MARKETPLACE;
  if (!DATA) return;

  const CAT_ORDER = DATA.categories.map((c) => c.id);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    q: '',
    cat: 'all',
    anth: false,
    sort: 'taxonomy',
    open: new Set(),
  };

  const els = {
    search: document.getElementById('search'),
    chips: document.getElementById('chips'),
    list: document.getElementById('list'),
    count: document.getElementById('result-count'),
    sort: document.getElementById('sort'),
    anth: document.getElementById('anthropic-only'),
    wordmark: document.getElementById('wordmark'),
    generated: document.getElementById('generated'),
  };

  /* ——— utils ——— */

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const normalize = (s) =>
    s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

  const tokens = (q) => normalize(q).trim().split(/\s+/).filter(Boolean);

  function matches(p, toks) {
    if (!toks.length) return true;
    const hay = normalize(
      [p.name, p.display, p.description, p.author, p.category].join(' '));
    return toks.every((t) => hay.includes(t));
  }

  /* Highlight every token of the query inside a raw (unescaped) string.
     Works only for ASCII tokens — slugs are ASCII, so that's the field we mark. */
  function markText(raw, toks) {
    if (!toks.length) return esc(raw);
    const t = toks[0];
    if (!/^[\x20-\x7e]+$/.test(t)) return esc(raw);
    const re = new RegExp(`(${escRe(t)})`, 'ig');
    const segs = raw.split(re);
    const rest = toks.slice(1);
    return segs
      .map((seg, i) =>
        i % 2 === 1
          ? `<mark class="entry-mark">${esc(seg)}</mark>`
          : markText(seg, rest))
      .join('');
  }

  /* ——— filtering and sorting ——— */

  function visiblePlugins() {
    const toks = tokens(state.q);
    let arr = DATA.plugins.filter(
      (p) =>
        (state.cat === 'all' || p.category === state.cat) &&
        (!state.anth || p.anthropic) &&
        matches(p, toks)
    );
    if (state.sort === 'az') {
      arr = arr.slice().sort(
        (a, b) =>
          a.display.localeCompare(b.display) || a.name.localeCompare(b.name)
      );
    } else if (state.sort === 'taxonomy') {
      const idx = Object.fromEntries(CAT_ORDER.map((c, i) => [c, i]));
      arr = arr.slice().sort((a, b) => idx[a.category] - idx[b.category]);
    }
    return arr;
  }

  /* ——— rendering ——— */

  function chipHtml(id, label, n, active) {
    const dot =
      id === 'all' ? '' : `<span class="dot" aria-hidden="true"></span>`;
    return `<button class="chip ${active ? 'active' : ''}" data-cat="${esc(id)}"
      style="--chip-color: var(--cat-${esc(id)}, var(--ink-3))"
      aria-pressed="${active}">${dot}${esc(label)}<span class="n">${n}</span></button>`;
  }

  function renderChips() {
    const toks = tokens(state.q);
    const avail = DATA.plugins.filter(
      (p) => matches(p, toks) && (!state.anth || p.anthropic)
    );
    const counts = {};
    avail.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });

    els.chips.innerHTML =
      chipHtml('all', 'all entries', avail.length, state.cat === 'all') +
      CAT_ORDER.map((id) =>
        chipHtml(id, id, counts[id] || 0, state.cat === id)
      ).join('');
  }

  function detailLinks(p) {
    const links = [];
    if (p.repo) links.push(`<a href="${esc(p.repo)}" rel="noopener" target="_blank">source&#8202;↗</a>`);
    if (p.homepage && p.homepage !== p.repo)
      links.push(`<a href="${esc(p.homepage)}" rel="noopener" target="_blank">homepage&#8202;↗</a>`);
    return links.length ? `<p class="entry-links">${links.join('')}</p>` : '';
  }

  function entryHtml(p) {
    const toks = tokens(state.q);
    const open = state.open.has(p.name);
    const version = p.version
      ? `<span class="entry-version">v${esc(p.version)}</span>`
      : '';
    return `<article class="entry ${open ? 'open' : ''}" data-name="${esc(p.name)}" style="--ecolor: var(--cat-${esc(p.category)})">
  <div class="entry-head" role="button" tabindex="0" aria-expanded="${open}">
    <span class="tick" aria-hidden="true"></span>
    <span class="entry-main">
      <span class="entry-top"><span class="entry-name">${markText(p.name, toks)}</span>${version}</span>
      <span class="entry-desc">${esc(p.description)}</span>
      <span class="entry-author">by <b>${esc(p.author)}</b>${p.anthropic ? ' · Anthropic’s own' : ''}</span>
    </span>
    <span class="entry-side">
      <span class="entry-cat">${esc(p.category)}</span>
      <span class="entry-open-ind" aria-hidden="true">+</span>
    </span>
  </div>
  <div class="entry-detail">
    <p class="install-label">Run inside Claude Code:</p>
    <div class="install-row">
      <code class="install-cmd"><span class="p">❯</span>${esc(p.install)}</code>
      <button class="copy-btn mono" data-cmd="${esc(p.install)}">copy</button>
    </div>
    ${detailLinks(p)}
  </div>
</article>`;
  }

  function groupHeadHtml(cat, n) {
    return `<div class="group-head" style="--gcolor: var(--cat-${esc(cat)})">
  <span class="gname">${esc(cat)}</span><span class="gcount mono">${n}</span>
</div>`;
  }

  function emptyHtml() {
    return `<div class="empty">
  <h2>No plugins match.</h2>
  <p>Nothing in the index fits “${esc(state.q)}${state.cat !== 'all' ? ' · ' + esc(state.cat) : ''}${state.anth ? ' · Anthropic’s own' : ''}” — try a broader word, or reset the filters.</p>
  <button type="button" id="clear-filters">Reset filters</button>
</div>`;
  }

  function renderList() {
    const arr = visiblePlugins();
    const filtering = state.q || state.cat !== 'all' || state.anth;
    els.count.textContent = filtering
      ? `${arr.length} of ${DATA.total}`
      : `${DATA.total} entries`;

    if (!arr.length) {
      els.list.innerHTML = emptyHtml();
      els.list.classList.remove('tax');
      return;
    }

    els.list.classList.toggle('tax', state.sort === 'taxonomy');
    const parts = [];
    if (state.sort === 'taxonomy') {
      for (const cat of CAT_ORDER) {
        const group = arr.filter((p) => p.category === cat);
        if (!group.length) continue;
        parts.push(groupHeadHtml(cat, group.length));
        for (const p of group) parts.push(entryHtml(p));
      }
    } else {
      for (const p of arr) parts.push(entryHtml(p));
    }
    els.list.innerHTML = parts.join('');
  }

  function render() {
    renderChips();
    renderList();
    syncHash();
  }

  /* ——— URL hash ——— */

  function syncHash() {
    const parts = [];
    if (state.q) parts.push(`q=${encodeURIComponent(state.q)}`);
    if (state.cat !== 'all') parts.push(`cat=${encodeURIComponent(state.cat)}`);
    if (state.anth) parts.push('anth=1');
    if (state.sort !== 'taxonomy') parts.push(`sort=${state.sort}`);
    const hash = parts.length ? '#' + parts.join('&') : '';
    history.replaceState(null, '', window.location.pathname + hash);
  }

  function readHash() {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const q = h.get('q') || '';
    const cat = h.get('cat') || 'all';
    const sort = h.get('sort') || 'taxonomy';
    state.q = q;
    state.cat = CAT_ORDER.includes(cat) ? cat : 'all';
    state.anth = h.get('anth') === '1';
    state.sort = ['taxonomy', 'az', 'marketplace'].includes(sort) ? sort : 'taxonomy';
    els.search.value = state.q;
    els.sort.value = state.sort;
    els.anth.checked = state.anth;
  }

  /* ——— events ——— */

  let debounceId;
  els.search.addEventListener('input', () => {
    clearTimeout(debounceId);
    debounceId = setTimeout(() => {
      state.q = els.search.value;
      render();
    }, 90);
  });

  els.chips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.cat = chip.dataset.cat;
    render();
  });

  els.anth.addEventListener('change', () => {
    state.anth = els.anth.checked;
    render();
  });

  els.sort.addEventListener('change', () => {
    state.sort = els.sort.value;
    render();
  });

  els.list.addEventListener('click', (e) => {
    if (e.target.closest('.copy-btn')) return; // handled separately
    const clear = e.target.closest('#clear-filters');
    if (clear) {
      state.q = '';
      state.cat = 'all';
      state.anth = false;
      els.search.value = '';
      els.anth.checked = false;
      render();
      els.search.focus();
      return;
    }
    const head = e.target.closest('.entry-head');
    if (head) {
      const entry = head.closest('.entry');
      const name = entry.dataset.name;
      const nowOpen = !entry.classList.contains('open');
      entry.classList.toggle('open', nowOpen);
      head.setAttribute('aria-expanded', String(nowOpen));
      if (nowOpen) state.open.add(name);
      else state.open.delete(name);
    }
  });

  els.list.addEventListener('click', (e) => {
    const btn = e.target.closest('.copy-btn');
    if (!btn) return;
    const cmd = btn.dataset.cmd;
    navigator.clipboard
      .writeText(cmd)
      .then(() => {
        btn.classList.add('copied');
        btn.textContent = 'copied';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.textContent = 'copy';
        }, 1400);
      })
      .catch(() => {
        btn.textContent = 'press ⌘C';
        setTimeout(() => { btn.textContent = 'copy'; }, 1400);
      });
  });

  els.list.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const head = e.target.closest('.entry-head');
    if (!head) return;
    e.preventDefault();
    head.click();
  });

  document.addEventListener('keydown', (e) => {
    const inField = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (e.key === '/' && !inField) {
      e.preventDefault();
      els.search.focus();
      els.search.select();
    } else if (e.key === 'Escape') {
      if (els.search.value) {
        els.search.value = '';
        state.q = '';
        render();
        els.search.focus();
      } else {
        els.search.blur();
      }
    }
  });

  /* ——— masthead typewriter ——— */

  function typewrite() {
    const text = '❯ claude-plugins-official';
    const span = document.createElement('span');
    els.wordmark.appendChild(span);
    const caret = document.createElement('span');
    caret.className = 'caret';
    els.wordmark.appendChild(caret);
    if (reducedMotion) {
      span.textContent = text;
      els.wordmark.classList.add('done');
      return;
    }
    let i = 0;
    const tick = () => {
      span.textContent = text.slice(0, ++i);
      if (i < text.length) {
        setTimeout(tick, 26);
      } else {
        els.wordmark.classList.add('done');
      }
    };
    setTimeout(tick, 250);
  }

  /* ——— boot ——— */

  // Shorter placeholder on narrow screens so it never clips mid-string.
  const placeholderMq = window.matchMedia('(max-width: 640px)');
  const longPlaceholder = els.search.placeholder;
  const shortPlaceholder = `Search ${DATA.total} plugins…`;
  const applyPlaceholder = () => {
    els.search.placeholder = placeholderMq.matches ? shortPlaceholder : longPlaceholder;
  };
  applyPlaceholder();
  placeholderMq.addEventListener('change', applyPlaceholder);

  window.addEventListener('hashchange', () => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const q = h.get('q') || '';
    const cat = h.get('cat') || 'all';
    const sort = h.get('sort') || 'taxonomy';
    const anth = h.get('anth') === '1';
    if (q === state.q && cat === state.cat && sort === state.sort && anth === state.anth) return;
    readHash();
    render();
  });

  els.generated.textContent = `refreshed ${DATA.generated}`;
  readHash();
  render();
  typewrite();
})();
