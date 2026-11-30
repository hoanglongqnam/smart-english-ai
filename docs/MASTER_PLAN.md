# Smart English AI 2.0 — Master Plan v1.0

Approved direction, 30 November 2026. English Quest: an English-learning platform for Vietnamese lower-secondary learners (grades 6–9), including foundational learners. New source code and database; no old question bank, answers, solutions, scraped content, disputed materials, or old learner data.

## Product
Learning first, 3D as a tool. Bilingual, mobile-first, 10–20-minute missions, accessible 2D equivalent, evidence-based feedback, independent practice and transfer. Curriculum aligned to GDPT 2018 after review of current requirements. CEFR Pre-A1–C2 taxonomy, MVP Pre-A1/A1/A2, optional B1 transition. Grade, CEFR target, skill, interaction, concept and empirical difficulty separate. CEFR descriptors guide objectives; no certification claim. Assessment evidence distinguishes independent/hinted/assisted work, four skills plus interaction and mediation where appropriate. Mastery measures understanding/transfer; IPS 2.0 experimental until pilot calibration; FSRS schedules recall, not proficiency. Unknown stays unknown.

## Architecture
Next.js App Router, TypeScript strict, React, Supabase PostgreSQL/Auth/Storage, Three.js/R3F. Modular monolith, vertical slices. Renderer/scoring/diagnostic registries independent. Server-only scoring; short atomic database commits, ownership/version/idempotency revalidation, immutable attempts and evidence, progress/rewards when required. Derived mastery/analytics recomputable. No duplicate scoring algorithm or external calls in transactions. Outbox/workers only on demonstrated need. Public API grants and RLS; private answer keys; restricted server access, not blanket service_role. Published versions immutable. Source/license review before publish. Content Studio minimal in Phase 02.

## Reuse
Audit technical modules (FSRS, TTS, Azure pronunciation, AI Gateway, Roleplay, Shadowing, Writing, VIP, Daily Quests, Arena/Blitz, 3D) for rights, dependencies, embedded data, secrets and tests; REUSE/ADAPT/REWRITE/EXCLUDE per module. IPS audit/redesign. No old repo fork or old DB dependency. Inventory 22 legacy type codes using technical metadata only; no old exercise content. Small adapters and versioned contracts, no giant compatibility layer.

## Infrastructure
Repository smart-english-ai Public initially, GitHub standard hosted Ubuntu CI (one workflow, independent jobs), Vercel new project, Supabase new Seoul staging project. Local/CI isolated Docker with synthetic fixtures; production separate at pilot after region/latency/cost/backup assessment. PC2 for trusted benchmarks, not external PRs. No secrets or production content in public repo, no untrusted privileged workflows. No automatic cloud migration. Required checks on reviewed SHA; cancelled/skipped required jobs fail gate. Protect main; gate Vercel production releases. Privacy and child safety P0, consent/guardian, retention/deletion, minimal identifiers, no default voice storage, AI quota and fallback.

## Roadmap
| Phase | Scope | Gate |
|---|---|---|
| 00 | PRD, education/CEFR, ERD, RLS/grants, contracts, 22-code inventory, legacy audit, privacy/content/CI policy | first-slice contracts reviewed |
| 01A | Next.js, TS, lockfile, CI, Vercel preview | lint/type/unit/build |
| 01B | Supabase local Auth and foundation | fresh migration replay, pgTAP, auth/RLS/grants |
| 02 | Curriculum, CEFR, Content Studio | authorized synthetic content validate/publish |
| 03 | Exercise/scoring/diagnostic | mapping verified or quarantined; regression |
| 04 | Mission 2D, assessment evidence | first mission end-to-end, atomic retries |
| 05 | Mastery/adaptive/FSRS/experimental IPS | evidence and concurrent review correctness |
| 06 | One 3D world | equivalent 2D, phone performance |
| 07 | Learning Studios | skill-specific rubrics; audited reuse |
| 08 | AI Companion, Speech, Roleplay | privacy, quota, timeout, fallback |
| 09 | Arena/Games/Portfolio | server-authoritative rewards |
| 10 | Pilot, security/performance, production | learning outcomes and release gate |

MVP planning targets: 12 missions, 8–10 interactions, 50 concepts, 300–500 newly authored/authorized reviewed questions, one 3D scene, four skills. Not full curriculum coverage. First vertical slice: asking/giving directions, Community City / Explore Hoi An, 2D first. Early technical spike GLB, camera/touch, NPC, memory and WebGL fallback. Six worlds are later possibilities. LCP p75 <=2.5s, INP <=200ms, CLS <=0.1, 3D >=30 FPS on target phone, initial scene <=3MB, API read p95 <=500ms, planner p95 <=1500ms are proposed budgets, not measured results. Defer full offline, multiplayer, graph database, IRT/CAT/BKT, RAG and full worker infrastructure.

GO Phase 00/01A, local migration design/testing. HOLD cloud migration until database CI passes; HOLD production, real AI and expanded 3D. EXCLUDE old question bank and disputed content. No changes to old application.
