/* JeonseGuard - UI glue.  Vanilla JS, no framework, no network. */
(function () {
  'use strict';

  const JG = window.JG;
  const D = window.JG_DATA;
  const $ = (id) => document.getElementById(id);
  const t = (key, vars) => window.JG_T(state.lang, key, vars);

  const state = {
    lang: 'ko',
    activeSample: null,
    registry: { raw: '', parsed: null },
    deal: { market: 0, deposit: 0, priorDeposits: 0, region: 'other', housingType: 'dasedae', age: 0, tax: 'unknown', violation: 'unknown', stage: 'before', termYears: 2 },
    clauses: { raw: '', results: [], summary: { high: 0, caution: 0, safe: 0, total: 0 } },
    report: null,
  };

  // ------------------------------------------------------------------ utils
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function money(n) {
    if (state.lang === 'en') return '₩' + Math.round(n || 0).toLocaleString('en-US');
    return JG.formatWon(n || 0);
  }
  function pct1(x) { return (100 * (x || 0)).toFixed(1) + '%'; }
  function fmtDateObj(o) {
    if (!o) return '—';
    return o.y + '.' + String(o.m).padStart(2, '0') + '.' + String(o.d).padStart(2, '0');
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function todayStamp() {
    const d = new Date();
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }

  // -------------------------------------------------------------- i18n apply
  function applyI18n() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      node.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      node.setAttribute('placeholder', t(node.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      node.setAttribute('title', t(node.getAttribute('data-i18n-title')));
    });
    const h1 = $('hero-h1');
    h1.innerHTML = t('hero.h1').split('\n').map(esc).join('<br>');
    $('lang-btn').textContent = t('lang.switch');
    document.title = state.lang === 'ko'
      ? 'JeonseGuard — 전세 계약 전, 집의 빚부터 읽는 안전 점검'
      : 'JeonseGuard — read the building’s debt before you sign the lease';
  }

  // ------------------------------------------------------------- case cards
  function renderCaseCards() {
    const box = $('case-list');
    box.innerHTML = D.samples.map((s) => {
      const band = s.id === 'safe' ? 'low' : (s.id === 'kkangtong' ? 'high' : 'critical');
      return '<button class="case-card" type="button" data-sample="' + s.id + '">' +
        '<div class="case-top"><span class="case-name">' + esc(s.name[state.lang]) + '</span>' +
        '<span class="case-tag t-' + band + '">' + esc(s.tag[state.lang]) + '</span></div>' +
        '<p class="case-blurb">' + esc(s.blurb[state.lang]) + '</p>' +
        '<span class="case-start">' + esc(t('hero.case_start')) + ' →</span></button>';
    }).join('');
    box.querySelectorAll('[data-sample]').forEach((b) => {
      b.addEventListener('click', () => loadSample(b.getAttribute('data-sample'), true));
    });
  }

  function loadSample(id, scroll) {
    const s = D.samples.find((x) => x.id === id) || D.samples[0];
    state.activeSample = s.id;
    $('registry-input').value = s.registryText;
    $('clause-input').value = s.clausesText;
    const d = s.deal;
    $('deal-market').value = String(d.market);
    $('deal-deposit').value = String(d.deposit);
    $('deal-prior').value = String(d.priorDeposits || 0);
    $('deal-region').value = d.region;
    $('deal-type').value = d.housingType;
    $('deal-age').value = String(d.age);
    $('deal-tax').value = d.tax;
    $('deal-violation').value = d.violation;
    $('deal-stage').value = d.stage;
    $('deal-term').value = String(d.termYears);
    state.registry.raw = s.registryText;
    state.clauses.raw = s.clausesText;
    readDealFromForm();
    analyzeRegistry();
    analyzeClauses();
    refreshAll();
    if (scroll) {
      const target = $('step-report');
      if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ------------------------------------------------------------ registry step
  function analyzeRegistry() {
    state.registry.raw = $('registry-input').value;
    state.registry.parsed = JG.parseRegistry(state.registry.raw);
  }

  function signalList(parsed) {
    const f = parsed.flags;
    const chips = [];
    if (f.trust) chips.push({ cls: 'crit', text: t('sig.trust') });
    if (f.seizure) chips.push({ cls: 'crit', text: t('sig.seizure', { kinds: f.seizureKinds.join('·') }) });
    if (f.leaseholdReg) chips.push({ cls: 'crit', text: t('sig.leaseholdReg') });
    if (parsed.recentTransfer) chips.push({ cls: '', text: t('sig.recentTransfer') });
    if (parsed.transfers >= 3) chips.push({ cls: '', text: t('sig.manyTransfers') });
    return chips;
  }

  const ENTRY_KIND_CLASS = { mortgage: 'k-danger', mortgageTransfer: '', mortgageCancel: 'k-muted', jeonseRight: 'k-danger', jeonseCancel: 'k-muted', leaseholdReg: 'k-danger', leaseholdRegCancel: 'k-muted', seizure: 'k-danger', provisionalSeizure: 'k-danger', auction: 'k-danger', injunction: 'k-danger', provisionalReg: 'k-danger', trust: 'k-danger', ownership: '' };

  function renderRegistryResult() {
    const box = $('registry-result');
    const raw = state.registry.raw;
    const p = state.registry.parsed;
    if (!raw || raw.trim().length < 5) {
      box.innerHTML = '<div class="empty-state">' + esc(t('reg.empty')) + '</div>';
      return;
    }
    if (!p || !p.ok) {
      box.innerHTML = '<div class="empty-state">' + esc(t('reg.no_record')) + '</div>';
      return;
    }
    let html = '<div class="res-head"><h3>' + esc(t('reg.result_title')) + '</h3><span class="badge">' + esc(t('reg.parsed')) + '</span></div>';
    html += '<dl class="kv">';
    if (p.title.address) html += '<dt>' + esc(t('reg.title_address')) + '</dt><dd>' + esc(p.title.address) + '</dd>';
    if (p.title.building) html += '<dt>' + esc(t('reg.title_building')) + '</dt><dd>' + esc(p.title.building) + '</dd>';
    if (p.title.structure) html += '<dt>' + esc(t('reg.title_structure')) + '</dt><dd>' + esc(p.title.structure) + '</dd>';
    if (p.title.area) html += '<dt>' + esc(t('reg.title_area')) + '</dt><dd>' + esc(p.title.area) + '</dd>';
    html += '</dl>';

    // ownership
    html += '<div class="result-sec-title">' + esc(t('reg.ownership_title')) + '<span class="count-pill">' + p.ownershipEvents.length + '</span></div>';
    if (!p.ownershipEvents.length) {
      html += '<p class="hint">' + esc(t('reg.ownership_none')) + '</p>';
    } else {
      html += '<ol class="timeline">' + p.ownershipEvents.map((e) => {
        return '<li class="' + (e.cause === 'trust' ? 'cause-trust' : '') + '"><span class="date">' + esc(fmtDateObj(e.date)) + '</span>' + esc(t('cause.' + e.cause)) + '</li>';
      }).join('') + '</ol>';
    }

    // encumbrances
    html += '<div class="result-sec-title">' + esc(t('reg.encumbrance_title')) + '<span class="count-pill">' + p.entries.length + '</span></div>';
    if (!p.entries.length) {
      html += '<p class="hint">' + esc(t('reg.encumbrance_none')) + '</p>';
    } else {
      html += '<ul class="entry-list">' + p.entries.map((e) => {
        const kind = e.kinds[0] || 'ownership';
        const label = t('kind.' + kind);
        const amt = e.amount ? '<span class="entry-amt">' + esc(money(e.amount)) + '</span>' : '';
        return '<li class="entry"><span class="entry-kind ' + (ENTRY_KIND_CLASS[kind] || '') + '">' + esc(label) + '</span>' + amt +
          '<span class="entry-date">' + esc(fmtDateObj(e.date)) + '</span>' +
          '<details><summary>' + esc(t('reg.evidence')) + '</summary><pre>' + esc(e.raw) + '</pre></details></li>';
      }).join('') + '</ul>';
    }
    html += '<p class="senior-sum">' + esc(t('reg.senior_sum', { amount: money(p.seniorClaims) })) + '</p>';

    // signals
    const chips = signalList(p);
    html += '<div class="result-sec-title">' + esc(t('reg.signals_title')) + '</div>';
    if (!chips.length) {
      html += '<div class="signal-wrap"><span class="signal ok">' + esc(t('reg.signals_none')) + '</span></div>';
    } else {
      html += '<div class="signal-wrap">' + chips.map((c) => '<span class="signal ' + c.cls + '">' + esc(c.text) + '</span>').join('') + '</div>';
    }
    box.innerHTML = html;
  }

  // ---------------------------------------------------------------- deal step
  function readDealFromForm() {
    const d = state.deal;
    d.market = JG.parseKoreanAmount($('deal-market').value);
    d.deposit = JG.parseKoreanAmount($('deal-deposit').value);
    d.priorDeposits = JG.parseKoreanAmount($('deal-prior').value);
    d.region = $('deal-region').value;
    d.housingType = $('deal-type').value;
    d.age = Math.max(0, parseFloat($('deal-age').value) || 0);
    d.tax = $('deal-tax').value;
    d.violation = $('deal-violation').value;
    d.stage = $('deal-stage').value;
    d.termYears = Math.max(0, parseFloat($('deal-term').value) || 2);
    updateMoneyPreviews();
    renderDealChips();
  }

  function updateMoneyPreviews() {
    const map = [['deal-market', 'deal-market-prev', state.deal.market], ['deal-deposit', 'deal-deposit-prev', state.deal.deposit], ['deal-prior', 'deal-prior-prev', state.deal.priorDeposits]];
    map.forEach(([inp, prev, v]) => {
      $(prev).textContent = v > 0 ? money(v) : '';
    });
  }

  function ratioClass(kind, v) {
    if (kind === 'deposit') return v >= 0.95 ? 'rc-high' : (v >= 0.85 ? 'rc-mid' : 'rc-low');
    if (kind === 'senior') return v >= 0.6 ? 'rc-high' : (v >= 0.4 ? 'rc-mid' : 'rc-low');
    if (kind === 'total') return v >= 1.0 ? 'rc-high' : (v >= 0.9 ? 'rc-mid' : 'rc-low');
    return 'rc-low';
  }

  function renderDealChips() {
    const box = $('deal-chips');
    const m = state.deal.market;
    if (!m) { box.innerHTML = ''; return; }
    const seniorFromReg = state.registry.parsed && state.registry.parsed.ok ? state.registry.parsed.seniorClaims : 0;
    const senior = seniorFromReg + state.deal.priorDeposits;
    const dr = state.deal.deposit / m, sr = senior / m, tr = (senior + state.deal.deposit) / m;
    box.innerHTML =
      '<span class="ratio-chip ' + ratioClass('deposit', dr) + '">' + esc(t('deal.chip_depositRatio')) + ' <b>' + pct1(dr) + '</b></span>' +
      '<span class="ratio-chip ' + ratioClass('senior', sr) + '">' + esc(t('deal.chip_seniorRatio')) + ' <b>' + pct1(sr) + '</b></span>' +
      '<span class="ratio-chip ' + ratioClass('total', tr) + '">' + esc(t('deal.chip_totalRatio')) + ' <b>' + pct1(tr) + '</b> <small>' + esc(t('deal.chip_totalNote')) + '</small></span>';
  }

  // ------------------------------------------------------------- clause step
  function splitClauses(text) {
    const out = [];
    const raw = String(text || '').replace(/\r/g, '\n');
    const stripRe = /^(?:제?\s*\d+\s*[조항\.\)\]]\s*|[①-⑳]\s*|[가-힣][\.\)]\s*|[-•*·]\s*)/;
    for (const lineRaw of raw.split('\n')) {
      let line = lineRaw.trim();
      if (!line) continue;
      let guard = 0;
      while (stripRe.test(line) && guard++ < 3) line = line.replace(stripRe, '').trim();
      if (line.length < 4) continue;
      const parts = line.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter((s) => s.length >= 4);
      (parts.length ? parts : [line]).forEach((p) => {
        let c = p;
        let g = 0;
        while (stripRe.test(c) && g++ < 3) c = c.replace(stripRe, '').trim();
        if (c.length >= 4) out.push(c);
      });
    }
    return out;
  }

  function analyzeClauses() {
    state.clauses.raw = $('clause-input').value;
    const list = splitClauses(state.clauses.raw);
    const results = list.map((text) => JG.classifyClause(text));
    const summary = { high: 0, caution: 0, safe: 0, total: results.length };
    results.forEach((r) => { summary[r.level] += 1; });
    state.clauses.results = results;
    state.clauses.summary = summary;
  }

  function highlightWords(text, words) {
    let html = esc(text);
    const toks = [];
    words.forEach((w) => {
      if (w.token && w.token.length >= 2 && w.w > 0.35 && toks.indexOf(w.token) < 0) toks.push(w.token);
    });
    toks.sort((a, b) => b.length - a.length).slice(0, 3).forEach((tok) => {
      const re = new RegExp('(' + escRe(tok) + ')', 'g');
      html = html.replace(re, '<mark>$1</mark>');
    });
    return html;
  }

  function renderClauseResults() {
    const box = $('clause-result');
    const raw = state.clauses.raw;
    const results = state.clauses.results;
    if (!raw || !raw.trim()) {
      box.innerHTML = '<div class="panel panel-result"><div class="empty-state">' + esc(t('cl.empty')) + '</div></div>';
      return;
    }
    if (!results.length) {
      box.innerHTML = '<div class="panel panel-result"><div class="empty-state">' + esc(t('cl.none')) + '</div></div>';
      return;
    }
    const s = state.clauses.summary;
    let html = '<div class="clause-summary"><span>' + esc(t('cl.summary', { n: s.total, high: s.high, caution: s.caution, safe: s.safe })) + '</span>' +
      '<span class="cs-high">● ' + esc(t('cl.level.high')) + ' ' + s.high + '</span>' +
      '<span class="cs-caution">● ' + esc(t('cl.level.caution')) + ' ' + s.caution + '</span>' +
      '<span class="cs-safe">● ' + esc(t('cl.level.safe')) + ' ' + s.safe + '</span></div>';

    results.forEach((r) => {
      if (r.level === 'safe') {
        html += '<article class="clause-card lvl-safe"><div class="clause-safe-line">' +
          '<span class="lvl-chip">' + esc(t('cl.level.safe')) + '</span>' +
          '<span class="stext">' + esc(r.text) + '</span>' +
          '<span class="prob-chip">' + esc(t('cl.prob', { p: Math.round(r.riskyProb * 100) })) + '</span></div></article>';
        return;
      }
      const cat = r.riskyClass;
      const catName = t('cat.' + cat);
      const words = r.topWords.slice(0, 4);
      const evHtml = words.length
        ? '<div class="ev-row"><span>' + esc(t('cl.evidence')) + '</span>' + words.map((w) => '<span class="ev-token">' + esc(w.token) + '</span>').join('') + '</div>'
        : '';
      html += '<article class="clause-card lvl-' + r.level + '">' +
        '<div class="clause-top">' +
        '<span class="lvl-chip">' + esc(t('cl.level.' + r.level)) + '</span>' +
        '<span class="cat-chip">' + esc(cat) + ' · ' + esc(catName) + '</span>' +
        '<span class="prob-chip">' + esc(t('cl.prob', { p: Math.round(r.riskyProb * 100) })) + '</span>' +
        '</div>' +
        '<p class="clause-text">' + highlightWords(r.text, r.topWords) + '</p>' + evHtml +
        '<div class="clause-body">' +
        '<div><span class="cb-label">' + esc(t('cl.why')) + '</span><p>' + esc(t('cat.' + cat + '.why')) + '</p></div>' +
        '<div class="clause-fix"><span class="cb-label">' + esc(t('cl.fix')) + '</span><p>' + esc(t('cat.' + cat + '.fix')) + '</p></div>' +
        '</div>' +
        '<p class="clause-basis">' + esc(t('cl.basis')) + ': ' + esc(t('cat.' + cat + '.basis')) + '</p>' +
        '</article>';
    });
    box.innerHTML = html;
  }

  // ------------------------------------------------------------------ report
  function factorLabel(key) { return t('rep.factor.' + key); }

  function gaugeSvg(score, band) {
    const color = band === 'low' ? '#1e6a50' : (band === 'caution' ? '#c68a22' : '#c0392b');
    const v = Math.max(0, Math.min(100, score));
    return '<svg viewBox="0 0 240 132" width="240" height="132" role="img" aria-label="' + esc(t('rep.verdictLabel') + ' ' + score) + '">' +
      '<path d="M 28 114 A 92 92 0 0 1 212 114" fill="none" stroke="#e7decc" stroke-width="18" stroke-linecap="round"/>' +
      '<path d="M 28 114 A 92 92 0 0 1 212 114" fill="none" stroke="' + color + '" stroke-width="18" stroke-linecap="round" pathLength="100" stroke-dasharray="' + v.toFixed(1) + ' 100"/>' +
      '</svg>';
  }

  function hugDetail(item, rep) {
    const d = state.deal;
    switch (item.key) {
      case 'depositCap': return t('hug.item.depositCap.d', { actual: money(d.deposit), limit: money(rep.hug.capLimit) });
      case 'term': return t('hug.item.term.d', { years: d.termYears });
      case 'total': return t('hug.item.total.d', { lhs: money(rep.senior + d.deposit), rhs: money(rep.market * 0.9) });
      case 'senior': return t('hug.item.senior.d', { lhs: money(rep.senior), rhs: money(rep.market * rep.hug.seniorLimitRatio) });
      case 'encumbrance': {
        if (item.status === 'pass') return '';
        const p = state.registry.parsed;
        const parts = (p && p.flags ? p.flags.seizureKinds.slice() : []);
        if (p && p.flags && p.flags.leaseholdReg) parts.push(t('kind.leaseholdReg'));
        return parts.join(' · ');
      }
      case 'violation': return item.status === 'fail' ? t('sig.violation') : (item.status === 'unknown' ? t('sig.violationUnknown') : '');
      case 'delivery': return d.stage === 'moved' ? t('hug.item.delivery.d_moved') : t('hug.item.delivery.d_before');
      case 'broker': return t('hug.item.broker.d');
      case 'deadline': return t('hug.item.deadline.d');
      default: return '';
    }
  }

  const HUG_ICON = { pass: '✓', fail: '✕', unknown: '?', pending: '→', info: 'i' };

  function warningText(key, rep) {
    if (key === 'seizure') {
      const p = state.registry.parsed;
      return t('sig.seizure', { kinds: p && p.flags ? p.flags.seizureKinds.join('·') : '' });
    }
    return t('sig.' + key);
  }

  function kpiCard(labelKey, descKey, value, cls) {
    return '<div class="kpi ' + cls + '"><div class="k-label">' + esc(t(labelKey)) + '</div><div class="k-val">' + esc(value) + '</div><div class="k-desc">' + esc(t(descKey)) + '</div></div>';
  }

  function renderReport() {
    const root = $('report-root');
    const rep = state.report;
    if (!rep) {
      root.innerHTML = '<div class="empty-state">' + esc(t('rep.empty')) + '</div>';
      return;
    }
    const band = rep.band;
    let html = '<div class="report-sheet band-' + band + '">';

    if (!state.registry.raw.trim()) {
      html += '<p class="signal" style="margin-bottom:14px">' + esc(t('rep.noRegistry')) + '</p>';
    } else if (state.registry.parsed && !state.registry.parsed.ok) {
      html += '<p class="signal crit" style="margin-bottom:14px">' + esc(t('rep.registryFailed')) + '</p>';
    }

    // --- hero: gauge + verdict + KPI
    const rec20 = rep.stress[2];
    const kpiDepCls = rep.depositRatio >= 0.95 ? 'k-red' : (rep.depositRatio >= 0.85 ? 'k-amber' : 'k-green');
    const kpiSenCls = rep.seniorRatio >= 0.6 ? 'k-red' : (rep.seniorRatio >= 0.4 ? 'k-amber' : 'k-green');
    const kpiTotCls = rep.totalRatio >= 1.0 ? 'k-red' : (rep.totalRatio >= 0.9 ? 'k-amber' : 'k-green');
    const kpiRecCls = rec20.rate >= 0.999 ? 'k-green' : (rec20.rate >= 0.8 ? 'k-amber' : 'k-red');
    html += '<div class="report-hero">' +
      '<div class="gauge-wrap">' + gaugeSvg(rep.score, band) +
      '<div class="gauge-score">' + rep.score + '<small>' + esc(t('rep.scoreUnit')) + '</small></div>' +
      '<div class="gauge-label">' + esc(t('rep.verdictLabel')) + '</div></div>' +
      '<div>' +
      '<div class="verdict-line"><span class="verdict-band">' + esc(t('rep.band.' + band)) + '</span><span class="stamp">' + esc(todayStamp()) + '</span></div>' +
      '<p class="verdict-desc">' + esc(t('rep.band.' + band + '.desc')) + '</p>' +
      '<div class="kpi-grid">' +
      kpiCard('rep.kpi.depositRatio', 'rep.kpi.depositRatio.d', pct1(rep.depositRatio), kpiDepCls) +
      kpiCard('rep.kpi.seniorRatio', 'rep.kpi.seniorRatio.d', pct1(rep.seniorRatio), kpiSenCls) +
      kpiCard('rep.kpi.totalRatio', 'rep.kpi.totalRatio.d', pct1(rep.totalRatio), kpiTotCls) +
      kpiCard('rep.kpi.recovery20', 'rep.kpi.recovery20.d', pct1(rec20.rate), kpiRecCls) +
      '</div></div></div>';

    // --- factors (log-odds contributions)
    const maxAbs = Math.max.apply(null, rep.factors.map((f) => Math.abs(f.delta)).concat([0.25]));
    html += '<div class="rep-sec"><h3>' + esc(t('rep.factors_title')) + '</h3><p class="sec-sub">' + esc(t('rep.factors_sub')) + '</p><div class="factor-list">';
    rep.factors.forEach((f) => {
      const w = Math.min(50, Math.abs(f.delta) / maxAbs * 50);
      const pos = f.delta > 0;
      const val = (pos ? '+' : '−') + Math.abs(f.delta).toFixed(2);
      html += '<div class="factor">' +
        '<div class="factor-name">' + esc(factorLabel(f.key)) + '<small>' + esc(t('rep.factor.' + f.key + '.d')) + '</small></div>' +
        '<div class="factor-bar"><span class="fill ' + (pos ? 'pos' : 'neg') + '" style="width:' + w.toFixed(1) + '%"></span></div>' +
        '<div class="factor-val ' + (pos ? 'pos' : 'neg') + '">' + esc(t('rep.factor.points', { v: val })) + '</div></div>';
    });
    html += '</div><p class="base-note">' + esc(t('rep.base')) + '</p></div>';

    // --- HUG
    html += '<div class="rep-sec"><h3>' + esc(t('hug.title')) + '</h3>' +
      '<div class="hug-verdict hv-' + rep.hug.verdict + '"><strong>' + esc(t('hug.verdict.' + rep.hug.verdict)) + '</strong><span>' + esc(t('hug.verdict.' + rep.hug.verdict + '.d')) + '</span></div>' +
      '<ul class="hug-list">';
    rep.hug.items.forEach((item) => {
      const detail = hugDetail(item, rep);
      html += '<li class="hug-item st-' + item.status + '"><span class="hug-ic" aria-hidden="true">' + HUG_ICON[item.status] + '</span>' +
        '<div class="hug-label">' + esc(t('hug.item.' + item.key)) + (detail ? '<small>' + esc(detail) + '</small>' : '') + '</div>' +
        '<span class="hug-status">' + esc(t('hug.status.' + item.status)) + '</span></li>';
    });
    html += '</ul><p class="footnote">' + esc(t('hug.footnote')) + '</p></div>';

    // --- priority + warnings
    html += '<div class="rep-sec rep-cols"><div>' +
      '<h3>' + esc(t('pri.title')) + '</h3>' +
      '<div class="callout' + (rep.priority.eligible ? ' caution' : '') + '" style="margin-top:10px"><h4>' +
      esc(rep.priority.eligible ? t('pri.yes', { cap: money(rep.priority.cap), threshold: money(rep.priority.threshold) }) : t('pri.no', { threshold: money(rep.priority.threshold) })) +
      '</h4><p>' + esc(t('pri.note')) + '</p></div></div>' +
      '<div><h3>' + esc(t('warn.title')) + '</h3><div class="signal-wrap" style="margin-top:10px">';
    if (!rep.warnings.length) html += '<span class="signal ok">' + esc(t('warn.none')) + '</span>';
    else rep.warnings.forEach((k) => {
      const crit = ['trust', 'seizure', 'leaseholdReg', 'total100', 'taxYes', 'violation', 'clausesHigh'].indexOf(k) >= 0;
      html += '<span class="signal ' + (crit ? 'crit' : '') + '">' + esc(warningText(k, rep)) + '</span>';
    });
    html += '</div></div></div>';

    // --- stress test
    html += '<div class="rep-sec"><h3>' + esc(t('stress.title')) + '</h3><p class="sec-sub">' + esc(t('stress.sub')) + '</p>' +
      '<table class="stress-table"><thead><tr><th>' + esc(t('stress.col.haircut')) + '</th><th>' + esc(t('stress.col.sale')) + '</th><th>' + esc(t('stress.col.recovered')) + '</th><th>' + esc(t('stress.col.rate')) + '</th></tr></thead><tbody>';
    rep.stress.forEach((s) => {
      const cls = s.rate >= 0.999 ? '' : (s.rate >= 0.6 ? 'low' : 'crit');
      const ratePct = Math.round(s.rate * 100);
      html += '<tr><td class="num" data-label="' + esc(t('stress.col.haircut')) + '">−' + Math.round(s.haircut * 100) + '%</td>' +
        '<td class="num" data-label="' + esc(t('stress.col.sale')) + '">' + esc(money(s.sale)) + '</td>' +
        '<td class="num" data-label="' + esc(t('stress.col.recovered')) + '">' + esc(money(s.recovered)) + '</td>' +
        '<td data-label="' + esc(t('stress.col.rate')) + '"><div style="display:flex;align-items:center;gap:8px"><div class="stress-bar ' + cls + '" style="flex:1 1 auto"><span style="width:' + ratePct + '%"></span></div>' +
        '<span class="stress-rate ' + cls + '">' + ratePct + '%</span></div></td></tr>';
    });
    html += '</tbody></table><p class="footnote">' + esc(t('stress.note')) + '</p></div>';

    // --- clause summary
    const cs = rep.clauseSummary;
    html += '<div class="rep-sec"><h3>' + esc(t('rep.clauses_title')) + '</h3>';
    if (!cs.total) {
      html += '<p class="sec-sub">' + esc(t('rep.clauses_none')) + ' <button class="link-btn" type="button" data-act="goto-clauses">' + esc(t('rep.go_clauses')) + '</button></p>';
    } else {
      html += '<p class="sec-sub clause-brief">' + esc(t('rep.clauses_line', { n: cs.total, high: cs.high, caution: cs.caution, safe: cs.safe })) + '</p>';
      const top = state.clauses.results.find((r) => r.level === 'high') || state.clauses.results.find((r) => r.level === 'caution');
      if (top) {
        const cat = top.riskyClass;
        html += '<div class="brief-quote"><span class="cq-cat">' + esc(t('rep.clauses_top')) + ' · ' + esc(cat) + ' ' + esc(t('cat.' + cat)) + '</span>' + esc(top.text) + '</div>';
      }
    }
    html += '</div>';

    // --- action checklist
    html += '<div class="rep-sec"><h3>' + esc(t('act.title')) + '</h3><ol class="action-list">';
    for (let i = 1; i <= 10; i++) html += '<li>' + esc(t('act.' + i)) + '</li>';
    html += '</ol></div>';

    // --- buttons
    html += '<div class="report-actions no-print">' +
      '<button class="btn primary small" type="button" data-act="print">' + esc(t('rep.btn_print')) + '</button>' +
      '<button class="btn ghost small" type="button" data-act="copy">' + esc(t('rep.btn_copy')) + '</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn ghost small" type="button" data-act="reset">' + esc(t('rep.btn_reset')) + '</button></div>';
    html += '</div>';
    root.innerHTML = html;
  }

  function buildSummaryText() {
    const rep = state.report;
    if (!rep) return '';
    const lines = [];
    lines.push('JeonseGuard — ' + t('rep.verdictLabel') + ' ' + rep.score + '/100 (' + t('rep.band.' + rep.band) + ')');
    lines.push(t('rep.kpi.depositRatio') + ' ' + pct1(rep.depositRatio) + ' · ' + t('rep.kpi.seniorRatio') + ' ' + pct1(rep.seniorRatio) + ' · ' + t('rep.kpi.totalRatio') + ' ' + pct1(rep.totalRatio));
    lines.push('HUG: ' + t('hug.verdict.' + rep.hug.verdict));
    if (rep.warnings.length) lines.push(t('warn.title') + ': ' + rep.warnings.map((k) => warningText(k, rep)).join(' / '));
    const cs = rep.clauseSummary;
    if (cs.total) lines.push(t('rep.clauses_line', { n: cs.total, high: cs.high, caution: cs.caution, safe: cs.safe }));
    return lines.join('\n');
  }

  function copySummary(btn) {
    const text = buildSummaryText();
    const done = () => {
      const old = btn.textContent;
      btn.textContent = t('rep.btn_copied');
      setTimeout(() => { btn.textContent = old; }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function resetAll() {
    state.activeSample = null;
    ['registry-input', 'clause-input', 'deal-market', 'deal-deposit', 'deal-prior', 'deal-age'].forEach((id) => { $(id).value = ''; });
    $('deal-region').value = 'other'; $('deal-type').value = 'dasedae'; $('deal-tax').value = 'unknown';
    $('deal-violation').value = 'unknown'; $('deal-stage').value = 'before'; $('deal-term').value = '2';
    state.registry.raw = ''; state.registry.parsed = null;
    state.clauses.raw = ''; state.clauses.results = []; state.clauses.summary = { high: 0, caution: 0, safe: 0, total: 0 };
    state.report = null;
    readDealFromForm(); analyzeRegistry(); analyzeClauses(); recomputeAll();
    const top = $('step-registry');
    if (top && top.scrollIntoView) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ------------------------------------------------------------- recompute
  function recomputeAll() {
    const hasRegistry = state.registry.raw.trim().length > 0;
    const hasDeal = state.deal.market > 0 || state.deal.deposit > 0;
    const hasClauses = state.clauses.raw.trim().length > 0;
    if (!hasRegistry && !hasDeal && !hasClauses) { state.report = null; renderReport(); return; }
    const parsedOk = state.registry.parsed && state.registry.parsed.ok ? state.registry.parsed
      : { seniorClaims: 0, flags: { trust: false, seizure: false, seizureKinds: [], leaseholdReg: false }, transfers: 0, recentTransfer: false };
    state.report = JG.evaluate(parsedOk, state.deal, state.clauses.summary);
    renderReport();
  }

  function refreshAll() {
    renderRegistryResult();
    renderClauseResults();
    renderDealChips();
    recomputeAll();
  }

  // ------------------------------------------------------------------ init
  function init() {
    try {
      const saved = localStorage.getItem('jg-lang');
      if (saved === 'ko' || saved === 'en') state.lang = saved;
    } catch (e) { /* private mode */ }

    applyI18n();
    renderCaseCards();
    renderSources();

    // top buttons
    $('lang-btn').addEventListener('click', () => {
      state.lang = state.lang === 'ko' ? 'en' : 'ko';
      try { localStorage.setItem('jg-lang', state.lang); } catch (e) { /* ignore */ }
      state.registry.raw = $('registry-input').value;
      state.clauses.raw = $('clause-input').value;
      renderCaseCards();
      renderSources();
      applyI18n();
      refreshAll();
    });
    $('btn-hero-sample').addEventListener('click', () => loadSample('kkangtong', true));
    $('btn-hero-blank').addEventListener('click', () => {
      const sec = $('step-registry');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => { try { $('registry-input').focus(); } catch (e) {} }, 350);
    });

    // registry
    let regTimer = null;
    $('registry-input').addEventListener('input', () => {
      clearTimeout(regTimer);
      regTimer = setTimeout(() => { analyzeRegistry(); renderRegistryResult(); renderDealChips(); recomputeAll(); }, 140);
    });
    $('btn-registry-sample').addEventListener('click', () => {
      const s = D.samples.find((x) => x.id === state.activeSample) || D.samples[0];
      $('registry-input').value = s.registryText;
      analyzeRegistry(); renderRegistryResult(); renderDealChips(); recomputeAll();
    });
    $('btn-registry-clear').addEventListener('click', () => {
      $('registry-input').value = '';
      analyzeRegistry(); renderRegistryResult(); renderDealChips(); recomputeAll();
    });

    // deal
    ['deal-market', 'deal-deposit', 'deal-prior', 'deal-region', 'deal-type', 'deal-age', 'deal-tax', 'deal-violation', 'deal-stage', 'deal-term'].forEach((id) => {
      $(id).addEventListener('input', () => { readDealFromForm(); recomputeAll(); });
      $(id).addEventListener('change', () => { readDealFromForm(); recomputeAll(); });
    });

    // clauses
    let clTimer = null;
    $('clause-input').addEventListener('input', () => {
      clearTimeout(clTimer);
      clTimer = setTimeout(() => { analyzeClauses(); renderClauseResults(); recomputeAll(); }, 180);
    });
    $('btn-clause-sample').addEventListener('click', () => {
      const s = D.samples.find((x) => x.id === state.activeSample) || D.samples[0];
      $('clause-input').value = s.clausesText;
      analyzeClauses(); renderClauseResults(); recomputeAll();
    });
    $('btn-clause-clear').addEventListener('click', () => {
      $('clause-input').value = '';
      analyzeClauses(); renderClauseResults(); recomputeAll();
    });

    // report actions (delegated)
    $('report-root').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'print') window.print();
      else if (act === 'copy') copySummary(btn);
      else if (act === 'reset') resetAll();
      else if (act === 'goto-clauses') {
        const sec = $('step-clauses');
        if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    // initial render
    analyzeRegistry();
    analyzeClauses();
    readDealFromForm();
    refreshAll();
  }

  function renderSources() {
    const list = $('sources-list');
    list.innerHTML = D.links.map((l) => '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label[state.lang]) + '</a></li>').join('');
    $('footer-note').textContent = t('rep.footer');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // expose for the test harness
  window.JG_APP = { state, loadSample, recomputeAll, splitClauses };
})();
