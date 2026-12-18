"""Train the JeonseGuard clause-risk classifier and export it for the browser.

Model
-----
* Multinomial logistic regression (softmax) over 11 classes:
  safe, R1..R10 (see corpus_build.py for the risk taxonomy).
* Features: FNV-1a hashed Korean word unigrams, optional word bigrams, and
  character 2/3-grams over the space-stripped text.  Python and the browser
  hash the exact same feature strings, so inference only needs the weight table.
* Trained from scratch with Adam (full batch) on class-balanced cross-entropy
  + L2.

Evaluation
----------
* 5-fold grouped CV by template family (paraphrases of a template never straddle
  the split).
* A separate author-written probe set (28 clauses with unseen wording) measures
  generalisation.
"""
import json
import os
import re
import unicodedata

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "src")

CLASSES = ["safe", "R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10"]
C2I = {c: i for i, c in enumerate(CLASSES)}
SEED = 20261218
TOKEN_RE = re.compile(r"[0-9A-Za-z가-힣]+")


def fnv1a32(s: str) -> int:
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def feature_strings(text: str, mode: str):
    """Must stay in lock-step with featureStrings() in src/model.js."""
    t = unicodedata.normalize("NFC", text).strip()
    tokens = TOKEN_RE.findall(t)
    feats = []
    if "w" in mode:
        feats += ["w:" + tok for tok in tokens]
    if "b" in mode:
        feats += ["b:" + a + "_" + b for a, b in zip(tokens, tokens[1:])]
    joined = "".join(tokens)
    if "2" in mode:
        feats += ["c2:" + joined[i:i + 2] for i in range(len(joined) - 1)]
    if "3" in mode:
        feats += ["c3:" + joined[i:i + 3] for i in range(len(joined) - 2)]
    return feats


def bucket_set(text: str, buckets: int, mode: str):
    return {fnv1a32(f) % buckets for f in feature_strings(text, mode)}


def design(texts, buckets, mode):
    X = np.zeros((len(texts), buckets), dtype=np.float32)
    for i, t in enumerate(texts):
        for b in bucket_set(t, buckets, mode):
            X[i, b] = 1.0
    return X


def softmax(z):
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def train_model(X, y, lam=1e-3, iters=700, lr=0.05, balanced=True, seed=SEED):
    rng = np.random.default_rng(seed)
    n, d = X.shape
    K = len(CLASSES)
    Y = np.zeros((n, K), dtype=np.float32)
    Y[np.arange(n), y] = 1.0
    W = rng.normal(0, 0.01, (d, K)).astype(np.float32)
    b = np.zeros(K, dtype=np.float32)
    if balanced:
        counts = np.bincount(y, minlength=K).astype(np.float32)
        cw = n / (K * np.maximum(counts, 1))
        w = cw[y].astype(np.float32)
    else:
        w = np.ones(n, dtype=np.float32)
    w = w / w.mean()
    mW = np.zeros_like(W); vW = np.zeros_like(W)
    mb = np.zeros_like(b); vb = np.zeros_like(b)
    for t in range(1, iters + 1):
        P = softmax(X @ W + b)
        diff = (P - Y) * w[:, None] / n
        gW = X.T @ diff + lam * W
        gb = diff.sum(axis=0)
        mW = .9 * mW + .1 * gW; vW = .999 * vW + .001 * gW * gW
        mb = .9 * mb + .1 * gb; vb = .999 * vb + .001 * gb * gb
        W -= lr * (mW / (1 - .9 ** t)) / (np.sqrt(vW / (1 - .999 ** t)) + 1e-8)
        b -= lr * (mb / (1 - .9 ** t)) / (np.sqrt(vb / (1 - .999 ** t)) + 1e-8)
    return W, b


def group_folds(items, k=5, seed=SEED):
    groups = sorted(set(i["group"] for i in items))
    rng = np.random.default_rng(seed)
    rng.shuffle(groups)
    fold_of_group = {g: i % k for i, g in enumerate(groups)}
    return np.array([fold_of_group[i["group"]] for i in items])


