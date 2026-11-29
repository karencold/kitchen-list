# Kitchen List

Open-source, local-first shopping list PWA for people who plan meals with an AI assistant. The AI writes the list in a markdown checklist format. The app imports it, works offline in the store, and exports the result back to the AI. The app contains no LLM and no API keys.

The full spec is in `SPEC.md`. **Read the relevant section before implementing anything.**

**Current scope: Phase 1 only (local PWA).** Do not create `apps/server`. Do not add any backend, sync, MCP, accounts, analytics or LLM calls. The Phase 2 section of the spec exists only so that Phase 1 stays compatible with it.

## Stack

- pnpm workspaces, TypeScript `strict`, Node.js (current LTS) for tooling
- Web: Vue 3 (`<script setup>`) + Pinia + Vue Router + Vite + VueUse
- Storage: IndexedDB via `idb`
- PWA: `vite-plugin-pwa` (Workbox `generateSW`)
- Validation: Zod
- Tests: Vitest
- CI/CD: GitHub Actions → GitHub Pages, served at `https://list.karencold.com`

## Layout

```
apps/web/          Vue 3 PWA
packages/shared/   types, zod schemas, applyOp, parseList/serializeList,
                   parseItemLine, units, normalizeName, format keywords (en/ru)
```

## Commands

Create these scripts in the root `package.json` when scaffolding:

```
pnpm dev          # vite dev server
pnpm test         # vitest, all workspaces
pnpm typecheck
pnpm lint
pnpm build
pnpm preview      # serve the production build (test PWA/offline here)
```

## Hard rules

- **No network.** Apart from loading the app, nothing leaves the device. No fetch to third parties, no fonts or CDNs at runtime: bundle everything.
- **One reducer.** Every state change is an op applied through `applyOp(state, op)` in `packages/shared` and appended to the `ops` store. Components never mutate persisted state directly.
- **The format is the contract.** `parseList` and `serializeList` live in `packages/shared` and must keep the round-trip invariant (SPEC §5). Any change to the format needs tests first.
- **Tolerant parsing, no guessing.** Unparseable lines are shown as skipped in the import preview, never silently dropped or "fixed".
- **The user's choices win.** An existing product keeps its section even if an imported heading says otherwise.
- **Base units only** (`g`, `ml`, `pcs`) in storage. Convert only in the display formatters.
- **Client-generated UUIDs** for all entities, and an `op_id` on every op.
- **i18n:** all UI strings go in `apps/web/src/i18n/{en,ru}.ts` through the typed `t()`. The parser recognizes units and keywords in both languages, regardless of the UI locale.
- **Service worker:** precache the app shell. Updates go through the "new version" banner, with no auto-reload.
- **Domain:** production is `https://list.karencold.com` (GitHub Pages + custom domain). Use `base: "/"`, manifest `start_url`/`scope` `"/"`, and keep `apps/web/public/CNAME` = `list.karencold.com`. Never link the `github.io` URL. The origin is final, because local data is bound to it.
- **CSP:** the production build injects the CSP meta tag from SPEC §7 (`connect-src 'self'` in Phase 1). Do not loosen it in Phase 1. Do not inject it in dev.
- **Open-source hygiene:** MIT license, no secrets, no tracking. Update the README when a user-visible feature lands. Code, comments and commit messages are in English.

## PWA / mobile gotchas

- `viewport-fit=cover`, `env(safe-area-inset-*)` padding, `overscroll-behavior: none` on the list scroller.
- In standalone mode there is no browser back button, so every sub-screen needs an in-app back button.
- Tap targets are ≥ 48 px. Ignore swipes that start within 24 px of the screen edge.
- `navigator.vibrate?.()` behind feature detection (a no-op on iOS).
- `navigator.clipboard.readText()` works only on a user gesture, and iOS shows a paste prompt. Always offer a textarea fallback.
- iOS: links do not open the installed app, and Safari storage is separate from the installed app (SPEC §5 URL import).
- Test install and offline behavior from `pnpm preview` and from `https://list.karencold.com`, not only from the dev server.

## Workflow

- Before a feature, read its SPEC section and list the files you will touch.
- Start in `packages/shared` with tests (parser, units, reducer), then the UI.
- Run `pnpm typecheck && pnpm test` before calling a task done.
- Bump `schema_version` and write a migration when the IndexedDB structure changes.
- Ask before adding any dependency not listed in Stack. No UI kits, no i18n libraries, no extra state libraries.

## Build order (Phase 1)

1. Monorepo scaffold, Vite + `vite-plugin-pwa`, CI (typecheck + test), GitHub Pages deploy workflow with `CNAME` for `list.karencold.com`, CSP meta injection in build, MIT license, README skeleton
2. `packages/shared`: `normalizeName`, units, `parseItemLine` (en/ru) + tests
3. `packages/shared`: `parseList` / `serializeList` + round-trip and messy-input tests (SPEC §10)
4. `packages/shared`: data types, op schemas, `applyOp` + tests per op type
5. Web: IndexedDB persistence (state + op log + meta), Pinia store wired to `applyOp`, default section seed
6. Web: list screen (sections, tap/swipe, edit sheet, add field with autocomplete, frequent chips)
7. Web: import (paste, clipboard, preview, merge, undo) and export (copy list, copy result, share), plus «copy AI instructions»
8. Web: finish trip, sections screen, history
9. Web: settings (language, backup JSON export/import, about), i18n en/ru
10. PWA: manifest + icons, update banner, install onboarding, URL hash import, `share_target`
11. README: live URL, phone install, AI instructions, screenshots/GIF, roadmap
