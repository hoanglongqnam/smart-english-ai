# Phase 10 preparation — pilot readiness, not release authorization

Master Plan v1.0 remains unchanged. Phase 09 durable challenges PR #61 is the parent candidate at 3e83af63a759a33135b6acb917b4c7bcc75093d4; CI #158 was still running when this work began. Do not integrate this stacked candidate until that parent and exact integrated CI pass. Previous integration CI #157 at 0c00c945a9dde9136361f8ce70d773da11264097 passed all four jobs.

## Phase 10 work order

1. Close Phase 09: review canonical reward uniqueness, daily Mission/Garden/FSRS semantics and decide which challenge objectives warrant canonical recall mapping. No fabricated scores or daily completion. Verify integrated CI and content scope.
2. Audit the actual reviewed content inventory: target at least 12 missions, 8–10 interaction types, 50 concepts, 300–500 original or authorized reviewed questions, one world and four skills. Record unique published/versioned items; do not count synthetic CI fixtures as released curriculum.
3. Complete curriculum, rights, pedagogy and accessibility review; keep independent/hinted/assisted evidence separate. No CEFR certification or transfer claim from participation alone.
4. Verify privacy and guardian authorization, retention/deletion, secrets, auth/RLS/grants, abuse boundaries, backup/restore and rollback. No actual student data in CI or GitHub.
5. Use PC2/trusted devices only for necessary acceptance: real target-phone active 3D, production scene size, representative API/planner load and real pilot performance. Reuse the physical-device protocol in 06E-MOBILE-PERFORMANCE.md. Desktop emulation is not phone evidence, lab metrics are not representative field Core Web Vitals.
6. Run a separately authorized synthetic/staging pilot before any real learner exposure; collect reviewed learning outcomes under a lawful consent protocol. Live AI/Speech must remain disabled unless the separate privacy, durable quota, timeout/fallback and live-provider gates pass.
7. Use existing automation/release-policy.mjs and independent exact-SHA operator approval for staging release. Production remains a separate decision.

## Readiness evaluator
Run `node automation/pilot-readiness.mjs /path/to/reviewed-evidence.json` on a trusted operator machine. The evidence object uses head, ci (head/runId/attempt/jobs), inventory (head/status/ref/reviewer/counts/skills/originalOrAuthorizedOnly/deduplicated), measurements (per metric head/value/ref/method/kind/samples), reviews (per gate head/status/ref/reviewer), and providers (mode and corresponding reviewed evidence). See synthetic test fixtures for structure, never as real evidence. It fails closed with HOLD on missing or stale evidence, skipped CI, insufficient content or incorrect measurement class. A successful evaluation returns READY_FOR_OPERATOR_REVIEW, never release authorization. It cannot authenticate evidence or review provenance itself; a trusted operator must gather and verify each source. No network calls, migrations, deployment, provider activation, learner data or dependency changes. The regular contract suite tests this policy without bypassing any existing release checks.

Current actual Phase 10 state: HOLD. No physical device, representative pilot field metrics, reviewed full inventory or human release evidence has been obtained in this change. Existing technical Lab passes do not constitute production clearance. Phase 09 open gates remain open.
