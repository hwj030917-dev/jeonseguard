# JeonseGuard — Model Card

**Version:** 1.0 (18 Dec 2026) · **Built for:** AI for Humanity (Global Innovation League), AI for Social Good track
**Author:** Wonjun Hwang (황원준), solo · **License:** MIT

JeonseGuard ships two models in the browser:

1. **Clause risk classifier** — a learned multinomial logistic regression over hashed Korean n-grams.
2. **Lease risk index** — a hand-specified additive log-odds model with published coefficients.

Everything below is reproducible from `tools/corpus_build.py`, `tools/train.py` and `tools/metrics.json`.

---

## 1. Clause risk classifier

### Intended use
Given one Korean lease special clause (특약사항), return (a) the probability that it is risky at all and (b) the most likely risk type among 10 classes. Output is shown to a renter *with* a written explanation, statutory basis and suggested replacement wording. **Out of scope:** legal advice, binding determinations, languages other than Korean, handwriting/OCR, classifying main contract clauses that use statutory boilerplate rather than special clauses.

### Model
| | |
|---|---|
| Type | Multinomial logistic regression (softmax), 11 classes: `safe`, `R1`–`R10` |
| Parameters | 4,096 × 11 weights + 11 biases (≈ 289 KB as rounded JS literals) |
| Features | Korean word unigrams (`w:`) + character 2-grams over the space-stripped text (`c2:`), hashed with FNV-1a 32-bit mod 4,096 |
| Training | Class-balanced cross-entropy + L2 (λ = 3e-4), full-batch Adam, lr 0.05, 700 iterations, seed 20261218 |
| Selection | Grid over feature sets (`w2`, `wb2`, `wb23`) × buckets (2048/4096) × λ (3e-4/1e-3); best by macro-F1 + risky F1 under grouped CV |
| Inference | One sparse dot product in `src/model.js`; same FNV-1a hash as Python; no vocabulary file, no download |
| Operating points | "위험" if risky probability ≥ 0.65; "주의" ≥ 0.35; else "안전" (chosen from out-of-fold precision/recall) |

### Training data — synthetic, author-written
The corpus is **authored for this project** from the language of the Housing Lease Protection Act, HUG product terms and the MOLIT 2025 fraud-type analysis. It is **not** a sample of real contracts and contains no personal data.

| Split | Count |
|---|---|
| Total clauses | 1,373 |
| Template families (groups) | 268 |
| Risky clauses (R1–R10) | 980 |
| Safe clauses | 393 |
| Hand-written probes (held out of training) | 28 |

Group sizes range from 75 (R9) to 144 (R1) because some categories allow more synonym and colloquial variants. Within a family, variants substitute synonyms (임대인→집주인, 임차인→세입자, 보증금→전세금, 요구할 수 없다→청구할 수 없다 …) but stay in the **same** group, so the evaluation split never puts paraphrases on both sides.

### Classes
| Code | Risk type | Examples of cues learned |
|---|---|---|
| R1 | 보증금 반환 조건부 · conditional refund | 반환, 보증금, 까지, 연기, 분할, 세입자 |
| R2 | 전입신고·확정일자·대항력 포기 | 전입신고, 확정일자, 대항력, 포기, 하지 않는다 |
| R3 | 근저당 설정 동의 · 통지 면제 | 근저당, 설정, 동의, 통지, 대출 |
| R4 | 집주인 변경 책임 회피 | 매도, 소유권 이전, 새 소유자, 책임, 승계 |
| R5 | 임대인 일방 해지 · 즉시 퇴거 | 해지, 퇴거, 언제든, 사정, 출입 |
| R6 | 과도한 위약금 · 보증금 몰수 | 위약금, 몰수, 차임, 연체, 공제 |
| R7 | 수리·하자·원상복구 전가 | 수리비, 하자, 원상복구, 도배, 부담 |
| R8 | 권리 일괄 포기 · 특약 우선 | 포기, 소송, 권리, 조정, 우선 |
| R9 | 대리인·제3자 계좌 | 대리인, 계좌, 위임장, 중개사, 배우자 |
| R10 | 세금·경매 이의 포기 | 세금, 체납, 경매, 배당, 우선 |

