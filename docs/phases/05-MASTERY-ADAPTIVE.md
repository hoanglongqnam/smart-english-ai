# Phase 05 — lab execution blueprint (Batch 02)

Owner GO for continued lab development after Batch 01 technical closeout; exact baseline 25d9e9d76c2ccfed57fdebce782c6b3e75f7fd91 / CI 46443715326: 91 contract tests, 193 pgTAP, four jobs and authenticated browser PASS. Human curriculum, rights, privacy, retention and hosted release remain HOLD. Use same draft PR #6 as integrated lab dependency stack; no main or hosted changes. This file refines Master Plan v1.0, not a replacement.

| Step | Deliverable | Acceptance gate |
|---|---|---|
| 05A core | Immutable attempt evidence summary | deterministic replay/permutation; no duplicate inflation; support separated; reject cross-owner/objective and conflicting receipts; unknown mastery and transfer |
| 05A adapter | Trusted server projection from attempt/evidence/session/exercise joins | live actor ownership, no keys or raw answer exposure, least privilege, stable bounded reads and concurrent commit/retry tests; no client-controlled actor |
| 05B | Adaptive planner contract | prerequisites, deterministic bounded selection, missing data fallback, no score-to-CEFR or unvalidated mastery |
| 05C | FSRS | dependency/license audit, exact version, deterministic clock fixtures, idempotent concurrent review, recall schedule only |
| 05D | IPS experimental | explicit coverage, uncertainty, no CEFR conversion, no high-stakes claims; calibration and human review HOLD |
| 05E | Integrated lab | exact full CI, independent security/pedagogical design review, regression on Batch 01, authenticated E2E when new routes exist, concurrent attempt/review correctness |

Existing assessment_evidence has attempt_id, objective_id, support, correct; ownership and immutable exercise version come from attempt/session joins. Only independent support currently persists. Objective is not necessarily a concept. Distinct exercise versions do not prove transfer or independence of underlying content. Until reviewed concept/transfer mapping and pilot calibration, mastery and transfer remain unknown; no invented thresholds, percentage-as-proficiency, or claims of CEFR. Supported evidence is reserved for later validated persistence. Core is pure, synthetic-only, not wired to UI or DB. Adapter must fail closed for scope errors, avoid unbounded history and define snapshot/pagination before use; no partial snapshot presented as complete. No old question bank or learner records, no production data.

Automation: same PR, one candidate per CI, max three repairs, CAS, no new workflows, manual Batch 02 closeout. Batch changes require explicit owner action; automatic FIX/ADVANCE must never cross batches. External live runner still unverified. Proposed planner p95 <=1500 ms from Master Plan; measure integrated lab, not claimed now. No Cloud migration or deploy authority granted. Roll back lab candidate by reviewed feature-branch revert; do not rewrite applied SQL.

### 05A adapter candidate
Single SQL statement snapshot, exact immutable attempt/session/exercise and revision-objective join. A learner with no matching evidence receives an empty array regardless of objective existence. Over 10,000 rows rejects rather than silently truncating; pagination/long-history strategy and query performance require later acceptance. Private gateway reuses existing trusted session/role checks, no new role or public RPC. Server returns only summary; no route is enabled. Historical evidence contains no content or response text; human retention/rights-use policy remains unresolved before real activation.