def metrics(y_true, y_pred):
    K = len(CLASSES)
    cm = np.zeros((K, K), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    per = []
    for c in range(K):
        tp = cm[c, c]; fp = cm[:, c].sum() - tp; fn = cm[c, :].sum() - tp
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        per.append({"class": CLASSES[c], "precision": round(float(prec), 3),
                    "recall": round(float(rec), 3), "f1": round(float(f1), 3),
                    "support": int(cm[c, :].sum())})
    acc = float(np.trace(cm) / cm.sum())
    macro_f1 = float(np.mean([p["f1"] for p in per]))
    rt = [t != 0 for t in y_true]; rp = [p != 0 for p in y_pred]
    tp = sum(a and b for a, b in zip(rt, rp)); fp = sum((not a) and b for a, b in zip(rt, rp))
    fn = sum(a and (not b) for a, b in zip(rt, rp))
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    risky_rows = [i for i, t in enumerate(y_true) if t != 0]
    cat_acc = float(np.mean([y_true[i] == y_pred[i] for i in risky_rows]))
    return {"accuracy": round(acc, 3), "macro_f1": round(macro_f1, 3), "per_class": per,
            "confusion": cm.tolist(),
            "binary_risky": {"precision": round(prec, 3), "recall": round(rec, 3), "f1": round(f1, 3),
                             "tp": int(tp), "fp": int(fp), "fn": int(fn)},
            "risky_category_accuracy": round(cat_acc, 3)}


def cv(items, buckets, lam, mode, k=5):
    folds = group_folds(items, k=k)
    texts = [i["text"] for i in items]
    y = np.array([C2I[i["label"]] for i in items])
    X = design(texts, buckets, mode)
    preds = np.zeros(len(items), dtype=int)
    for f in range(k):
        tr = np.where(folds != f)[0]; te = np.where(folds == f)[0]
        W, b = train_model(X[tr], y[tr], lam=lam)
        preds[te] = softmax(X[te] @ W + b).argmax(1)
    return metrics(y.tolist(), preds.tolist()), preds, y


def main():
    with open(os.path.join(HERE, "corpus.json"), encoding="utf-8") as f:
        data = json.load(f)
    items, probes = data["clauses"], data["probes"]
    texts = [i["text"] for i in items]
    y = np.array([C2I[i["label"]] for i in items])
    print(f"corpus: {len(items)} clauses, {len(set(i['group'] for i in items))} groups")

    grid = [(m, B, lam) for m in ("w2", "wb2", "wb23") for B in (2048, 4096) for lam in (3e-4, 1e-3)]
    results = []
    for mode, buckets, lam in grid:
        m, _, _ = cv(items, buckets, lam, mode)
        results.append((m["macro_f1"], m["binary_risky"]["f1"], m["accuracy"], mode, buckets, lam, m))
        br = m["binary_risky"]
        print(f"  mode={mode:5s} B={buckets:4d} lam={lam:<6g} acc={m['accuracy']:.3f} macroF1={m['macro_f1']:.3f} "
              f"risky P/R/F={br['precision']:.3f}/{br['recall']:.3f}/{br['f1']:.3f} "
              f"catAcc={m['risky_category_accuracy']:.3f}")
    results.sort(key=lambda r: (r[0] + r[1], r[2]), reverse=True)
    best = results[0]
    _, _, _, mode, buckets, lam, _ = best
    print(f"chosen: mode={mode} buckets={buckets} lam={lam}")

    cv_metrics, cv_preds, _ = cv(items, buckets, lam, mode)

    X = design(texts, buckets, mode)
    W, b = train_model(X, y, lam=lam)
    Xp = design([p["text"] for p in probes], buckets, mode)
    P = softmax(Xp @ W + b)
    pp = P.argmax(1)
    probe_rows = []
    exact = 0; bin_ok = 0
    for p, idx, probs in zip(probes, pp, P):
        pred = CLASSES[idx]
        exact += int(pred == p["label"])
        bin_ok += int((pred != "safe") == (p["label"] != "safe"))
        probe_rows.append({"text": p["text"], "gold": p["label"], "pred": pred,
                           "confidence": round(float(probs[idx]), 3)})
    print(f"probe: exact {exact}/{len(probes)}, risky/safe {bin_ok}/{len(probes)}")
    for r in probe_rows:
        if r["gold"] != r["pred"]:
            print("   miss:", r["gold"], "->", r["pred"], r["confidence"], r["text"])

    names = {}
    for t in texts:
        for f in feature_strings(t, mode):
            names.setdefault(fnv1a32(f) % buckets, f)
    top = {}
    for ci, c in enumerate(CLASSES):
        w = W[:, ci]
        obs = sorted(((w[bk], nm) for bk, nm in names.items()), reverse=True)
        top[c] = {"pos": [[round(float(v), 3), nm] for v, nm in obs[:12]],
                  "neg": [[round(float(v), 3), nm] for v, nm in obs[-8:][::-1]]}

    js = {"classes": CLASSES, "buckets": buckets, "mode": mode, "lam": lam, "seed": SEED,
          "bias": [round(float(v), 4) for v in b],
          "weights": [[round(float(W[bk, ci]), 4) for bk in range(buckets)] for ci in range(len(CLASSES))]}
    out_js = os.path.join(SRC, "model-weights.js")
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/train.py - edit nothing here; retrain instead.\n"
                "   Multinomial logistic regression over FNV-1a-hashed Korean word/char n-grams.\n"
                "   mode=%s, buckets=%d, L2=%g. Feature strings: see featureStrings() in model.js */\n" % (mode, buckets, lam))
        f.write("window.JG_CLAUSE_MODEL = ")
        json.dump(js, f, separators=(",", ":"))
        f.write(";\n")
    print("wrote", out_js, f"{os.path.getsize(out_js)/1024:.0f} KB")

    report = {
        "corpus": {"clauses": len(items), "groups": len(set(i["group"] for i in items)),
                   "risky": int(sum(1 for i in items if i["label"] != "safe")),
                   "safe": int(sum(1 for i in items if i["label"] == "safe"))},
        "model": {"type": "multinomial logistic regression (softmax), hashed n-grams",
                  "classes": CLASSES, "mode": mode, "buckets": buckets, "l2_lambda": lam,
                  "seed": SEED, "optimizer": "Adam, full batch, 700 iterations, lr 0.05, class-balanced"},
        "cv": {"folds": 5, "split": "grouped by template family", **cv_metrics},
        "grid": [{"mode": r[3], "buckets": r[4], "lambda": r[5], "accuracy": r[2],
                  "macro_f1": r[0], "risky_f1": r[1]} for r in results],
        "probe": {"exact": exact, "binary_correct": bin_ok, "total": len(probes), "rows": probe_rows},
        "top_features": top,
    }
    with open(os.path.join(HERE, "metrics.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print("wrote metrics.json")
    print("per class:")
    for row in cv_metrics["per_class"]:
        print("  ", row)
    print("binary:", cv_metrics["binary_risky"], "catAcc:", cv_metrics["risky_category_accuracy"])


if __name__ == "__main__":
    main()
