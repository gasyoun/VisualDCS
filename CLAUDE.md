# CLAUDE.md

_Created: 15-05-2026 · Last updated: 2026-12-08_

**VisualDCS** is standalone HTML frequency dashboards for the [Digital Corpus of Sanskrit (DCS)](http://www.sanskrit-linguistics.org/dcs/) (no build step, no server).

## Irreducible Domain Hazards

- **Database paths:**
  - Master: `src/DCS-data-2026/dcs_full.sqlite` (~878 MB, gitignored, CC BY 4.0). Open read-only and streaming (`sqlite3.connect("file:.../DCS-data-2026/dcs_full.sqlite?mode=ro", uri=True)`); never load with an editor/Read tool.
  - **Decoy:** `src/dcs_full.sqlite` is a 0-byte decoy (H848) — ignore it, never open it as the DB.
  - Non-masters: `src/DCS-data-2026/dcs.sqlite` (31 MB pilot) and `archive.sqlite` (M9 vintage).
  - Do **not** rebuild frequency tables or re-import the DB unless a named handoff says so. Consume `dcs_lemma_summary.json` and `visual/*.json`.
- **Encoding schemes:** DCS `lemma.lemma` is **IAST**; `dcs_lemma_summary.json` and Kosha keys are **SLP1**. Check scheme before joining. Transliteration table: [SANSKRIT_CONTEXT_PRIMER.md](https://github.com/gasyoun/github-spine/blob/main/SANSKRIT_CONTEXT_PRIMER.md).
- **Gītā in DCS:** Bhagavadgītā **is** in DCS inside Mahābhārata book 6 as `MBh, 6, BhaGī 1` … `BhaGī 18` (10,547 tokens). Match `chapter.ref`, never `text.name LIKE '%gīt%'` (hits only Gītagovinda/Aṣṭāvakragīta).
- **Windows lane frozen (03-10-2026):** MSI Windows box is dead; no Windows verification available. Label runs by host, do not claim win-verified digests, and do not attempt Windows-lane revival work.
- **Paper-priv canary:** Never delete the positive-control canary paths in `.paper-priv-allowlist` (H5908).

## Sync Rules (never weaken)

- Editing `src/DCS-data-2026/gen_paradigm_nominal.py` or `sanskrit_nominal_dashboard.html` → run `python src/DCS-data-2026/gen_paradigm_nominal.py` (never `--skip-checksum`) and `node tests/test_nominal_dashboard.js` in the same PR. Keep the denominator-closure assertion (NULL-safe complement).
- Editing `past_class()` / `AORIST_FORMATIONS` / `is_past_indicative` → run `python src/DCS-data-2026/validate_past_tense_resplit.py`. Aorist is a **lower** bound, Perfect an **upper** bound.
- Editing `src/DCS-data-2026/audit_past_nonindicative_formation.py` or its fixture → run `python src/DCS-data-2026/test_past_nonindicative_formation.py`. Regenerate fixture via `build_past_nonindicative_fixture.py` (never hand-edit). `Formation` is absent upstream on all 8,726 non-indicative past tokens; do not widen `is_past_indicative`.
- `visual/paradigm_attested.json` Aorist/Perfect split is applied **per token** via `past_class()`, not `ud_to_category`. Do not "fix" the merged Perfect/Aorist fallback.
- Do not weaken `assert_evidence_degenerate()`. `STEM_TAGS` must stay synced with SanskritGrammar Sangram G2.
- **Pooled nominal class splits:** `split_pooled_nominal_classes.py` (side-car `visual/paradigm_nominal_class_split.json`) and `split_pooled_nominal_classes_adj.py` (second side-car `visual/paradigm_nominal_class_split_adj.json`, imports helpers from the first) must never re-bucket `paradigm_nominal.json` or split stems on a character rule. Run `--check`; `reconciles: false`, moved G2 totals, or a `bhagavat`/`bhagavant` verdict other than `one_lexeme_two_spellings` is a build failure.

## Core Pointers

- **App & inventory:** [`sanskrit_index.html`](https://github.com/gasyoun/VisualDCS/blob/main/sanskrit_index.html) · [`README.md`](https://github.com/gasyoun/VisualDCS/blob/main/README.md)
- **Schema & gotchas (G1–G22):** [`docs/DCS_SQLITE_CONLLU_CONSUMER_DEEP_MANUAL.md`](https://github.com/gasyoun/VisualDCS/blob/main/docs/DCS_SQLITE_CONLLU_CONSUMER_DEEP_MANUAL.md)
- **Methodology & planning:** [`pareto.md`](https://github.com/gasyoun/VisualDCS/blob/main/pareto.md) · [`roadmap.md`](https://github.com/gasyoun/VisualDCS/blob/main/roadmap.md) · [`CHANGELOG.md`](https://github.com/gasyoun/VisualDCS/blob/main/CHANGELOG.md) · [`.ai_state.md`](https://github.com/gasyoun/VisualDCS/blob/main/.ai_state.md)
- **Memory store:** [`.claude/projects/VisualDCS/memory/`](https://github.com/gasyoun/VisualDCS/tree/main/.claude/projects/VisualDCS/memory)
- **New dashboard:** write UTF-8 JSON under `visual/`, add standalone `.html` (inline JS, Chart.js 4.4.1 cdnjs, `#3266ad` / `#e24b4a` / `#1d9e75`), update `README.md`.

_Dr. Mārcis Gasūns_
