# Contracts and legacy inventory — candidate
Identity is verified Supabase user; never trust client roles/IDs/score. API v1 planned: GET assigned mission/item (no answer), POST submission (session_item_id, idempotency UUID, typed response), result server attempt id/scorer version/permitted feedback, learning evidence references attempt/target/support/model version. Session/mission pinned version and revision. Review card/revision/event, AI adapter (quota, structured response, timeout), Speech (STT != pronunciation), Game (server validated reward). Renderer/Scoring/Diagnostic separate. No legacy DB dependency.
Initial 22 codes from prior technical inventory (not a fresh code audit); mappings provisional, ambiguous items quarantined. No legacy question/answer text accessed/copied.
| Legacy | Candidate |
|---|---|
| fill-in-blank | text.blank |
| multiple-choice | choice.single |
| trios | text.blank (shared/multislot) |
| listening-dictation | text.input (token alignment) |
| fill-in-speaking | speech.input (rubric) |
| fill-in-listening | text.blank + audio |
| transformation | text.input (equivalence) |
| ipa-pronounced-differently | choice.single |
| ipa-stressed-syllable | choice.single |
| cloze-choice | choice.slots |
| proofreading | text.correction |
| odd-one-out | choice.single |
| multiple-answer | choice.multiple |
| matching | matching.pairs |
| true or false | choice.single |
| sentence combining | text.input |
| reading-comprehension | verify interaction/passage |
| gapped-text | choice.slots |
| listening-comprehension | verify interaction/audio |
| listening-gap-fill | text.blank + audio |
| multiplechoice | candidate alias choice.single |
| sentence-order | sentence.order |
Verify UI/API/scorer/type aggregate metadata before integration. Word Form = morphology concept/diagnostic, not necessarily renderer. First implement choice.single and text.blank with validated response schemas; then 8–10 types. REUSE/ADAPT audit FSRS/TTS/Azure/Roleplay/Shadowing/Writing/VIP/Arena/Blitz/Daily Quests/AI Gateway/3D, IPS AUDIT/REWRITE. Verify ownership, dependencies, fixtures, embedded data and tests before reuse; EXCLUDE all legacy exercise content and disputed sources.
