## Inspiration

Korea's *jeonse* system asks a tenant to hand over their entire savings — often ₩100–200 million for someone in their twenties — with nothing but a line on a registry certificate and a move-in date as security. When the house is already mortgaged beyond its value (a "hollow deposit", 깡통전세), the tenant finds out at auction.

The Ministry of Land, Infrastructure and Transport has recognised **42,511** jeonse-fraud victims cumulatively (9 Dec 2026). **75.1%** are in their 20s–30s, **97.5%** had deposits of ₩300M or less, and among auctioned cases the average deposit was ₩130M with only about ₩60M recovered — roughly **₩70M never came back** (MOLIT survey reported to the National Assembly, 26 Jun 2025). Two of the reported fraud types — excessive senior mortgages (43%) and trust fraud / unauthorised contracts (5%) — are written in documents ordinary renters cannot read in time: the registry certificate and the contract's special clauses.

I am a 23-year-old public administration student in Jinju, the exact demographic that gets hit. Existing calculators check one number. Nobody reads the registry, the fine print, and the "what if it sells 20% lower?" question together.

## What it does

**JeonseGuard** is a single static web page (Korean / English) that screens a lease in four steps, entirely on-device:

1. **Registry reader** — paste the text of a registry certificate (등기사항전부증명서). A tolerant parser splits 표제부 / 갑구 / 을구 and extracts the ownership timeline, mortgages (채권최고액), prior 전세권, trust ownership, seizures and leasehold registrations. Korean legal amounts (`금일억팔천만원`) are normalised to won, and every value keeps its source line.
2. **Deal conditions** — market value, deposit, region, housing type, building age, prior tenants' deposits, tax-arrears and illegal-building status, lease stage. Live ratio chips.
3. **AI clause review** — paste the special clauses (특약사항). A learned classifier labels each sentence as safe or one of **10 risk types** (conditional refund, waiving registration rights, mortgage consent, owner-change disclaimer, unilateral exit, excess penalty, repair shifting, blanket waiver, agent/third-party account, tax/auction waiver), with a probability, the words that drove the decision, why it matters, what to ask for instead, and the statutory basis.
4. **The report** — a risk score 0–99 with a band; KPI cards (deposit ratio, senior-claim ratio, total-debt ratio, recovery at −20%); the exact log-odds contribution of every factor; a 9-item **HUG deposit-return guarantee** eligibility checklist (2025-07 criteria); small-tenant priority repayment; a **forced-sale stress test** (−10/−20/−30/−40%); warnings; a 10-point action checklist; printable report and official source links.

Three synthetic demo cases load in one click: a safe new low-rise (score 12), a suspected hollow-deposit villa (score 99), and a trust-owned officetel with a provisional seizure and a prior leasehold registration (score 99).

**Impact:** a renter can walk into a brokerage with three concrete things — the clause to strike, the registry re-check to demand on balance day, and the HUG application window — instead of hoping. Because it runs offline in the browser, it also works for community centres, student housing offices and Legal Aid volunteers who cannot upload private documents to a cloud service.

## How we built it

- **No framework, no backend, no API key, no network calls after load.** Vanilla HTML/CSS/JS; the model weights (289 KB) ship as a JavaScript file. Works on GitHub Pages and in airplane mode.
- **Clause classifier from scratch.** Multinomial logistic regression over FNV-1a-hashed Korean word unigrams + character 2-grams (4,096 buckets), trained with class-balanced Adam + L2 by a NumPy script (`tools/train.py`). The same hash function runs in Python and JS, so inference is one sparse dot product per class.
- **Synthetic corpus written for this project:** 1,373 Korean clauses in 268 template families (980 risky across R1–R10 + 393 safe), authored from the language of the Housing Lease Protection Act, HUG terms and the MOLIT fraud-type analysis. Synonym and colloquial variants stay inside their template family.
- **Honest evaluation:** 5-fold **grouped** cross-validation by template family plus a separately written 28-sentence colloquial probe set. Risky-vs-safe precision/recall/F1 = **0.843 / 0.800 / 0.821**; exact 11-class accuracy 0.640; macro-F1 0.656; probe 23/28 exact (24/28 risky-vs-safe).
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
- **Bilingual (KO/EN)** UI, accessible form labels, reduced-motion support and a print-to-PDF report.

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
- **Bias:** the corpus reflects statutory Korean wording and MOLIT-reported fraud patterns around Korea's multi-unit rental market. Regional and housing-type differences are explicit coefficients, not learned priors, so they can be audited. Colloquial phrasing is under-represented (documented false positive and misses in the model card).
- **Privacy:** no account, no analytics, no network requests after load; inputs live only in page memory and disappear on reload. Only the UI language is persisted.
- **Ethics / legal boundary:** the tool is an educational screening aid, not legal or investment advice, and tells users to confirm with a licensed broker, a lawyer, Legal Aid (132), the Housing Lease Dispute Mediation Committee or HUG.
- **Generative AI disclosure:** built by a solo student with an AI assistant (Pickle, based on Claude) under his direction — code, corpus text, docs and tests were drafted with it; all statistics and statutory citations were verified against the linked public sources. No other contributors or third-party assets.

## Links

- **Live app:** https://hwj030917-dev.github.io/jeonseguard/
- **Source code:** https://github.com/hwj030917-dev/jeonseguard
- **Model card:** https://github.com/hwj030917-dev/jeonseguard/blob/main/docs/model-card.md
- **Architecture diagram:** https://github.com/hwj030917-dev/jeonseguard/blob/main/docs/architecture.png

## Official sources

- MOLIT, 전세사기피해자등 472건 추가 결정 (9 Dec 2026) — https://www.korea.kr/briefing/pressReleaseView.do?newsId=156792891
- MOLIT, 전세사기 실태조사 결과 국회 국토교통위 보고 (26 Jun 2025) — https://www.korea.kr/briefing/pressReleaseView.do?newsId=156712956
- HUG, 전세보증금반환보증 product guide & Q&A — https://www.khug.or.kr/khmb/m/hg/gg/relax/relaxsub3.jsp
- Housing Lease Protection Act (Act No. 19356) & Enforcement Decree arts. 10–11 — https://www.law.go.kr/lsInfoP.do?lsiSeq=249999
- Legal Aid Corporation, 주택·상가건물 임대차분쟁조정위원회 guidance — https://www.hldcc.or.kr/hp/li/dispPrevntManagtDetail.do
