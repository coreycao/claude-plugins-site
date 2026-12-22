/* Claude Plugins field guide — rendering, filtering, and interactions. */
(() => {
  'use strict';

  const DATA = window.MARKETPLACE;
  if (!DATA) return;

  const CAT_ORDER = DATA.categories.map((c) => c.id);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LANG_KEY = 'cc-plugins-lang';

  /* ——— i18n strings ——— */

  const STRINGS = {
    en: {
      title: 'Claude Plugins — the official marketplace, indexed',
      headline: 'A field guide to the official<br><span class="headline-market">Claude Code plugin marketplace.</span>',
      lede: 'Search the whole collection, inspect each entry, and copy the exact command to install it. No account, no tracking — just the index.',
      searchLong: 'Search the collection — try “lsp”, “security”, “git”…',
      searchShort: () => `Search ${DATA.total} plugins…`,
      searchAria: 'Search plugins',
      filtersAria: 'Filters',
      allEntries: 'all entries',
      anthToggle: 'Anthropic’s own',
      sortLabel: 'Sort',
      sortTaxonomy: 'Taxonomy',
      sortAz: 'A – Z',
      sortMarket: 'Marketplace order',
      countEntries: (n) => `${n} entries`,
      countOf: (n, total) => `${n} of ${total}`,
      by: (a) => `by ${a}`,
      anthOwn: 'Anthropic’s own',
      installLabel: 'Run inside Claude Code:',
      copy: 'copy',
      copied: 'copied',
      pressCmdC: 'press ⌘C',
      sourceLink: 'source&#8202;↗',
      homepageLink: 'homepage&#8202;↗',
      emptyTitle: 'No plugins match.',
      emptyBody: (ctx) => `Nothing in the index fits “${ctx}” — try a broader word, or reset the filters.`,
      reset: 'Reset filters',
      footMain: (date) => `Snapshot of <a href="https://github.com/anthropics/claude-plugins-official" rel="noopener">anthropics/claude-plugins-official</a>, refreshed ${date}. Install with <code class="mono">/plugin install &lt;name&gt;@claude-plugins-official</code> inside Claude Code.`,
      footNote: 'Third-party plugins are not reviewed by Anthropic — read the source before installing anything you don’t trust.',
      cats: {},
    },
    zh: {
      title: 'Claude 插件图鉴 — 官方插件市场检索',
      headline: 'Claude Code 官方插件市场<br><span class="headline-market">分类检索图鉴。</span>',
      lede: '检索全部插件，查看条目详情，复制准确的安装命令。无需账号，没有追踪——只有索引本身。',
      searchLong: '搜索全部插件——试试 “lsp”、“security”、“git”…',
      searchShort: () => `搜索 ${DATA.total} 个插件…`,
      searchAria: '搜索插件',
      filtersAria: '筛选',
      allEntries: '全部',
      anthToggle: '仅 Anthropic 官方',
      sortLabel: '排序',
      sortTaxonomy: '按分类',
      sortAz: 'A – Z',
      sortMarket: '原始顺序',
      countEntries: (n) => `共 ${n} 个`,
      countOf: (n, total) => `${n} / ${total}`,
      by: (a) => `来自 ${a}`,
      anthOwn: 'Anthropic 官方',
      installLabel: '在 Claude Code 中执行：',
      copy: '复制',
      copied: '已复制',
      pressCmdC: '按 ⌘C 复制',
      sourceLink: '源码 ↗',
      homepageLink: '主页 ↗',
      emptyTitle: '没有匹配的插件。',
      emptyBody: (ctx) => `索引中没有符合「${ctx}」的条目——试试更宽泛的词，或重置筛选。`,
      reset: '重置筛选',
      footMain: (date) => `数据快照来自 <a href="https://github.com/anthropics/claude-plugins-official" rel="noopener">anthropics/claude-plugins-official</a>，更新于 ${date}。在 Claude Code 中执行 <code class="mono">/plugin install &lt;name&gt;@claude-plugins-official</code> 安装。`,
      footNote: '第三方插件未经 Anthropic 审核——安装前请先阅读源码，确认可信。',
      cats: {
        development: '开发工具',
        productivity: '生产力',
        database: '数据库',
        monitoring: '监控',
        security: '安全',
        other: '其他',
        deployment: '部署',
        design: '设计',
        automation: '自动化',
        learning: '学习',
        location: '位置',
        math: '数学',
        testing: '测试',
        migration: '迁移',
      },
    },
  };

  let STR = STRINGS.en;

  const t = (key, ...args) => {
    const v = STR[key];
    return typeof v === 'function' ? v(...args) : v;
  };
  const catLabel = (id) =>
    id === 'all' ? t('allEntries') : (STR.cats[id] || id);

  const state = {
    q: '',
    cat: 'all',
    anth: false,
    sort: 'taxonomy',
    lang: 'en',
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
    controls: document.querySelector('.controls'),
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
      [p.name, p.display, p.description, p.author, p.category, catLabel(p.category)].join(' '));
    return toks.every((t) => hay.includes(t));
  }

  /* Highlight every token of the query inside a raw (unescaped) string.
     Works only for ASCII tokens — slugs are ASCII, so that's the field we mark. */
  function markText(raw, toks) {
    if (!toks.length) return esc(raw);
    const tok = toks[0];
    if (!/^[\x20-\x7e]+$/.test(tok)) return esc(raw);
    const re = new RegExp(`(${escRe(tok)})`, 'ig');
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
      chipHtml('all', t('allEntries'), avail.length, state.cat === 'all') +
      CAT_ORDER.map((id) =>
        chipHtml(id, catLabel(id), counts[id] || 0, state.cat === id)
      ).join('');
  }

  function detailLinks(p) {
    const links = [];
    if (p.repo) links.push(`<a href="${esc(p.repo)}" rel="noopener" target="_blank">${t('sourceLink')}</a>`);
    if (p.homepage && p.homepage !== p.repo)
      links.push(`<a href="${esc(p.homepage)}" rel="noopener" target="_blank">${t('homepageLink')}</a>`);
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
      <span class="entry-author">${t('by', esc(p.author))}${p.anthropic ? ` · ${t('anthOwn')}` : ''}</span>
    </span>
    <span class="entry-side">
      <span class="entry-cat">${esc(catLabel(p.category))}</span>
      <span class="entry-open-ind" aria-hidden="true">+</span>
    </span>
  </div>
  <div class="entry-detail">
    <p class="install-label">${t('installLabel')}</p>
    <div class="install-row">
      <code class="install-cmd"><span class="p">❯</span>${esc(p.install)}</code>
      <button class="copy-btn mono" data-cmd="${esc(p.install)}">${t('copy')}</button>
    </div>
    ${detailLinks(p)}
  </div>
</article>`;
  }

  function groupHeadHtml(cat, n) {
    return `<div class="group-head" style="--gcolor: var(--cat-${esc(cat)})">
  <span class="gname">${esc(catLabel(cat))}</span><span class="gcount mono">${n}</span>
</div>`;
  }

  function emptyHtml() {
    const ctx = [
      esc(state.q),
      state.cat !== 'all' ? esc(catLabel(state.cat)) : '',
      state.anth ? t('anthOwn') : '',
    ].filter(Boolean).join(' · ');
    return `<div class="empty">
  <h2>${t('emptyTitle')}</h2>
  <p>${t('emptyBody', ctx)}</p>
  <button type="button" id="clear-filters">${t('reset')}</button>
</div>`;
  }

  function renderList() {
    const arr = visiblePlugins();
    const filtering = state.q || state.cat !== 'all' || state.anth;
    els.count.textContent = filtering
      ? t('countOf', arr.length, DATA.total)
      : t('countEntries', DATA.total);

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

  /* ——— language ——— */

  const SORT_LABEL_KEYS = {
    taxonomy: 'sortTaxonomy',
    az: 'sortAz',
    marketplace: 'sortMarket',
  };

  const placeholderMq = window.matchMedia('(max-width: 640px)');

  function applyPlaceholder() {
    els.search.placeholder =
      placeholderMq.matches ? t('searchShort') : t('searchLong');
  }

  function applyLang() {
    STR = STRINGS[state.lang] || STRINGS.en;
    document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.innerHTML = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-fn]').forEach((el) => {
      el.innerHTML = t(el.dataset.i18nFn, DATA.generated);
    });
    Array.from(els.sort.options).forEach((o) => {
      if (SORT_LABEL_KEYS[o.value]) o.textContent = t(SORT_LABEL_KEYS[o.value]);
    });
    els.search.setAttribute('aria-label', t('searchAria'));
    if (els.controls) els.controls.setAttribute('aria-label', t('filtersAria'));
    applyPlaceholder();
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const on = btn.dataset.lang === state.lang;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function setLang(lang) {
    if (!STRINGS[lang] || lang === state.lang) return;
    state.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* private mode */ }
    applyLang();
    render();
  }

  /* ——— URL hash ——— */

  function syncHash() {
    const parts = [];
    if (state.q) parts.push(`q=${encodeURIComponent(state.q)}`);
    if (state.cat !== 'all') parts.push(`cat=${encodeURIComponent(state.cat)}`);
    if (state.anth) parts.push('anth=1');
    if (state.sort !== 'taxonomy') parts.push(`sort=${state.sort}`);
    if (state.lang !== 'en') parts.push(`lang=${state.lang}`);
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

    const langParam = h.get('lang');
    if (langParam === 'zh' || langParam === 'en') {
      state.lang = langParam;
      try { localStorage.setItem(LANG_KEY, langParam); } catch (e) { /* ignore */ }
    } else {
      let saved = null;
      try { saved = localStorage.getItem(LANG_KEY); } catch (e) { /* ignore */ }
      if (saved === 'zh' || saved === 'en') state.lang = saved;
      else state.lang =
        (navigator.language || '').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }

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

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => setLang(btn.dataset.lang));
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
        btn.textContent = t('copied');
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.textContent = t('copy');
        }, 1400);
      })
      .catch(() => {
        btn.textContent = t('pressCmdC');
        setTimeout(() => { btn.textContent = t('copy'); }, 1400);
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

  placeholderMq.addEventListener('change', applyPlaceholder);

  window.addEventListener('hashchange', () => {
    readHash();
    applyLang();
    render();
  });

  readHash();
  applyLang();
  render();
  typewrite();
})();
