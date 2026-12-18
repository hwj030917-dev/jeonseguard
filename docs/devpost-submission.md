# Devpost submission — JeonseGuard

> **Submitted — 2026-12-18 23:09 KST.** Devpost showed "Project submitted!" and the public page is live at
> https://devpost.com/software/jeonseguard-read-the-building-s-debt-first (editable until 2026-12-27 17:00 KST).
> 
> - Live app: https://hwj030917-dev.github.io/jeonseguard/ (GitHub Pages, HTTP 200)
> - Repository: https://github.com/hwj030917-dev/jeonseguard (public, `main`, commits `8c51165` → `a97c418`)
> - Gallery: 9 images uploaded (01-hero … 08-mobile-hero, architecture); thumbnail uploaded from `docs/thumbnail.png`
> - Built with (as shown on Devpost): css, github, housing, html, javascript, machine-learning, natural-language-processing, numpy, on-device-ai, playwright, privacy, python, social-good, static-site
> - Try it out: live app + GitHub Repo; contribution note: "Solo entry — concept, Korean clause corpus, model, code, design, docs and tests."

**Hackathon:** AI for Humanity (Global Innovation League) — https://ai-for-humanity.devpost.com/
**Deadline:** 2026-12-27 17:00 KST (2026-12-27 00:00 PST)
**Track:** AI for Social Good
**Team:** solo — Wonjun Hwang (황원준), Gyeongsang National University (student)

**Links**

- Live app: `https://hwj030917-dev.github.io/jeonseguard/`
- Source: `https://github.com/hwj030917-dev/jeonseguard`
- Screenshots / thumbnail in `docs/` (list at the end)
- Video: **none** (optional for this hackathon; the live app + 9 screenshots + architecture diagram are the visual demonstration)

---

## Project name

> JeonseGuard — read the building's debt before you sign the lease

## Elevator pitch (≤ 200 chars)

> Paste a Korean property registry certificate and lease clauses. On-device AI shows how much of your jeonse deposit is really protected — and what happens if the house is sold at auction.

## Built with (tags)

`html` `css` `javascript` `machine-learning` `logistic-regression` `nlp` `korean` `on-device-ai` `privacy` `housing` `social-good` `python` `numpy` `playwright` `static-site` `github-pages`

## "Try it out" links

- Live demo: `https://hwj030917-dev.github.io/jeonseguard/`
- Source code: `https://github.com/hwj030917-dev/jeonseguard`

---

# About the project

## Inspiration

Korea's jeonse system asks a tenant to hand over their entire savings — often ₩100–200 million for someone in their twenties — with nothing but a line on a registry certificate and a move-in date as security. When the house is already mortgaged beyond its value (a "hollow deposit", 깡통전세), the tenant finds out at auction.

The Ministry of Land, Infrastructure and Transport has recognised **42,511** jeonse-fraud victims cumulatively (9 Dec 2026); **75.1%** are in their 20s–30s, **97.5%** had deposits of ₩300M or less, and among auctioned cases the average deposit was ₩130M with only about ₩60M recovered — roughly **₩70M never came back** (MOLIT survey to the National Assembly, 26 Jun 2025). Two of the fraud types — excessive senior mortgages (43%) and trust fraud / unauthorised contracts (5%) — are written in documents that ordinary renters cannot read in time: the registry certificate and the contract's special clauses.

I am a 23-year-old university student in Jinju, the exact demographic that gets hit. Existing calculators check one number. Nobody reads the registry, the fine print and the "what if it sells 20% lower?" question together.

## What it does

**JeonseGuard** is a single static web page (Korean / English) that screens a lease in four steps, completely on-device:

