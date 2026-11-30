# Batch 01B — Exercise type expansion

Technical baseline: PR #6 e11c07f4, CI 46424246803 PASS 4/4, 155 pgTAP and authenticated browser. Batch 01A technical baseline accepted in lab, not deployed to Cloud. Keep the same integrated candidate for this first expansion to minimize releases. No change to old repo/database.

## Legacy audit (read only)
Old repo hoanglongqnam/tearus-english, main 933b34d7810bee2a467b3927d9ce5b69482dd2b5. Technical paths inspected: src/components/quizRendererRegistry.ts (835e664d), src/lib/answerMatcher.mjs (d4b9d9fa), src/lib/questionDiagnostic.mjs (61157011). Old registry has 5 specialized renderer entries; matcher supports flexible text and structured responses; diagnostics distinguish multiple-answer and cloze-choice. No old content, fixtures, learner data or implementation copied. This is preliminary interface audit, not rights/dependency/security approval to reuse code.

## Mapping and next gates
| Old code | Interaction | Decision |
|---|---|---|
| multiple-choice / multiplechoice | single-choice | existing, alias provisional |
| true or false | single-choice + true-false | candidate |
| odd-one-out | single-choice + odd-one-out | candidate |
| ipa-pronounced-differently | single-choice + ipa-pronounced-differently | candidate, written only |
| ipa-stressed-syllable | single-choice + ipa-stressed-syllable | candidate, written only |
| fill-in-blank | short-answer + fill-in-blank | candidate single slot, multi-slot deferred |
| Word Form (concept, not legacy code) | short-answer + word-form | candidate |
| transformation / sentence combining | short-answer equivalence | defer, needs accepted-answer review |
| trios | multi-slot shared answer | defer |
| multiple-answer | choice.multiple | next structured-response gate |
| matching | matching.pairs | next structured-response gate |
| sentence-order | sentence.order | next structured-response gate |
| proofreading | text.correction | defer |
| cloze-choice / gapped-text | choice.slots | defer |
| reading-comprehension | passage plus verified interaction | defer mapping |
| listening-dictation / fill-in-listening / listening-gap-fill / listening-comprehension | audio and typed response | Batch 03/04 |
| fill-in-speaking | speech/rubric | Batch 04 |

New optional taskKind describes pedagogy, not a new scoring algorithm; old immutable envelopes remain valid. First group reuses exact single-choice or reviewed text alternatives. No new proficiency claims or fixed vocabulary. Multiple blanks, choice sets, ordered tokens, pairs need separate typed response schemas and exact idempotency contracts. Do not overload current response with ad-hoc delimiters. Grammar explanations require reviewed concept/error rules; no inferred misconception from one wrong answer. 

## Structured interaction contract (candidate)
Multiple-answer uses correctOptionIds and compares exact set; sentence-order uses correctOrder and compares full order; matching uses leftItems and correctMatches indexed by the immutable leftItems order, one-to-one. Public envelope excludes key. Learner response is a JSON array of option IDs serialized into existing bounded response text; server parses and validates by the published interaction; maximum six IDs of at most 24 characters fits 500-char transport. No partial-credit/CEFR inference. Authoring and learner UI initially use native controls, not drag/drop. Existing single-choice and short-answer preserved. 

## Multi-blank and reviewed text variants (candidate)
Multi-blank public prompt contains 2–4 nonoverlapping ___ markers, no choices; private acceptedSlots array aligns with marker order. Each slot has 1–8 approved alternative texts, max 60 characters; response JSON array has exactly one string per slot, max total encoded 500 chars. Open Cloze uses same engine. Trios is one shared short answer for three ___ markers, not three independent scores. Transformation/combining/proofreading are reviewed whole-text variants; no automated semantic equivalence claims. Cloze-choice requires separate per-slot choice schema and is not implemented here. 

## Cloze Choice integrated candidate
2–4 slots, each 2–6 locally unique choice IDs; identical IDs across slots permitted. Private correctSlots vector bound to version and identity; deterministic all-or-nothing. Native select fields, independent staff approval and existing atomic persistence; no old content imported. Pending exact CI.

## Gapped Text integrated candidate
2–4 ordered gaps marked ___ in original text; shared pool of 3–6 sentences with at least one distractor. Each sentence ID is usable once; correctGaps is an exact ordered subset of the immutable published options. Native selects and deterministic all-or-nothing score; no partial credit, semantic inference or old content imported. Pending CI.

## Reading Comprehension integrated candidate
Single-choice pedagogical variant reading-comprehension, tied to existing immutable publication and reading objective. No free-form passage in question envelope; staff sees active bound text and independent review approves question/key. Learner sees same passage, existing deterministic scorer. No new content imported, no semantic inference or proficiency claim. Pending exact CI; multi-question passage grouping remains deferred.
