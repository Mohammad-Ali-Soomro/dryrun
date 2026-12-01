# DryRun Mobile & Tablet QA Checklist

Target viewports verified via automated browser & Playwright E2E checks:

- **Phone**: `390 x 844` (iPhone portrait)
- **Tablet + Stylus**: `1024 x 1366` (iPad Pro portrait) and `1194 x 834` (landscape) with `pointerType: "pen"`

## 1. Phone (`390x844`) Verification

| Check                                 | Expected Behavior                                                                                                                         | Status                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Logged-out landing `/`                | Hero, 20s Demo Video Slot, Start CTA, high-yield cards, and 16 courses stack cleanly with `scrollWidth <= innerWidth`                     | Verified (`tests/e2e/smoke.spec.ts`) |
| PWA Installability                    | `/manifest.webmanifest` returns `display: "standalone"`, `#0F1115` theme, `192x192` + `512x512` PNG icons, Apple touch icon, and `/sw.js` | Verified (`tests/e2e/smoke.spec.ts`) |
| Whiteboard + Urdu Captions            | Dotted `#FBFAF6` paper fits cleanly within 390px; Nastaliq Urdu RTL subtitle bar remains docked above VoiceDock                           | Verified                             |
| Touch targets & Steps sheet           | Top bar icons, PenToolbar pill, VoiceDock mic (`>= 44px`), and modal Steps sheet fit without clipping                                     | Verified                             |
| Text-only fallback & Cost guard       | Typing a question works with VoiceDock fallback toggle (`Keyboard` icon) + Web Speech API TTS; usage meter tracks limits                  | Verified                             |
| Session Replay `/session/[id]/replay` | Timeline scrubber, `1x`/`1.5x`/`2x` controls, and subtitle toggle render with zero horizontal scroll and zero console errors              | Verified                             |

## 2. iPad + Apple Pencil (`1024x1366`) Verification

| Check                               | Expected Behavior                                                                                                                        | Status                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Ink Surface `touch-action`          | `InkLayer` SVG applies `touch-action: none` inside active `[data-student-zone]` regions and full paper when `freeDraw` is active         | Verified (`tests/e2e/smoke.spec.ts`)   |
| Stylus input (`pointerType: "pen"`) | `pointerdown`/`pointermove`/`pointerup` with `pointerType: "pen"` renders smooth `perfect-freehand` ink paths without scrolling the page | Verified (`tests/e2e/smoke.spec.ts`)   |
| Palm Rejection (`shouldRejectPalm`) | Finger `touch` events while Apple Pencil is active or within `350ms` after pen-up are ignored (`src/components/board/InkLayer.tsx`)      | Verified in code + touch pointer logic |
| Typed fallback + Pen toggle         | Students without stylus can switch PenToolbar to `Typed answer tool` (`Aa`) and submit step cleanly                                      | Verified                               |
| Accessibility                       | Keyboard Tab focus outlines, `Escape` dismissal, `<MotionConfig reducedMotion="user">`, and `aria-live="polite"` captions                | Verified                               |