1. **Registry reader** — paste the text of a registry certificate (등기사항전부증명서). A tolerant parser splits 표제부 / 갑구 / 을구 and extracts the ownership timeline, mortgages (채권최고액), prior 전세권, trust ownership, seizures and leasehold registrations. Korean legal amounts (`금일억팔천만원`) are normalised to won, and every value keeps its source line.
2. **Deal conditions** — market value, deposit, region, housing type, building age, prior tenants' deposits, tax-arrears and illegal-building status, lease stage. Live ratio chips.
3. **AI clause review** — paste the special clauses (특약사항). A learned classifier labels each sentence as safe or one of **10 risk types** (conditional refund, waiving registration rights, mortgage consent, owner-change disclaimer, unilateral exit, excess penalty, repair shifting, blanket waiver, agent/third-party account, tax/auction waiver), with a probability, the words that drove the decision, why it matters, what to ask for instead, and the statutory basis.
4. **The report** — a risk score 0–99 with a band; KPI cards (deposit ratio, senior-claim ratio, total-debt ratio, recovery at −20%); the exact log-odds contribution of every factor; a 9-item **HUG deposit-return guarantee** eligibility checklist (2025-07 criteria); small-tenant priority repayment; a **forced-sale stress test** (−10/−20/−30/−40%); warnings; a 10-point action checklist; printable report and official source links.

Three synthetic demo cases load in one click: a safe new low-rise (score 12), a suspected hollow-deposit villa (score 99), and a trust-owned officetel with a provisional seizure and a prior leasehold registration (score 99).

**Impact:** a renter can walk into a brokerage with three concrete things — the clause to strike, the registry re-check to demand on balance day, and the HUG application window — instead of hoping. Because it runs offline in the browser, it also works for community centres, student housing offices and Legal Aid volunteers who cannot upload private documents to a cloud service.

## How we built it

- **No framework, no backend, no API key, no network calls after load.** Vanilla HTML/CSS/JS; the model weights (289 KB) ship as a JavaScript file. Works on GitHub Pages and in airplane mode.
- **Clause classifier from scratch.** Multinomial logistic regression over FNV-1a-hashed Korean word unigrams + character 2-grams (4,096 buckets), trained with class-balanced Adam + L2 by a NumPy script (`tools/train.py`). Same hash function in Python and JS, so inference is one sparse dot product per class.
- **Synthetic corpus written for this project:** 1,373 Korean clauses in 268 template families (980 risky across R1–R10 + 393 safe), authored from the language of the Housing Lease Protection Act, HUG terms and the MOLIT fraud-type analysis. Synonym and colloquial variants stay inside their template family.
- **Honest evaluation:** 5-fold **grouped** cross-validation by template family + a separately written 28-sentence colloquial probe set. Risky-vs-safe precision/recall/F1 = **0.843 / 0.800 / 0.821**; exact 11-class accuracy 0.640; macro-F1 0.656; probe 23/28 exact (24/28 risky-vs-safe).
- **Transparent risk engine:** `z = −2.6 + Σ wᵢxᵢ`, score = logistic(z) mapped to 0–99. Every coefficient is documented in the model card and shown in the UI as a log-odds bar — the terms *are* the score.
- **Deterministic registry information extraction** in `src/registry.js`: section splitter, record boundary detection, Korean amount parser, right classifier; evidence lines are shown in the UI.
- **Tests:** Playwright walks all three cases, the English toggle, reset, Korean-unit amount input and a 390 px mobile viewport; it fails on console errors, `NaN`/`undefined`, horizontal overflow and any request outside localhost (0 external requests observed).
- **Sources:** MOLIT victim statistics (2025 survey, Dec 2026 count), HUG product guide & Q&A (2025-07-21), Housing Lease Protection Act arts. 3, 3-2, 3-3, 3-7, 4, 6, 6-3, 7, 8 and Enforcement Decree arts. 10–11, National Tax Basic Act art. 35, Local Tax Basic Act art. 71, Civil Act arts. 398(2) and 623, Legal Aid Corporation auction-depreciation guidance.

## Challenges we ran into