Top positive features (character 2-grams): R1 `c2:반환` +0.98, `c2:까지` +0.75; R6 `c2:차임` +0.92, `w:몰수한다` +0.60; R10 `c2:세금` +1.40, `c2:경매` +0.96; R9 `w:위임을` +0.59, `c2:중개` +0.63. Full list in `tools/metrics.json` → `top_features`.

### Evaluation — 5-fold grouped CV by template family

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| safe | 0.558 | 0.628 | 0.591 | 393 |
| R1 | 0.712 | 0.618 | 0.662 | 144 |
| R2 | 0.621 | 0.506 | 0.558 | 81 |
| R3 | 0.859 | 0.832 | 0.845 | 95 |
| R4 | 0.511 | 0.536 | 0.523 | 125 |
| R5 | 0.500 | 0.562 | 0.529 | 96 |
| R6 | 0.878 | 0.798 | 0.836 | 99 |
| R7 | 0.655 | 0.724 | 0.688 | 76 |
| R8 | 0.645 | 0.465 | 0.541 | 86 |
| R9 | 0.721 | 0.653 | 0.685 | 75 |
| R10 | 0.760 | 0.767 | 0.763 | 103 |

| Aggregate | Value |
|---|---|
| Exact 11-class accuracy | **0.640** |
| Macro-F1 | **0.656** |
| Binary risky-vs-safe precision / recall / F1 | **0.843 / 0.800 / 0.821** (TP 784, FP 146, FN 196) |
| Category accuracy among risky clauses | 0.645 |

**Confusion matrix** (rows = gold, cols = predicted; safe, R1…R10)

```
      safe   R1   R2   R3   R4   R5   R6   R7   R8   R9  R10
safe   247   19    9   13   18   22    8   23    7   17   10
 R1     32   89    0    0   10   13    0    0    0    0    0
 R2     19    1   41    0    6    1    0    2    5    1    5
 R3     14    0    0   79    0    2    0    0    0    0    0
 R4     32    6    2    0   67    9    0    1    4    0    4
 R5     22    4    0    0   12   54    3    1    0    0    0
 R6     17    1    0    0    0    1   79    0    0    1    0
 R7     16    0    0    0    2    2    0   55    0    0    1
 R8     14    3   14    0    7    4    0    2   40    0    2
 R9     21    2    0    0    0    0    0    0    0   49    3
R10      9    0    0    0    9    0    0    0    6    0   79
```

**Unseen probe set** (28 sentences written separately, colloquial): 23/28 exact class, 24/28 risky-vs-safe. The five misses, kept here on purpose:

| Gold | Predicted | Confidence | Text |
|---|---|---|---|
| R2 | safe | 0.498 | 나는 이 집에서 전입신고와 확정일자를 받을 권리를 버린다. |
| R3 | safe | 0.795 | 임대인은 내 동의 없이 이 집에 근저당을 잡혀도 된다. |
| R4 | R1 | 0.406 | 새 주인이 보증금을 물어줄 의무는 없다고 합의한다. |
| R10 | safe | 0.322 | 집이 경매로 넘어가도 나는 내 보증금을 포기한다. |
| safe | R2 | 0.819 | 임차인은 언제든 전입신고를 하고 확정일자를 받을 수 있다. |

**Known failure modes.**
- *Colloquial negation and permission* ("…해도 된다", "…버린다", "…받을 수 있다") are underrepresented, producing both misses (R3, R2) and a false positive on a protective clause ("the tenant may register").
- *R4 vs R1/R5 confusion*: owner-change disclaimers share vocabulary with refund-condition and exit clauses.
- *Overconfidence*: softmax confidence is not temperature-calibrated against real contracts; the UI therefore reports a probability with words and never treats a single clause as decisive on its own.
- *Length and spelling*: trained on modern spelling; typos and archaic phrasing degrade accuracy.

### What would improve it
Real anonymised clauses reviewed by a housing lawyer; augmentation by LLM paraphrase with human filtering; minimum 30–50 families per class; calibration (temperature scaling) on a realistic clause prior; an abstain option ("판단 보류") when max class probability is low.

---

## 2. Lease risk index (transparent, hand-specified)

