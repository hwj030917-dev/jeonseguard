# JeonseGuard

**Before you sign the lease, read the building's debt.**

JeonseGuard is an on-device AI that screens a Korean *jeonse* (전세) lease before the deposit moves. Paste the property registry certificate and the contract's special clauses, enter the price and deposit, and it shows — in numbers you can argue with — how much of your deposit is actually protected, whether HUG's deposit-return guarantee would cover you, and what happens if the house goes to auction.

Built for **[AI for Humanity](https://ai-for-humanity.devpost.com/)** (Global Innovation League, 2026) — **AI for Social Good** track. Solo entry: Wonjun Hwang (황원준), Gyeongsang National University.

- **Live app:** https://hwj030917-dev.github.io/jeonseguard/
- **Devpost submission:** https://devpost.com/software/jeonseguard-read-the-building-s-debt-first
- **Repository:** https://github.com/hwj030917-dev/jeonseguard
- **Thumbnail:** [`docs/thumbnail.png`](docs/thumbnail.png) · **Architecture:** [`docs/architecture.png`](docs/architecture.png)
- **Model card:** [`docs/model-card.md`](docs/model-card.md)

![JeonseGuard](docs/thumbnail.png)

No install, no account, no server, no API key: one static page, 289 KB of model weights, and **zero network requests after load**.

---

## The problem

Korea's jeonse system hands a tenant's entire savings to a landlord for two years with nothing but a registration entry and a move-in date as security. When the house is already mortgaged beyond its value — a "hollow deposit" (깡통전세) — the tenant finds out at auction.

The numbers are not marginal:

| Fact | Value | Source |
|---|---|---|
| Cumulative victims recognised under the Jeonse Fraud Victim Act (since Jun 2023) | **42,511** decisions (as of 9 Dec 2026) | MOLIT press release, 9 Dec 2026 ([korea.kr](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156792891)) |
| Victims in their 20s–30s | **75.1%** (30s 49.3%, 20s 25.8%) | MOLIT survey reported to the National Assembly, 26 Jun 2025 ([korea.kr](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156712956)) |
| Deposits of 300 million won or less | **97.46%** (100–200M 42.3%, ≤100M 41.9%) | same |
| Average deposit vs. amount recovered through auction distribution (6,130 closed cases) | **₩130M vs ~₩60M (46.7%)** → ~₩70M never returned | same |
| Fraud types | leveraged gap-buying 48%, excessive senior mortgages 43%, **trust fraud / unauthorised contracts 5%**, contractual deception 3.9%, exploiting the day-long gap before opposition takes effect 0.1% | same |

Two structural details make this a *document literacy* problem as much as a money problem:

1. **The information is scattered across three documents ordinary people cannot read quickly** — the registry certificate (등기사항전부증명서: 갑구/을구, mortgages stated as "채권최고액 금일억팔천만원"), the building register (건축물대장), and the contract's special clauses (특약사항) written by the broker or landlord.
2. **The safety nets exist but are full of thresholds** — the HUG deposit-return guarantee (deposit cap, 90% / 60% ratios, encumbrances, ½-term application window), small-tenant priority repayment (지역별 최우선변제), fixed-date registration. Miss one and the deposit is uninsured.

An existing app or calculator checks one number. Nobody reads the registry **and** the fine print **and** runs the counterfactual ("what if the house sells 20% lower?").

## What JeonseGuard does

One scrolling page, four steps, bilingual (한국어 / English), works offline.

### 01 — Registry reader
Paste the text of a registry certificate (copied from 인터넷등기소). A tolerant parser splits 표제부 / 갑구 / 을구 and extracts:

- address, building name, structure, area
- ownership timeline (preserve, sale, trust, inheritance …) and **number of transfers**, flagging a transfer within the last 12 months
- **mortgages** (채권최고액) and prior **전세권** deposits → the senior-claim sum, in won, parsed from Korean legal amounts (`금일억팔천만원` → ₩180,000,000) as well as digit form
- **trust ownership**, seizures (압류·가압류·경매개시결정·가처분·가등기) and **leasehold registrations** (임차권등기)
- every extraction keeps its **source line** (open "원문 보기" to see it)

### 02 — Deal conditions
Market value, deposit, region, housing type, building age, prior tenants' deposits, landlord tax-arrears status, illegal-building status, stage (before signing / balance pending / moved in), lease term. Amounts accept `210000000` or `2억 1000만`. Live chips show 전세가율, 선순위채권 비율 and 총부채 비율.

### 03 — AI clause review
Paste the special clauses. Each sentence is classified into **safe or one of 10 risk types**, with:

- a **risk probability** (threshold: ≥65% "위험", ≥35% "주의"),
- the **words that drove the decision** (token-level weight evidence, highlighted in the clause),
- a plain-language **why it matters**, **what to ask for instead**, and the **statutory basis**.

| Code | Risk type | Example trigger |
|---|---|---|
| R1 | Conditional refund | "refund once a new tenant moves in" |
| R2 | Waiving registration rights | "tenant will not file a move-in report / fixed date" |
| R3 | Mortgage consent | "landlord may create a mortgage without consent or notice" |
| R4 | Owner-change disclaimer | "if sold, the landlord is not responsible for the deposit" |
| R5 | Unilateral exit | "landlord may terminate at will and the tenant leaves immediately" |
| R6 | Excess penalty / forfeiture | "early exit forfeits the whole deposit", "one late month → 50% penalty" |
| R7 | Repair cost shifting | "all repairs and restoration at the tenant's cost" |
| R8 | Blanket rights waiver | "tenant waives all claims, suits and mediation" |
| R9 | Agent / third-party account | "pay the deposit into the agent's / spouse's account" |
| R10 | Tax & auction waiver | "tax arrears rank first and the tenant will not object" |

### 04 — The full report
- **Overall risk score 0–99** with a band (낮음 / 주의 / 위험 / 매우 위험) and a one-line verdict.
- **KPI cards**: deposit ratio, senior-claim ratio, total-debt ratio, recovery rate if the market falls 20%.
- **"What built the score"**: every factor's log-odds contribution as a diverging bar — the terms *are* the score, not a post-hoc explanation.
- **HUG deposit-return guarantee screening** (9 checklist items, 2025-07 criteria) with pass / fail / check / to-do per item.
- **Small-tenant priority repayment** (최우선변제) for the chosen region.
- **Stress test**: if the house sells at 0 / −10 / −20 / −30 / −40% of market value, how much of the deposit comes back after senior claims.
- **Warning signals**, **clause summary**, a **10-point action checklist** (before signing → balance day → move-in → expiry), printable report / PDF, and official-source links.

Three synthetic demo cases load in one click: a safe new low-rise (score 12), a suspected hollow-deposit villa (score 99, two mortgages totalling ₩210M, sold 9 months ago), and a trust-owned officetel with a provisional seizure and a prior tenant's leasehold registration (score 99).

![Report](docs/04-report-risky.png)

## The AI, precisely

### 1. Clause risk classifier — learned, from scratch, in your browser

- **Model:** multinomial logistic regression (softmax over 11 classes), implemented from scratch in NumPy for training and in ~60 lines of vanilla JS for inference.
- **Features:** Korean word unigrams + character 2-grams over the space-stripped text, hashed with **FNV-1a 32-bit** into **4,096 buckets** (same hash in Python and JS; no vocabulary file ships).
- **Training:** class-balanced cross-entropy + L2 (λ = 3e-4), full-batch Adam, 700 iterations; hyper-parameters chosen by **5-fold grouped cross-validation by template family** (paraphrases of one template never straddle the split).
- **Corpus:** 1,373 Korean clauses in 268 template families (980 risky across R1–R10 + 393 safe), authored for this project from the language of the Housing Lease Protection Act, HUG product terms and the MOLIT fraud-type analysis. Colloquial and synonym variants ("임대인 → 집주인", "임차인 → 세입자", "보증금 → 전세금") stay inside their family. **It is a synthetic teaching corpus, not a sample of real contracts.**
- **Held-out results** (5-fold grouped CV):

  | Metric | Value |
  |---|---|
  | Risky vs. safe precision / recall / F1 | **0.843 / 0.800 / 0.821** |
  | Exact 11-class accuracy | 0.640 |
  | Macro-F1 | 0.656 |
  | Category accuracy on risky clauses | 0.645 |
  | 28 hand-written probes with unseen wording | 23/28 exact class · 24/28 risky-vs-safe |

  Strongest classes: R3 mortgage consent (F1 0.845), R6 excess penalty (0.836), R10 tax/auction (0.763). Weakest: R4 owner change (0.523) and R5 unilateral exit (0.529), which share vocabulary with each other and with safe clauses. Full per-class table, confusion matrix and top features: [`tools/metrics.json`](tools/metrics.json) and [`docs/model-card.md`](docs/model-card.md).

### 2. Risk engine — transparent additive log-odds

No magic, no black box. `z = −2.6 + Σ terms`, score `= round(100 · sigmoid(z))`, clamped to 99.

| Term | Weight |
|---|---|
| total debt ratio `(senior + deposit) / market` | `6.0 × (ratio − 0.75)` |
| senior claim ratio `senior / market` | `2.5 × ratio` |
| trust-company ownership | +1.5 |
| seizure / provisional seizure / auction / injunction / provisional registration | +1.6 |
| leasehold registration on file | +1.0 |
| ownership transfer within 12 months / each extra transfer (max 4) | +0.5 / +0.25 |
| housing type | 다가구 +0.8, 오피스텔 +0.4, 다세대·연립 +0.3, 단독·다중 +0.4, 아파트 0 |
| building age over 15 years | +0.03/yr, cap +1.0 |
| landlord tax arrears | yes +1.3, unknown +0.3 |
| illegal building | +0.7 |
| unverified prior deposits in a multi-household building | +0.4 |
| high-risk clauses found by the classifier | +0.3 each, cap +0.9 |

These coefficients are a **documented, hand-specified domain model** — individual victim records do not exist publicly, so we did not pretend to learn them. It is calibrated so that statutory thresholds (90% total, 60% senior, 100% hollow) land where the law puts them. The classifier is the learned component.

### 3. Deterministic information extraction

The registry parser is a transparent rule engine: section splitting, date/number record boundaries, Korean amount normalisation, keyword-based right classification. It reports what it found with the raw line attached, and the report warns (rather than silently assuming zero) when no registry was pasted or the text could not be parsed.

![Architecture](docs/architecture.png)

## How it was built

- **Vanilla JavaScript** — no framework, no bundler, no dependency. HTML5, CSS custom properties, one inline SVG gauge.
- **Python only for training** — NumPy from scratch (Adam, grouped CV, hashing), no scikit-learn.
- **Playwright** — `tools/check.py` drives the real page in headless Chromium through all three cases, the English toggle, reset, Korean-unit amount input and a 390 px mobile viewport, failing on any console error, `NaN`/`undefined` text, horizontal overflow, or **any request outside localhost** (the network assertion currently sees 0 external requests).
- **Reproducible docs assets** — `tools/make_thumbnail.py`, `tools/make_architecture.py`; screenshots regenerated by `python3 tools/check.py --stills`.
- **Official data & law used** (all credited in-app and below): MOLIT victim statistics (2025 survey and Dec 2026 cumulative count), HUG guarantee product criteria (2025-07-21 application), Housing Lease Protection Act arts. 3, 3-2, 3-3, 3-7, 4, 6, 6-3, 7, 8 and Enforcement Decree arts. 10–11, National Tax Basic Act art. 35, Local Tax Basic Act art. 71, Civil Act arts. 398(2), 623, Legal Aid Corporation guidance on auction depreciation.

### Run it locally

```bash
cd work/hackathons/jeonseguard        # or your clone of the repo
python3 -m http.server 8000           # any static server; file:// also works
# open http://localhost:8000/
```

### Run the tests

```bash
python3 tools/check.py            # 50+ assertions, exits non-zero on failure
python3 tools/check.py --stills   # also regenerates docs/*.png
```

### Retrain the clause model

```bash
cd tools
python3 corpus_build.py           # -> corpus.json
python3 train.py                  # -> metrics.json + src/model-weights.js
```

## Repository layout

```
index.html            the app shell
style.css             "forensic ledger" design system + print stylesheet
src/
  app.js              UI state, rendering, bilingual toggle, report copy/print
  model.js            FNV-1a hashing, clause inference, risk engine, HUG/stress/priority
  registry.js         registry text parser (sections, records, Korean amounts)
  model-weights.js    learned weights + bias (289 KB, generated)
  i18n.js             Korean / English strings + the R1–R10 explanations
  data.js             3 synthetic demo cases + official source links
tools/
  corpus_build.py     clause corpus (1,373 clauses)
  train.py            training, grouped CV, probe evaluation, weight export
  metrics.json        full evaluation report
  check.py            Playwright smoke test + screenshots
  make_thumbnail.py / make_architecture.py
docs/
  01-hero.png … 09-mobile-report.png, thumbnail.png, architecture.(svg|png)
  model-card.md       model card, limitations, responsible-AI notes
  devpost-submission.md  paste-ready Devpost copy
```

## Challenges

- **Making the classifier generalise across wording, not just templates.** The first corpus (276 clauses, 9 families per class) scored only 0.45 grouped-CV accuracy and collapsed on colloquial probes. Doubling families, adding colloquial sentences and synonym variants inside each family, class-balancing and using word unigrams + character 2-grams lifted risky/safe F1 from 0.60 to **0.82** and probe exact class to 23/28. Keeping variants inside their family was essential to avoid a fake CV score.
- **Reading legal Korean without OCR.** Registry text copied from the internet registry is irregular, names are masked, and amounts appear as `금일억팔천만원` or `180,000,000원`. Writing a tolerant section/record splitter and a Korean numeral parser (억/천만/백만/만…) was easier to verify than training a tagger on no labelled data.
- **Attribution that stays honest when the score saturates.** Leave-one-out in probability points collapses near 99 (everything reads "0 pts"), so the report shows the actual log-odds contributions instead.
- **Not overstating certainty.** A screening score that says 99 must not read like a court ruling. Every screen says "참고용 · 법률 자문 아님", the HUG verdict defers to HUG's own review, and the report warns when the registry was missing or unparseable.

## Lessons learned

- Small NLP models get artificially good if paraphrases leak across a random split; **grouped splits by template family** are the honest metric.
- A hand-specified scoring model with published coefficients is defensible for legal/financial risk; calling a hand-set score "AI" is not. Keeping the learned classifier separate from the transparent risk arithmetic made both easier to explain.
- The most *human* output is not the score but the counterfactual: "if this house sells 20% lower, you recover 0% of your deposit" is what makes someone renegotiate.

## What's next

- **Real-contract evaluation** with an anonymised corpus reviewed by a housing lawyer or the Legal Aid Corporation (the current corpus is synthetic).
- **PDF upload + OCR** for registry certificates and contracts (currently text paste), and a Vision model for building-register badges.
- **Live lookups** (with user consent) for market price (KB / REB), building register, and HUG eligibility pre-check — optional add-ons that would still run client-side or through a user-held key.
- **Multi-landlord / multi-household support**: parsing the whole 전입세대 열람 record and 5-year fixed-date history (required since Feb 2025 for multi-household HUG applications).
- **Outcome feedback loop** so the risk weights can be calibrated against real disputes, with explicit consent and no deposit of personal data.

## Responsible AI

- **Not legal advice.** Every result is a screening aid with statutory sources; the app directs users to a licensed broker, Legal Aid (132), the Housing Lease Dispute Mediation Committee and HUG.
- **Limitations.** The clause corpus is synthetic and Korean-only; classifier recall is ~80% (risky/safe) and categorical accuracy on risky clauses ~65%, weakest for owner-change vs. unilateral-exit wording. Registry text must be pasted; scanned PDFs are out of scope. The stress test ignores priority repayment, tax arrears, distribution costs and other tenants' ranks. HUG criteria change — the 2025-07-21 rules are cited with a date and a footnote.
- **Bias.** The corpus reflects statutory wording and MOLIT-reported fraud patterns, which centre on Korea's multi-unit rental market. Regional and housing-type differences are handled by explicit coefficients, not learned priors, so they can be audited.
- **Privacy.** No account, no analytics, no network requests after load; inputs live only in page memory and are gone on reload. Only the UI language preference is stored (localStorage).
- **Generative AI disclosure.** This project was built by a solo student with an AI assistant (Pickle, based on Claude) under his direction: the assistant drafted code, corpus text, documentation and tests. All design choices, legal references and claims were checked against the cited public sources; no other contributors or third-party assets were used.

## Official sources

- MOLIT, *전세사기피해자등 472건 추가 결정* (9 Dec 2026) — https://www.korea.kr/briefing/pressReleaseView.do?newsId=156792891
- MOLIT, *전세사기 실태조사 결과 국회 국토교통위 보고* (26 Jun 2025) — https://www.korea.kr/briefing/pressReleaseView.do?newsId=156712956
- HUG, *Jeonse Deposit Return Guarantee — product guide & Q&A* — https://www.khug.or.kr/khmb/m/hg/gg/relax/relaxsub3.jsp
- HUG, *전세보증금반환보증 가입 신청* — https://onestop.khug.or.kr/view/biz/apply/goods001
- Housing Lease Protection Act (주택임대차보호법, Act No. 19356, in force 19 Jul 2023) & Enforcement Decree arts. 10–11 — https://www.law.go.kr/lsInfoP.do?lsiSeq=249999
- Legal Aid Corporation, *주택·상가건물 임대차분쟁조정위원회 — 분쟁 예방 조치* — https://www.hldcc.or.kr/hp/li/dispPrevntManagtDetail.do
- Internet Registry (인터넷등기소) — https://www.iros.go.kr

## License

MIT — see [`LICENSE`](LICENSE).