- **Generalising across wording, not templates.** The first corpus (276 clauses, 9 families per class) scored only 0.45 grouped-CV accuracy and collapsed on colloquial probes. More template families, colloquial sentences, synonyms, class balancing and word+char n-grams lifted risky/safe F1 from 0.60 to 0.82. Keeping paraphrase variants inside one group prevented a fake CV score.
- **Reading legal Korean without OCR.** Registry text copied from the internet registry has irregular layout and amounts in Korean words (`금일억팔천만원`). A tolerant section/record parser plus a Korean numeral parser was verifiable without labelled training data.
- **Attribution when the score saturates.** Leave-one-out in probability points reads "0" near 99, so the factor chart shows the actual log-odds contributions instead.
- **Not overstating certainty.** A score of 99 must not read like a court ruling: every screen says "screening aid, not legal advice", the HUG verdict defers to HUG's own review, and the report warns when the registry is missing or unparseable.

## Accomplishments that we're proud of

- A **real learned NLP model** (not a keyword list) that runs in a browser tab with zero network and explains itself word by word.
- The **counterfactual**: "if this house sells 20% lower, you recover 0% of your deposit" turns a legal abstraction into a number a 23-year-old can act on.
- **End-to-end honesty**: synthetic corpus disclosed everywhere, grouped CV, 5 documented probe misses, a transparent hand-specified risk model, and a test that enforces zero external requests.
- **Bilingual (KO/EN)** UI, accessible form labels, reduced-motion support and print-to-PDF report.

## What we learned

- Small NLP models get artificially good when paraphrases leak across a random split; **grouped splits by template family** are the honest metric.
- For legal or financial risk, a documented hand-specified scoring model is more defensible than pretending a small model learned it; keeping the learned classifier separate from the transparent arithmetic made both easier to explain.
- Great UX for this problem is not a percentage — it is the sentence to strike, the checklist item for balance day, and the number for the worst case.

## What's next for JeonseGuard

- Real-contract evaluation with an anonymised corpus reviewed by a housing lawyer or the Legal Aid Corporation.
- PDF upload + OCR for registry certificates and contracts; building-register parsing.
- Optional consent-based lookups (KB/REB market price, building register, HUG pre-check) that stay client-side or user-keyed.
- Whole-building support: 전입세대 열람 record and 5-year fixed-date history for multi-household buildings.
- An outcome feedback loop (with explicit consent, no personal data) to calibrate the risk weights against real disputes.

## Responsible AI considerations

- **Limitations:** the clause corpus is synthetic and Korean-only; risky/safe recall is ~80% and categorical accuracy on risky clauses ~65% (weakest for owner-change vs. unilateral-exit wording). Registry input must be pasted text (no OCR). The stress test ignores priority repayment, tax arrears, distribution costs and other tenants' ranks. HUG criteria are dated (2025-07-21) and can change.
- **Bias:** the corpus reflects statutory Korean wording and MOLIT-reported fraud patterns around Korea's multi-unit rental market. Regional and housing-type differences are explicit coefficients, not learned priors, so they can be audited. Colloquial and dialect phrasing is under-represented (documented false positive and misses in the model card).
- **Privacy:** no account, no analytics, no network requests after load; inputs live only in page memory and disappear on reload. Only the UI language is persisted.
- **Ethics / legal boundary:** the tool is an educational screening aid, not legal or investment advice, and tells users to confirm with a licensed broker, a lawyer, Legal Aid (132), the Housing Lease Dispute Mediation Committee or HUG.
- **Generative AI disclosure:** built by a solo student with an AI assistant (Pickle, based on Claude) under his direction — code, corpus text, docs and tests were drafted with it; all statistics and statutory citations were verified against the linked public sources. No other contributors or third-party assets.

---

## Custom-form answers (if the Devpost form asks separately)

### Project Description (problem, solution, impact)
> Korean jeonse renters — 75% of fraud victims are in their 20s–30s — hand over ₩100–300M for two years with little more than a registry entry as security. JeonseGuard lets them paste the registry certificate and the contract's special clauses and, entirely in the browser, get: extracted senior claims and red flags (mortgages, trust ownership, seizures, recent sales), an AI clause review that names the risk and suggests replacement wording, a 0–99 risk score with its exact log-odds terms, HUG guarantee eligibility, small-tenant priority repayment, and a forced-sale recovery stress test — plus a checklist for balance day and move-in. Impact: the renter arrives at the brokerage knowing what to strike and what to check, without sending private documents to any server.

