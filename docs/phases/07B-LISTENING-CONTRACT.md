# Phase 07B.1 — Listening Studio contract (candidate)

Baseline: integrated 07A + Mascot, 07d135dd4cf34b92fbc551011854bd6e2360ad3e, CI 46595806857 PASS 4/4. PR #6 fast-forwarded with lease and without force. Master Plan v1.0 unchanged.

## Scope
Initial objectively scored listening practice: gist, stated detail and supported inference; single-choice and existing true/false variant only. Grade and CEFR objective metadata remain separate from measured performance. Original synthetic metadata tests are not actual audio comprehension validation or approved content. Reuse renderer, server-only scorer and objective evidence summary. No new scorer, FSRS card, reward source or mastery inference. Unknown stays unknown.

## Trust boundary
Catalog must bind actual active published exercise/objective/audio revision and pedagogy/rights reviews on the server. Pure contract checks structure and consistency, not database authorization or authenticity. Duration cap 300 seconds is a conservative proposed MVP bound, not an educational standard. No audio URL, transcript, answer key or user-uploaded recording in contract. Rubric criterion is trusted editorial metadata, not a learner payload.

Text revealing spoken content before submission is assisted evidence, never independent. Future server must persist aid exposure against the immutable attempt/session and derive support; a client boolean is not evidence. Retain accessible transcript practice and post-submission feedback without falsely claiming independent listening. Replay count/rate are practice controls pending policy and instrumentation, not proficiency measures.

## Remaining gates
07B.2: audited immutable audio catalog, explicit provenance and rights review for exact audio/transcript versions, private storage and authorized delivery, no remote arbitrary URL; no old material. 07B.3: accessible audio controls, transcript practice and error/fallback; no real AI/TTS until relevant gates. 07B.4: existing session-bound attempt scorer, trusted support attribution, revalidation at submission, evidence projection. 07B.5/6: fresh replay, grants/RLS, withdrawal, concurrent retries, browser accessibility and playback, combined CI. Human review and physical-device acceptance remain open. No Cloud migration or Vercel deployment.

Candidate gate: shared workflow 4/4 on exact head; pure tests are not an end-to-end Listening Studio acceptance.
