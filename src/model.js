/* JeonseGuard - on-device inference and scoring.
 *
 * Two AI components run here, entirely in the browser:
 *   1. Clause risk classifier  - multinomial logistic regression over FNV-1a
 *      hashed Korean word unigrams + character 2-grams (weights in
 *      model-weights.js, trained by tools/train.py).
 *   2. Lease risk index        - a transparent additive log-odds model over
 *      the registry facts and the deal numbers.  Its coefficients are
 *      documented in docs/model-card.md.
 * Nothing in this file touches the network.
 */
(function (global) {
  'use strict';

  // ------------------------------------------------------------------ hashing
  function fnv1a32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Must stay in lock-step with feature_strings() in tools/train.py.
  const TOKEN_RE = /[0-9A-Za-z가-힣]+/g;
  function featureStrings(text, mode) {
    const t = (text || '').normalize('NFC').trim();
    const tokens = t.match(TOKEN_RE) || [];
    const feats = [];
    if (mode.indexOf('w') >= 0) {
      for (const tok of tokens) feats.push('w:' + tok);
    }
    if (mode.indexOf('b') >= 0) {
      for (let i = 0; i + 1 < tokens.length; i++) feats.push('b:' + tokens[i] + '_' + tokens[i + 1]);
    }
    const joined = tokens.join('');
    if (mode.indexOf('2') >= 0) {
      for (let i = 0; i + 1 < joined.length; i++) feats.push('c2:' + joined.slice(i, i + 2));
    }
    if (mode.indexOf('3') >= 0) {
      for (let i = 0; i + 2 < joined.length; i++) feats.push('c3:' + joined.slice(i, i + 3));
    }
    return feats;
  }

  function softmax(z) {
    const m = Math.max.apply(null, z);
    const e = z.map(v => Math.exp(v - m));
    const s = e.reduce((a, b) => a + b, 0);
    return e.map(v => v / s);
  }

  // -------------------------------------------------------- clause classifier
  const CATEGORY_KEYS = ['safe', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'];

  function clauseModel() {
    const M = global.JG_CLAUSE_MODEL;
    if (!M) throw new Error('model-weights.js not loaded');
    return M;
  }

  function clauseLogits(text) {
    const M = clauseModel();
    const buckets = M.buckets, K = M.classes.length;
    const idx = new Set();
    for (const f of featureStrings(text, M.mode)) idx.add(fnv1a32(f) % buckets);
    const z = M.bias.slice();
    for (const b of idx) {
      for (let c = 0; c < K; c++) z[c] += M.weights[c][b];
    }
    return { z, idx };
  }

  /** Classify one clause. Returns probabilities and the token evidence behind the top class. */
  function classifyClause(text) {
    const M = clauseModel();
    const { z, idx } = clauseLogits(text);
    const T = M.temperature || 1;
    const P = softmax(z.map(v => v / T));
    let best = 0;
    for (let c = 1; c < P.length; c++) if (P[c] > P[best]) best = c;
    const cls = M.classes[best];
    const riskyProb = 1 - P[0];
    const riskyBest = best === 0 ? argmaxRisky(P) : best;

    // Token evidence: for every feature string present in the clause, the
    // weight it carries for the *risky* class that is currently strongest.
    const seen = new Map();
    for (const f of featureStrings(text, M.mode)) {
      const b = fnv1a32(f) % M.buckets;
      if (!idx.has(b)) continue;
      if (seen.has(f)) continue;
      seen.set(f, { feat: f, w: M.weights[riskyBest][b], wSafe: M.weights[0][b] });
    }
    const contrib = Array.from(seen.values());
    // Word-level evidence: sum of the weights of a word's own features.
    const words = (text.normalize('NFC').match(TOKEN_RE) || []);
    const wordEv = [];
    const used = new Set();
    for (const w of words) {
      if (used.has(w) || w.length < 2) continue;
      used.add(w);
      let s = 0, sSafe = 0;
      for (const f of featureStrings(w, M.mode)) {
        const b = fnv1a32(f) % M.buckets;
        s += M.weights[riskyBest][b]; sSafe += M.weights[0][b];
      }
      wordEv.push({ token: w, w: s, wSafe: sSafe });
    }
    wordEv.sort((a, b) => b.w - a.w);
    return {
      text, probs: P, cls, prob: P[best], riskyProb,
      riskyClass: M.classes[riskyBest], riskyClassProb: P[riskyBest],
      topWords: wordEv.slice(0, 4),
      isRisky: riskyProb >= RISK_HIGH,
      level: riskyProb >= RISK_HIGH ? 'high' : (riskyProb >= RISK_CAUTION ? 'caution' : 'safe'),
    };
  }

  function argmaxRisky(P) {
    let b = 1;
    for (let c = 2; c < P.length; c++) if (P[c] > P[b]) b = c;
    return b;
  }

  // Operating points chosen on out-of-fold predictions (see docs/model-card.md).
  const RISK_HIGH = 0.65;
  const RISK_CAUTION = 0.35;

  // ------------------------------------------------------------- risk engine
  // Log-odds contributions. Positive = riskier. The base odds are 1:~13.5.
  const RISK = {
    base: -2.6,
    totalRatio: { w: 6.0, center: 0.75 },   // (senior + deposit) / market
    seniorRatio: { w: 2.5 },                 // senior / market
    trust: 1.5,
    seizure: 1.6,
    leaseholdReg: 1.0,
    recentTransfer: 0.5,
    perExtraTransfer: 0.25,
    maxTransferTerm: 4,
    types: { apartment: 0, officetel: 0.4, dasedae: 0.3, yeonrip: 0.3, dagagu: 0.8, dandok: 0.4, dajung: 0.4 },
    ageOver: { from: 15, per: 0.03, cap: 1.0 },
    tax: { yes: 1.3, unknown: 0.3, no: 0 },
    violation: 0.7,
    hiddenDeposits: 0.4,
    perHighClause: 0.3,
    maxClauseTerm: 3,
  };

  const REGIONS = {
    seoul: { threshold: 165000000, cap: 55000000 },
    capitalOver: { threshold: 145000000, cap: 48000000 },
    metro: { threshold: 85000000, cap: 28000000 },
    other: { threshold: 75000000, cap: 25000000 },
  };

  const HUG_CAP_CAPITAL = 700000000;
  const HUG_CAP_OTHER = 500000000;

  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function band(score) {
    if (score >= 80) return 'critical';
    if (score >= 55) return 'high';
    if (score >= 30) return 'caution';
    return 'low';
  }

  function isCapital(region) { return region === 'seoul' || region === 'capitalOver'; }
  function isDagaguLike(type) { return type === 'dagagu' || type === 'dandok' || type === 'dajung'; }

  /**
   * @param parsed  output of JG.parseRegistry()
   * @param deal    {market, deposit, priorDeposits, region, housingType, age, tax, violation, stage, termYears}
   * @param clauseSummary {high, caution, safe, total}
   */
  function evaluate(parsed, deal, clauseSummary) {
    const market = Math.max(1, deal.market || 0);
    const deposit = Math.max(0, deal.deposit || 0);
    const seniorFromRegistry = parsed ? parsed.seniorClaims : 0;
    const priorDeposits = Math.max(0, deal.priorDeposits || 0);
    const senior = seniorFromRegistry + priorDeposits;
    const depositRatio = deposit / market;
    const seniorRatio = senior / market;
    const totalRatio = (senior + deposit) / market;

    const flags = (parsed && parsed.flags) || {};
    const transfers = parsed ? parsed.transfers : 0;
    const recentTransfer = !!(parsed && parsed.recentTransfer);
    const type = deal.housingType || 'dasedae';
    const age = Math.max(0, deal.age || 0);
    const highClauses = clauseSummary ? clauseSummary.high : 0;

    const factors = [];
    function add(key, delta, kind) {
      if (Math.abs(delta) < 1e-9) return;
      factors.push({ key, delta, kind: kind || 'risk' });
    }
    add('totalRatio', RISK.totalRatio.w * (totalRatio - RISK.totalRatio.center));
    add('seniorRatio', RISK.seniorRatio.w * seniorRatio);
    add('trust', flags.trust ? RISK.trust : 0);
    add('seizure', flags.seizure ? RISK.seizure : 0);
    add('leaseholdReg', flags.leaseholdReg ? RISK.leaseholdReg : 0);
    add('recentTransfer', recentTransfer ? RISK.recentTransfer : 0);
    if (transfers > 0) add('transfers', RISK.perExtraTransfer * Math.min(transfers, RISK.maxTransferTerm));
    add('housingType', RISK.types[type] || 0);
    if (age > RISK.ageOver.from) add('age', Math.min(RISK.ageOver.cap, (age - RISK.ageOver.from) * RISK.ageOver.per));
    add('tax', RISK.tax[deal.tax || 'unknown'] || 0);
    if (deal.violation === 'yes') add('violation', RISK.violation);
    if (isDagaguLike(type) && priorDeposits === 0) add('hiddenDeposits', RISK.hiddenDeposits);
    if (highClauses > 0) add('clauses', RISK.perHighClause * Math.min(highClauses, RISK.maxClauseTerm));

    const sumDelta = factors.reduce((a, f) => a + f.delta, 0);
    const z = RISK.base + sumDelta;
    const score = Math.min(99, Math.round(100 * sigmoid(z)));

    // Leave-one-factor-out attribution, in score points.
    const withPts = factors.map(f => {
      const zWithout = z - f.delta;
      const sWithout = Math.min(99, Math.round(100 * sigmoid(zWithout)));
      return Object.assign({}, f, { loo: score - sWithout });
    }).sort((a, b) => Math.abs(b.loo) - Math.abs(a.loo));

    // ---- HUG 전세보증금 반환보증 screening (2025-07 criteria) ----
    const capLimit = isCapital(deal.region) ? HUG_CAP_CAPITAL : HUG_CAP_OTHER;
    const seniorLimitRatio = isDagaguLike(type) ? 0.8 : 0.6;
    const hugItems = [
      { key: 'depositCap', status: deposit <= capLimit ? 'pass' : 'fail',
        detail: { limit: capLimit, actual: deposit } },
      { key: 'term', status: (deal.termYears || 2) >= 1 ? 'pass' : 'fail' },
      { key: 'total', status: (senior + deposit) <= market * 0.9 ? 'pass' : 'fail',
        detail: { lhs: senior + deposit, rhs: Math.round(market * 0.9) } },
      { key: 'senior', status: senior <= market * seniorLimitRatio ? 'pass' : 'fail',
        detail: { lhs: senior, rhs: Math.round(market * seniorLimitRatio), ratio: seniorLimitRatio } },
      { key: 'encumbrance', status: (!flags.seizure && !flags.leaseholdReg) ? 'pass' : 'fail' },
      { key: 'violation', status: deal.violation === 'no' ? 'pass' : (deal.violation === 'yes' ? 'fail' : 'unknown') },
      { key: 'delivery', status: deal.stage === 'moved' ? 'pass' : 'pending' },
      { key: 'broker', status: 'pending' },
      { key: 'deadline', status: 'info' },
    ];
    const anyFail = hugItems.some(i => i.status === 'fail');
    const anyUnknown = hugItems.some(i => i.status === 'unknown');
    const hugVerdict = anyFail ? 'ineligible' : (anyUnknown ? 'check' : 'eligible');

    // ---- 소액임차인 최우선변제 ----
    const reg = REGIONS[deal.region] || REGIONS.other;
    const priorityEligible = deposit > 0 && deposit <= reg.threshold;
    const priorityCap = priorityEligible ? Math.min(reg.cap, Math.round(market / 2)) : 0;

    // ---- stress test: forced-sale haircuts ----
    const haircuts = [0, 0.1, 0.2, 0.3, 0.4];
    const stress = haircuts.map(h => {
      const sale = Math.round(market * (1 - h));
      const afterSenior = Math.max(0, sale - senior);
      const recovered = Math.min(deposit, afterSenior);
      return {
        haircut: h, sale,
        recovered: Math.round(recovered),
        rate: deposit > 0 ? recovered / deposit : 0,
        shortfall: Math.max(0, deposit - recovered),
      };
    });

    // ---- plain-language warning flags ----
    const warnings = [];
    if (flags.trust) warnings.push('trust');
    if (flags.seizure) warnings.push('seizure');
    if (flags.leaseholdReg) warnings.push('leaseholdReg');
    if (recentTransfer) warnings.push('recentTransfer');
    if (transfers >= 3) warnings.push('manyTransfers');
    if (seniorRatio > 0.6) warnings.push('senior60');
    if (totalRatio > 0.9) warnings.push('total90');
    if (totalRatio > 1.0) warnings.push('total100');
    if (depositRatio > 0.9) warnings.push('depositHigh');
    if (isDagaguLike(type) && priorDeposits === 0) warnings.push('dagaguHidden');
    if (deal.tax === 'unknown') warnings.push('taxUnknown');
    if (deal.tax === 'yes') warnings.push('taxYes');
    if (deal.violation === 'yes') warnings.push('violation');
    if (deal.violation === 'unknown') warnings.push('violationUnknown');
    if (highClauses > 0) warnings.push('clausesHigh');

    return {
      market, deposit, senior, seniorFromRegistry, priorDeposits,
      depositRatio, seniorRatio, totalRatio,
      z, score, band: band(score),
      factors: withPts, base: RISK.base,
      hug: { verdict: hugVerdict, items: hugItems, capLimit, seniorLimitRatio },
      priority: { eligible: priorityEligible, cap: priorityCap, threshold: reg.threshold, regionCap: reg.cap, region: deal.region },
      stress, warnings,
      clauseSummary: clauseSummary || { high: 0, caution: 0, safe: 0, total: 0 },
    };
  }

  // ------------------------------------------------------ Korean won helpers
  const KO_DIGIT = { '영': 0, '일': 1, '이': 2, '삼': 3, '사': 4, '오': 5, '육': 6, '칠': 7, '팔': 8, '구': 9 };

  /** Parse "1억 4,500만원", "금일억팔천만원", "180,000,000원" into a number of won. */
  function parseKoreanAmount(s) {
    if (s == null) return 0;
    let t = String(s).replace(/\s+/g, '').replace(/금/g, '').replace(/원/g, '');
    if (!t) return 0;
    if (/^[0-9,.]+$/.test(t)) return Math.round(parseFloat(t.replace(/,/g, '')) || 0);
    let total = 0, num = null;
    let i = 0;
    const units = [['천만', 1e7], ['백만', 1e6], ['십만', 1e5], ['억', 1e8], ['만', 1e4], ['천', 1e3], ['백', 1e2], ['십', 10]];
    while (i < t.length) {
      let matched = false;
      for (const [u, v] of units) {
        if (t.startsWith(u, i)) {
          total += (num == null ? 1 : num) * v;
          num = null; i += u.length; matched = true; break;
        }
      }
      if (matched) continue;
      const ch = t[i];
      if (/[0-9]/.test(ch)) {
        let j = i;
        while (j < t.length && /[0-9,.]/.test(t[j])) j++;
        num = parseFloat(t.slice(i, j).replace(/,/g, '')) || 0;
        i = j; continue;
      }
      if (KO_DIGIT[ch] !== undefined) { num = KO_DIGIT[ch]; i++; continue; }
      i++;
    }
    if (num != null) total += num;
    return Math.round(total);
  }

  function formatWon(n) {
    n = Math.round(n || 0);
    const eok = Math.floor(n / 1e8);
    const man = Math.round((n % 1e8) / 1e4);
    if (eok > 0 && man > 0) return eok.toLocaleString('ko-KR') + '억 ' + man.toLocaleString('ko-KR') + '만원';
    if (eok > 0) return eok.toLocaleString('ko-KR') + '억원';
    if (man > 0) return man.toLocaleString('ko-KR') + '만원';
    return n.toLocaleString('ko-KR') + '원';
  }

  function formatWonEn(n) {
    n = Math.round(n || 0);
    if (n >= 1e8) {
      const eok = n / 1e8;
      return '₩' + (Math.round(eok * 100) / 100).toLocaleString('en-US') + ' hundred-million';
    }
    if (n >= 1e4) return '₩' + Math.round(n / 1e4).toLocaleString('en-US') + '0k';
    return '₩' + n.toLocaleString('en-US');
  }

  function pct(x, digits) {
    return (100 * (x || 0)).toFixed(digits == null ? 0 : digits) + '%';
  }

  global.JG = {
    fnv1a32, featureStrings, softmax, classifyClause,
    evaluate, band, sigmoid, parseKoreanAmount, formatWon, formatWonEn, pct,
    REGIONS, RISK, CATEGORY_KEYS, RISK_HIGH, RISK_CAUTION,
    HUG_CAP_CAPITAL, HUG_CAP_OTHER, isCapital, isDagaguLike,
  };
})(typeof window !== 'undefined' ? window : globalThis);