### Technical Explanation
> Two on-device AI components in vanilla JavaScript. (1) A multinomial logistic-regression classifier over FNV-1a-hashed Korean word unigrams + character 2-grams (4,096 buckets, 11 classes: safe + R1–R10), trained from scratch in NumPy (class-balanced Adam, L2 3e-4, 700 iterations) on a 1,373-clause, 268-family corpus written for this project; evaluated with 5-fold grouped CV (risky/safe F1 0.821, macro-F1 0.656, exact accuracy 0.640) and 28 unseen colloquial probes (23/28). (2) A transparent additive log-odds risk model with published coefficients anchored to HUG thresholds, plus deterministic registry information extraction (Korean amount normalisation, ownership timeline, mortgages, 전세권, trust, seizures, leasehold registration) and rule-based HUG / 최우선변제 / stress-test calculators. No backend: weights ship as a 289 KB JS file; Playwright tests enforce 0 external requests.

### Visual Demonstration
> Live prototype (all four steps, 3 one-click cases): https://hwj030917-dev.github.io/jeonseguard/ · Screenshots 01–09 in `docs/` (hero, registry parse, clause review, risky report, safe report, trust case, English report, mobile) · Architecture diagram `docs/architecture.png`.

### Project Link
> Live app https://hwj030917-dev.github.io/jeonseguard/ · Repository https://github.com/hwj030917-dev/jeonseguard

### Development Process (challenges, accomplishments, lessons, future)
> Challenges: generalising the classifier across wording (first corpus scored 0.45 grouped-CV accuracy; expanding families, colloquial phrasing, synonym variants, class balancing and word+char n-grams lifted risky/safe F1 0.60 → 0.82); parsing irregular registry text and Korean legal amounts; keeping attribution honest when the score saturates. Accomplishments: a self-explaining learned NLP model in a static page, a forced-sale counterfactual, documented limitations, and a test suite that proves offline operation. Lessons: grouped splits are essential for honest evaluation of small NLP models; a documented transparent scoring model beats pretending a tiny model learned legal risk. Next: real-contract evaluation with a lawyer, PDF/OCR input, consent-based price/registry lookups, whole-building 전입세대 parsing, and outcome-calibrated weights.

---

## Screenshots to upload (in this order)

| # | File | What it shows |
|---|---|---|
| thumbnail | `docs/thumbnail.png` | 1200×800 (3:2) title card |
| 1 | `docs/01-hero.png` | Hero, problem stats, three one-click cases |
| 2 | `docs/02-registry-risky.png` | Registry paste + extracted ownership, mortgages, senior sum |
| 3 | `docs/03-clauses-risky.png` | AI clause cards: risk type, highlighted evidence words, why / fix / basis |
| 4 | `docs/04-report-risky.png` | Risky report: score 99, KPIs, log-odds factor bars |
| 5 | `docs/05-report-safe.png` | Safe case: score 12, low band, HUG eligible |
| 6 | `docs/06-registry-trust.png` | Trust + provisional seizure + leasehold registration case |
| 7 | `docs/07-report-en.png` | English UI — HUG checklist, priority repayment, warnings |
| 8 | `docs/architecture.png` | System + offline training pipeline diagram |
| 9 | `docs/08-mobile-hero.png` · `docs/09-mobile-report.png` | Mobile layout (390 px) |

## Notes for whoever submits

1. Repo: `https://github.com/hwj030917-dev/jeonseguard` (public, `main` branch, GitHub Pages from root).
2. Devpost login is the saved `hwj030917` session (Google `hwj030917@gmail.com`). The page shows **Join hackathon** → then **Create project**; earlier Devpost submissions hit a reCAPTCHA image challenge at "Create project", which needs the user's live browser handover.
3. Fields: use the title, pitch, tags, About-the-project markdown and custom answers above. Upload `docs/thumbnail.png` as the thumbnail and screenshots 01–09 in the gallery.
4. Track / category: **AI for Social Good**. No video is attached (optional for this hackathon).
