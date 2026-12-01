# Homepage design — Student Quest (UI-only)

Design direction approved in conversation: modern youthful EdTech for grades 6–9, purple/blue pastel sky, friendly student and AI mascot, a real interactive grammar example, six colorful feature cards. Desktop-first composition with a dedicated responsive mobile layout. The original approved mockup is a visual target; this implementation uses an original lightweight vector illustration rather than the baked screenshot. No 3D runtime is required.

## Boundaries

- Public route / remains available with Auth disabled. /login continues through the existing authentication gate. Existing learning routes, root layout source, API, database and release policy are unchanged.
- Three original demo questions are intentionally public, independent of the real exercise bank, mastery, server scoring, CEFR certification and learner data. Answers and explanations are authored static examples; no AI call, no analytics and no persistence.
- Tutor, placement, review, progress and Arena are explicitly development-stage features. No invented XP, streaks, grades, active users, leaderboard or free-registration promise.
- Homepage styles are CSS-module scoped, with the existing global shell hidden only when the homepage is rendered. No external fonts, remote artwork or new dependencies.
- Accessibility: semantic landmarks, visible focus, keyboard-operable native controls, live feedback, contrast, reduced-motion CSS, progress semantics. Confirm screen reader behavior during acceptance.

## Acceptance

1. Exact SHA: lint, typecheck, contracts, Next.js production build and existing app HTTP smoke. Preserve Foundation marker.
2. Open / in browser at 1440×900, 1280×800, 1024×768, 768×1024, 390×844 and 320×568. No horizontal overflow; navigation and quiz readable; no clipped CTA. Check mobile touch and reduced motion.
3. Play all three questions with correct and incorrect answers. Verify visible answer feedback, progress, result and replay; keyboard Tab/Enter; no network call or persistence for grading. Verify login and internal anchor links. No dead route links.
4. Review visual quality against approved concept, page weight/LCP/CLS, and confirm non-home login/today shell unchanged.
5. Require green exact-SHA CI and owner preview review before merge/deploy; no production gate bypass. No edits to active learning or automation PRs.

## Mockup fidelity follow-up

The hero student/robot, six feature icons, four achievement icons and corner ornaments are cropped from the approved, user-provided illustration. Only the artwork is rasterized: the interface, labels, navigation, cards, answer choices and feedback remain real React/HTML. Locally stored AVIF/WebP assets total 65,932 bytes. The three sample questions remain public and interactive; the achievement strip now displays actual in-session sample results rather than fictional learner statistics. AI and actual account rewards remain gated. “Kiểm tra trình độ” and “Bảng xếp hạng” navigate to their feature descriptions while these modules are under development. Test all three answers, progress, incorrect/correct feedback, next, replay, keyboard, mobile layout, and visual match at desktop reference size before release. No database/auth/API/other PR edits.
