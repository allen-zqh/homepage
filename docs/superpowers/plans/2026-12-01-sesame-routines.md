# Sesame autonomous routines implementation plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax for tracking.

**Goal:** Let Sesame perform occasional coherent routines without taking control away from a visitor.

**Architecture:** Extend the existing Sesame animation clock with one countdown and the remaining steps of the current routine. Keep all transitions, manual and automatic, on the same bilingual renderer. Do not start any new timers.

**Tech stack:** Vanilla JavaScript, the existing two WebP sheets, Node's test runner.

**Spec:** [Approved interaction design](../specs/2026-12-01-sesame-routines-design.md)

## Global constraints

Retain all twelve manual actions, a name-only tooltip, and the original tab/reduced-motion and image-failure behavior. No new controls or images.

## Review focus

Rapid clicks renew the full 20 seconds; resuming a hidden tab does not catch up; reduced motion still allows manual changes; skipping an unavailable sheet does not lose classic routines; switching languages preserves the current action and its clock.

### Task 1: Schedule, interrupt and verify routines

- [x] In `tests/sesame.test.js`, advance the fixture's foreground clock; check initial idle, coherent full routines, quiet gaps, last-click priority, background and reduced motion, unavailable stories, and unchanged localized labels. Run `node --test tests/sesame.test.js` and verify the new behavior tests initially fail.
- [x] In `js/sesame.js`, select a ready routine after the first quiet period (12 seconds), then rest for 16–28 seconds between routines. Auto-play a nap followed by a stretch, a short run followed by a missed pounce, a tail game, or a peek out of the box. Use full animation cycles for story beats. On a click, discard pending steps, advance from the visible action, and restart a 20-second hold. Keep the existing manual fallback when only the classic sheet is loaded.
- [x] Update the controller cache key in `index.html` and the instructions in `README.md`. Run `node --test tests/*.test.js`, Python site tests and `git diff --check`; check the local preview. No push or deployment.