`z = −2.6 + Σ wᵢ·xᵢ`, `score = round(100 · sigmoid(z))` clamped to 99. Bands: <30 낮음, 30–54 주의, 55–79 위험, ≥80 매우 위험.

| Feature | Weight in log-odds |
|---|---|
| total ratio `(senior + deposit)/market` | `6.0 × (ratio − 0.75)` |
| senior ratio `senior/market` | `2.5 × ratio` |
| trust-company ownership | +1.5 |
| seizure / provisional seizure / auction / injunction / provisional registration | +1.6 |
| leasehold registration (임차권등기) | +1.0 |
| ownership transfer within 12 months | +0.5 |
| each ownership transfer (max 4) | +0.25 |
| housing type | 다가구 +0.8, 오피스텔 +0.4, 다세대 +0.3, 연립 +0.3, 단독 +0.4, 다중 +0.4, 아파트 0 |
| building age over 15 years | +0.03/year, cap +1.0 |
| landlord tax arrears | yes +1.3, unknown +0.3 |
| illegal building | +0.7 |
| unverified prior deposits (multi-household / single-family) | +0.4 |
| high-risk clauses from the classifier | +0.3 each, cap +0.9 |

Why these coefficients: they are anchored to statutory / HUG thresholds rather than learned, because individual victim records are not public. The 0.75 centre puts a 90% total ratio at +0.90 and a 100% ratio (hollow deposit) at +1.50; senior ratio 60% contributes +1.50. Weights were set by domain reasoning and checked against the three demo cases and the MOLIT fraud-type shares (senior-mortgage overhang 43%, trust/agent 5%). **This is a screening index, not a default probability.**

### HUG deposit-return guarantee checklist (criteria as of 2025-07-21, new applications)
1. Deposit ≤ ₩700M (capital area) / ₩500M (elsewhere); conversion rate 6.2% for mixed rent.
2. Lease term ≥ 1 year.
3. Senior claims + deposit ≤ 90% of housing value.
4. Senior claims ≤ 60% of housing value (80% for 단독·다중·다가구; 60% for non-prior-deposit senior claims).
5. No auction, seizure, provisional seizure, injunction or provisional registration.
6. Not an illegal building (건축물대장).
7. Move-in registration + fixed date (in place after move-in; otherwise a to-do).
8. Licensed broker's confirmation and stamp.
9. Apply from the later of balance day / move-in day until half the lease term has passed.

Housing value order: KB market price → REB price → official value. The app uses the value the user enters and says so.

### Small-tenant priority repayment (최우선변제, Enforcement Decree arts. 10–11, in force 21 Feb 2023)
| Region | Deposit threshold | Maximum |
|---|---|---|
| Seoul | ₩165M | ₩55M |
| Capital over-concentration zone / Sejong / Yongin / Hwaseong / Gimpo | ₩145M | ₩48M |
| Metropolitan cities etc. | ₩85M | ₩28M |
| Elsewhere | ₩75M | ₩25M |

Capped at half the housing value; the applicable decree is fixed by the registration date of the top-ranking security, not the contract date; delivery + move-in registration must predate the auction application. Shown as a callout with these caveats.

---

## 3. Data, privacy and ethics

- **No personal data is collected, stored or transmitted.** Inputs exist only in page memory; reload clears them. The only persisted value is the UI language (`localStorage: jg-lang`).
- **No network calls after load** — asserted by `tools/check.py` (0 external requests).
- **Demo cases are synthetic**; names are masked, addresses are invented.
- **Disclaimers** appear in the footer, the clause section, the HUG footnote and the priority note: screening aid, not legal advice; confirm with a licensed broker, lawyer, Legal Aid (132) or HUG.
- **Bias.** Statistics cited are national; regional market differences enter only through explicit, auditable coefficients. Korean-language only. The corpus may over-represent formal statutory phrasing and under-represent dialect or heavily abbreviated contracts.
- **Generative AI disclosure.** Code, corpus text, documentation and tests were produced by a solo student collaborating with an AI assistant (Pickle / Claude); all legal references and statistics were checked against the cited public sources.

## 4. Change log
- **1.0 — 2026-12-18:** initial release. Corpus 1,373 clauses / 268 groups; classifier w2 / 4,096 buckets / λ 3e-4; 3 synthetic demo cases; Korean & English UI.
