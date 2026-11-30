# Batch 03 — Phase 06/07 execution blueprint
Owner GO: continued lab development after Batch 02 technical acceptance on eb411e736f7024fc51bf254e8427fec2162c096a, CI 46462097959, 125 contracts/212 pgTAP. Independent security/pedagogy, rights, retention, calibration, privacy, pilot and release remain HOLD. This refines, not replaces, Master Plan v1.0. Draft candidate branch only; PR #6 remains the sole integration branch.

| Checkpoint | Acceptance |
|---|---|
| 06A foundation contract | Bounded renderer-neutral world manifest, original synthetic data, deterministic navigation, opt-in 2D lab, capability fallback; no scoring or identity |
| 06A Three/R3F provider | Review exact compatible dependencies and licenses, npm-generated lockfile, real lazy WebGL renderer, context loss/disposal, browser smoke and disabled route |
| 06B world | One original Hoi An-inspired scene, legal asset register, actual initial bytes <=3 MB |
| 06C interaction | Accessible keyboard/touch controls, camera/NPC, no separate score |
| 06D mission | Shared authenticated Mission Engine; equal progress, prompts and evidence in both modes, server revalidation |
| 06E mobile | Real target-phone FPS >=30, LCP p75 <=2.5s, INP <=200ms, CLS <=0.1; measure rather than assume |
| 07A-D studios | Original content and skill rubrics; transcript/support distinctions; no unsupported AI assessment or voice storage; real speech provider Phase 08 |
| 07E learning integration | Trusted catalog, clearance, evidence, FSRS review and API planner p95 <=1500ms; IPS unknown/experimental |
| 07F integration | Full exact-head CI, 2D equivalence, accessibility, rights and security evidence; manual closeout |

Current candidate: renderer-neutral world graph plus accessible list navigation and explicit WebGL2 capability probe. Not a rendered 3D scene, not a mission, not actual R3F. Synthetic route /world-lab is disabled by default and on Vercel; no learner data, DB changes, external assets or network fetches. Asset declaration checks are not license or actual byte verification; later loader must verify actual bytes, approved source, local-only paths, glTF external resource policy and disposal. Reduced motion and context loss force 2D; renderer wiring remains to be tested. npm registry DNS EAI_AGAIN in ChatGPT sandbox; no fabricated lockfile or dependency update. PC2 must choose verified exact compatible versions, license/integrity, npm ci/audit, actual browser and target device tests. Rollback by revert on lab branch; no applied SQL modifications.

Single writer per branch: ChatGPT authors isolated candidate branch; PC2 reviews exact candidate commit, checks CI and actual diff, installs verified dependencies/tests as needed on its own worktree, and is sole integration writer of PR #6. Do not automatically merge or change main. Candidate CI does not prove PR #6 integration CI. If integration head changed, review/rebase; never force-push or overwrite another writer. Controller V2/V3 runtime still unverified; use read-only observation until reviewed executor and exclusive branch policy proven. Automation V1 PAUSED. Only Owner can authorize next batch/release.

## 06A provider candidate
Foundation exact PR #6 CI 46467177963 at e65cd771bf69797c90f5995538f5ecc6543ce678 PASS 4/4; local 2D route and disabled gate passed. Registry-verified MIT dependencies are pinned to Three 0.187.0, @types/three 0.187.0 and React Three Fiber 9.8.2, compatible by published peer range with React 19.2.4; npm generated the lockfile and `npm ci` and audit passed. Client-only dynamic import loads the actual WebGL scene on opt-in; accessible 2D navigation remains available. Context loss or initialization error falls back to 2D and permits a fresh retry; reduced-motion or unavailable WebGL stays 2D. Browser lab uses real WebGL2 including forced loss and retry; this is a synthetic geometry spike, not a completed world, mission equivalence, phone performance or content/asset acceptance. No GLB or external asset is loaded. Route remains disabled by default and on Vercel. Exact CI for this candidate and further Phase 06B review are mandatory.
