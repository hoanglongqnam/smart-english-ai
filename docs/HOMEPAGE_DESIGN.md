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

## Mobile UX — compact layout (phone and tablet)

- At widths <=900px the complete four-destination navigation is visible in a second row, with login retained. On phones <=640px the duplicate try CTA is consolidated into the hero's practice button; every destination is still reachable. Very narrow phones switch to a two-column navigation.
- At phone widths the original approved student/robot illustration is art-directed into a small portrait scene beside the headline, rather than a separate tall block. The character itself is preserved; no new AI-generated artwork or screenshot-as-interface. Full desktop artwork and three-column hero remain unchanged.
- The demo question has a full-width card, touch-friendly 48px answer/next targets, visible feedback and progress, no horizontal clipping. Real sample progress remains in the two-column stats strip. Feature cards are two-column, falling back to one column at <=360px. Long labels and descriptions are never ellipsized.
- English Companion is in-flow between the hero and features on compact screens. It uses a compact rendition of the existing SVG character instead of allocating a WebGL context, with a full-width expandable dialogue and 16px composer input. No movable floating robot or fixed chat panel covers mobile exercises. Desktop keeps the original draggable 3D launcher. Both homepage and AI Tutor feature link to the same existing local-only scripted companion; no new AI, recording, scoring, or persistent learner data.
- Browser acceptance: run the existing production build and local HTTP smoke, then the dedicated mobile browser script at the exact SHA. Cover Chromium phone sizes 320x568, 360x800, 390x844, 430x932, tablet 768x1024, WebKit iPhone-size 390x844, landscape 844x390, and desktop 1440x900. Confirm navigation, controls, artwork, all six cards, complete quiz incl. wrong/correct answer and replay, conversation input/hint/send/close, no overlap or offscreen controls, no mobile WebGL. On physical Android Chrome/iOS Safari, additionally check the soft keyboard, zoom, rotation and safe-area insets. Browser automation is evidence only when actually executed.

## Mobile visual follow-up — larger hero and floating robot

Owner feedback from the Android in-app browser: the student/robot portrait is too small and the headline occupies too many lines. The phone grid now allocates 48% of the available hero width (46% at <=360px) to the original illustration, with a shorter fluid heading scale and less vertical spacing. Existing artwork is reused; desktop is unchanged. Text sizing is stabilized on mobile without disabling user zoom.

Supersedes the in-flow companion decision above: restore the existing floating 3D robot, greeting, drag, keyboard movement, minimize and original dialogue behavior across mobile/tablet/desktop. Only one model is mounted; the existing deferred renderer, reduced-motion support and SVG fallback are retained. Phone-sized controls are at least 44px, the chat is fixed, scrollable and adjusts to VisualViewport changes; reserved footer spacing and minimize/drag allow access to underlying controls. It is an overlay by design, not a promise that it can never obscure any content. No AI provider or assessment changes.

Acceptance: compare 320/360/390/430px phones, tablet and desktop; verify the hero art is larger, no horizontal overflow, all quiz/feature destinations accessible, robot remains floating while scrolling, tap opens chat, drag does not accidentally open chat, minimize/re-expand, conversation submit, keyboard and rotation, Escape/close, and WebGL fallback. Real-device/Zalo WebView visual and keyboard acceptance remains separate from the standard CI.
