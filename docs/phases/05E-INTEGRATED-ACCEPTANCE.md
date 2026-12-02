# Batch 02 integrated lab review — candidate

Baseline: PR #6, `d4f4c606744f797ac1e46729d24a266e5bc1861a`, CI 46459470481 attempt 1, four required jobs PASS. This report is a technical review by the same assistant that contributed to the implementation: it is not an independent security or pedagogical review. Separate independent review, human closeout, curriculum, rights, privacy and retention remain HOLD. No production or cloud acceptance is implied.

## Findings and change

- Mastery: the private objective evidence query binds the live actor/session, joins immutable attempt and objective, and returns a bounded projection; the server summarizes it. It does not infer mastery or transfer. Historical evidence retention and rights-use need a human decision.
- Adaptive planner: a pure bounded DAG contract consumes trusted summaries and explicit clearance. It is not connected to a production API, authenticated catalog, clearance source or learning UI. Its eligibility must be revalidated when delivery is integrated.
- FSRS: the real pinned provider and restricted PostgreSQL store were tested with synthetic data, fixed clock, parallel requests, revision races, replay, rollback and reconnect. The card is provisioned by a trusted operator; there is no learner review route or verified live-session orchestration wired to the UI. The trusted gateway is privileged to submit actor/session identifiers and must not be exposed to clients.
- Audit found that SQL's three-valued logic could accept JSON `lapses: null` when directly called through the restricted gateway. Additive migration `20261130162433_fsrs_lapses_guard.sql` requires a numeric, non-null lapse count; a direct restricted-gateway regression verifies rejection with no card/event change. The earlier FSRS migration is unchanged. This work made no Cloud write and did not verify current Cloud migration history; verify history and exact bytes before any release.
- IPS is a lab-only evidence description, not a calibrated score or learning product. It does not claim CEFR, mastery, transfer or quantified uncertainty. It is not integrated with the UI or an authenticated API.
- Immutable review records and personal identifiers create unresolved deletion/retention requirements. No real pupil data or production traffic is authorized; don't claim a retention solution from immutable triggers.

## Consistency and security checks

Synthetic integration exercises the same evidence through mastery, adaptive planner and IPS and checks that FSRS scheduling does not mutate their summaries. It rejects cross-learner data. PostgreSQL smoke uses real Auth sessions and separate restricted connections; it checks foreign ownership, wrong session, direct table denial, eight same-key requests, competing keys, rollback, replay, reconnect, rights withdrawal and role revocation. Database restart persistence was checked separately in the preceding FSRS lab run. These tests are not a substitute for independent penetration, privacy or pedagogical review.

## Planner benchmark

Run `node scripts/benchmark-adaptive-planner.mjs`. PC2, Windows x64, Intel Xeon E5-2673 v3, Node 24.16.0; 30 warmups and 200 synchronous samples per synthetic fixture, with summaries assembled before timing. Observed p95: 50-objective chain **0.332 ms**, 500-objective chain **2.524 ms**, and 500 objectives with up to 32 prerequisites each **12.888 ms**. This is a local microbenchmark of the pure function only, without concurrent load, database, serialization, network or authentication. The proposed 1,500 ms API planner p95 is **not verified**: no integrated planner API exists. Repeat under representative load and target-device conditions when that API exists.

## Local regression

Fresh local migration replay, 212 pgTAP, 125 contract tests, real-provider and cross-module synthetic tests, lint, typecheck, build and authenticated browser/gateway smoke passed. Local browser used the installed Chrome; hosted CI uses its pinned Chromium. CI for this review candidate is pending until its exact pushed SHA completes. Separate independent review, real-world calibration and manual Batch 02 closeout remain mandatory; Batch 03 and cloud release are outside this GO.
