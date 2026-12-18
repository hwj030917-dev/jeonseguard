/* JeonseGuard - Korean registry (등기사항전부증명서) reader.
 *
 * Deterministic information extraction over pasted registry text:
 *   - splits 표제부 / 갑구 / 을구
 *   - reads ownership history, trust ownership, seizures, mortgages, 전세권,
 *     임차권등기
 *   - normalises Korean amounts ("금일억팔천만원" / "180,000,000원")
 * Every extraction keeps the raw line it came from, so the UI can show evidence.
 */
(function (global) {
  'use strict';

  const DATE_RE = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/;
  const DATE_NO_RE = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(?:제\s*)?(\d+)\s*호/;

  function toDate(o) { return o ? new Date(o.y, o.m - 1, o.d) : null; }

  function splitSections(text) {
    const re = /\[\s*(표\s*제\s*부|갑\s*구|을\s*구|기\s*타(?:\s*구)?)\s*\]/g;
    const marks = [];
    let m;
    while ((m = re.exec(text))) {
      let name = m[1].replace(/\s/g, '');
      if (name.indexOf('표') === 0) name = 'title';
      else if (name === '갑구') name = 'gap';
      else if (name === '을구') name = 'eul';
      else name = 'etc';
      marks.push({ name, start: m.index, bodyStart: m.index + m[0].length });
    }
    const out = [];
    for (let i = 0; i < marks.length; i++) {
      const end = i + 1 < marks.length ? marks[i + 1].start : text.length;
      out.push({ name: marks[i].name, body: text.slice(marks[i].bodyStart, end) });
    }
    if (!out.length) out.push({ name: 'unknown', body: text });
    return out;
  }

  function splitRecords(body) {
    const lines = body.split(/\n/);
    const records = [];
    let cur = null;
    for (const rawLine of lines) {
      const line = rawLine.replace(/\t/g, '  ').trim();
      if (!line) continue;
      const hasNo = DATE_NO_RE.test(line);
      const dateAtStart = /^(?:[0-9]{1,3}[\s\.\)]+)?(?:접\s*수\s*)?[0-9]{4}\s*년/.test(line);
      if (hasNo || dateAtStart) {
        if (cur) records.push(cur);
        const dm = line.match(DATE_NO_RE) || line.match(DATE_RE);
        cur = { date: dm ? { y: +dm[1], m: +dm[2], d: +dm[3] } : null, lines: [line] };
      } else if (cur) {
        cur.lines.push(line);
      }
    }
    if (cur) records.push(cur);
    return records;
  }

  function parseTitle(body) {
    const lines = body.replace(/\t/g, '  ').split(/\n/).map(s => s.trim()).filter(Boolean);
    function grab(re) {
      for (const ln of lines) {
        const m = ln.match(re);
        if (m && m[1]) return m[1].trim().replace(/\s{2,}.*$/, '');
      }
      return '';
    }
    const address = grab(/소재지\s*[:：]?\s*(.+)$/) || grab(/((?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|경상남도|경상북도|전라남도|전라북도|충청남도|충청북도)[^\s].*?(?:\d|로|길|동|읍|면).*)$/);
    const building = grab(/건물명\s*[:：]?\s*(.+)$/) || grab(/건물의 명칭\s*[:：]?\s*(.+)$/);
    const structure = grab(/건물의 구조\s*[:：]?\s*(.+)$/);
    const area = grab(/면적\s*[:：]?\s*(.+)$/);
    const dm = body.match(DATE_RE);
    return { address, building, structure, area, date: dm ? { y: +dm[1], m: +dm[2], d: +dm[3] } : null };
  }

  /** Grab the money expression that follows a label ("채권최고액 금일억팔천만원"). */
  function extractAmount(text, labelRe) {
    if (labelRe) {
      const re = new RegExp(labelRe.source + '\\s*[:：]?\\s*([^원]{1,30}?원)');
      const m = text.match(re);
      if (m) {
        const v = global.JG.parseKoreanAmount(m[1]);
        if (v > 0) return v;
      }
    }
    const m2 = text.match(/([0-9][0-9,]{3,})\s*원/);
    if (m2) return global.JG.parseKoreanAmount(m2[1]);
    const m3 = text.match(/(?:금\s*)([일이삼사오육칠팔구십백천만억]{2,})\s*원/);
    if (m3) return global.JG.parseKoreanAmount(m3[1]);
    return 0;
  }

  function extractParty(text, labelRe) {
    const m = text.match(new RegExp(labelRe.source + '\\s*[:：]?\\s*([^\\s]{2,20})'));
    return m ? m[1] : '';
  }

  function parseRegistry(input) {
    const raw = (input || '').replace(/\r/g, '\n').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '');
    const res = {
      ok: false, empty: raw.trim().length < 10,
      title: { address: '', building: '', structure: '', area: '', date: null },
      ownershipEvents: [], mortgages: [], jeonseRights: [], cancels: [],
      entries: [], flags: { trust: false, seizure: false, seizureKinds: [], leaseholdReg: false },
      seniorClaims: 0, transfers: 0, recentTransfer: false, lastTransferDate: null,
      warnings: [],
    };
    if (res.empty) return res;

    const sections = splitSections(raw);
    let recordCount = 0;

    for (const sec of sections) {
      if (sec.name === 'title') { res.title = parseTitle(sec.body); continue; }
      if (sec.name === 'etc') continue;
      const records = splitRecords(sec.body);
      const inGap = sec.name === 'gap';
      const inEul = sec.name === 'eul';
      for (const rec of records) {
        const t = rec.lines.join(' ').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        recordCount++;
        const cancel = /말소/.test(t);
        const dt = rec.date;
        const entry = { section: sec.name, date: dt, cancel, kinds: [], amount: 0, raw: t.slice(0, 400) };

        // ---------- ownership (갑구) ----------
        const qualifiesAsGap = inGap || sec.name === 'unknown';
        if (qualifiesAsGap && !cancel && !/근저당권|전세권|임차권등기/.test(t)) {
          if (/소유권보존/.test(t)) {
            res.ownershipEvents.push({ date: dt, cause: 'preserve', raw: t.slice(0, 300) });
            entry.kinds.push('ownership');
          } else if (/소유권이전|소유권\s*이전/.test(t)) {
            let cause = 'transfer';
            if (/신탁/.test(t)) cause = 'trust';
            else if (/매매/.test(t)) cause = 'sale';
            else if (/상속/.test(t)) cause = 'inherit';
            else if (/증여/.test(t)) cause = 'gift';
            else if (/경락|매각/.test(t)) cause = 'auction';
            res.ownershipEvents.push({ date: dt, cause, raw: t.slice(0, 300) });
            entry.kinds.push('ownership');
            if (cause === 'trust') res.flags.trust = true;
          } else if (/신탁/.test(t) && /(신탁회사|신탁\(주\)|신탁㈜|㈜.*신탁|신탁주식회사)/.test(t)) {
            res.flags.trust = true;
            entry.kinds.push('trust');
          }
        }

        // ---------- encumbrances in 갑구 ----------
        if (!cancel) {
          if (/가압류/.test(t)) { res.flags.seizure = true; addKind(res.flags.seizureKinds, '가압류'); entry.kinds.push('provisionalSeizure'); }
          else if (/압류/.test(t)) { res.flags.seizure = true; addKind(res.flags.seizureKinds, '압류'); entry.kinds.push('seizure'); }
          if (/경매개시결정|임의경매|강제경매/.test(t)) { res.flags.seizure = true; addKind(res.flags.seizureKinds, '경매개시결정'); entry.kinds.push('auction'); }
          if (/가처분/.test(t)) { res.flags.seizure = true; addKind(res.flags.seizureKinds, '가처분'); entry.kinds.push('injunction'); }
          if (/가등기/.test(t)) { res.flags.seizure = true; addKind(res.flags.seizureKinds, '가등기'); entry.kinds.push('provisionalReg'); }
        }

        // ---------- mortgages / 전세권 (을구 or unknown) ----------
        const qualifiesAsEul = inEul || sec.name === 'unknown';
        if (qualifiesAsEul && /근저당권|저당권/.test(t)) {
          const amount = extractAmount(t, /채권최고액/);
          entry.amount = amount;
          const isTransferOnly = /근저당권이전|저당권이전/.test(t) && !/설정/.test(t);
          if (cancel) {
            res.cancels.push({ date: dt, kind: 'mortgage', amount, raw: t.slice(0, 300) });
            entry.kinds.push('mortgageCancel');
          } else if (isTransferOnly) {
            entry.kinds.push('mortgageTransfer');
            res.mortgages.push({ date: dt, amount: 0, transferOnly: true, creditor: extractParty(t, /근저당권자|채권자/), raw: t.slice(0, 300) });
          } else {
            const creditor = extractParty(t, /근저당권자/);
            res.mortgages.push({ date: dt, amount, creditor, raw: t.slice(0, 300) });
            entry.kinds.push('mortgage');
          }
        } else if (qualifiesAsEul && /전세권/.test(t)) {
          const amount = extractAmount(t, /전세금|보증금/);
          entry.amount = amount;
          if (cancel) {
            res.cancels.push({ date: dt, kind: 'jeonseRight', amount, raw: t.slice(0, 300) });
            entry.kinds.push('jeonseCancel');
          } else {
            const holder = extractParty(t, /전세권자/);
            res.jeonseRights.push({ date: dt, amount, holder, raw: t.slice(0, 300) });
            entry.kinds.push('jeonseRight');
          }
        }

        // ---------- 임차권등기 ----------
        if (/임차권등기/.test(t)) {
          if (!cancel) { res.flags.leaseholdReg = true; entry.kinds.push('leaseholdReg'); }
          else entry.kinds.push('leaseholdRegCancel');
        }

        if (entry.kinds.some(k => k !== 'ownership' && k !== 'trust')) res.entries.push(entry);
      }
    }

    // ---------- derived ----------
    const activeMortgages = res.mortgages.filter(m => !m.transferOnly);
    res.seniorClaims = activeMortgages.reduce((a, m) => a + (m.amount || 0), 0)
      + res.jeonseRights.reduce((a, j) => a + (j.amount || 0), 0);

    const transfers = res.ownershipEvents.filter(e => e.cause !== 'preserve');
    res.transfers = transfers.length;
    if (transfers.length) {
      const last = transfers[transfers.length - 1].date;
      const ld = toDate(last);
      res.lastTransferDate = ld ? ld.toISOString().slice(0, 10) : null;
      if (ld) {
        const days = (Date.now() - ld.getTime()) / 86400000;
        res.recentTransfer = days >= 0 && days <= 365;
      }
    }

    res.ok = recordCount > 0;
    if (!res.ok) res.warnings.push('noRecords');
    else {
      if (!res.title.address) res.warnings.push('noAddress');
      if (!res.ownershipEvents.length) res.warnings.push('noOwnership');
    }
    return res;
  }

  function addKind(arr, k) { if (arr.indexOf(k) < 0) arr.push(k); }

  global.JG = global.JG || {};
  global.JG.parseRegistry = parseRegistry;
  global.JG.registryInternals = { splitSections, splitRecords, parseTitle, extractAmount };
})(typeof window !== 'undefined' ? window : globalThis);
