# Kitchen List — Phase 1 implementation plan

Based on `SPEC.md` (draft v0.4) and `CLAUDE.md`. Scope: Phase 1 only (local PWA). Written 2026-11-29.

Local toolchain found: Node 24.12 (LTS line), pnpm 12.23, git 2.52, gh 2.90.

## Progress

| Step | Status | Notes |
|---|---|---|
| 0. Spec gaps | Done 2026-11-29 | G1–G17 folded into SPEC.md v0.5. The optional instruction rewording in G10 is **not** applied (still your call). |
| 1. Scaffold, CI, deploy | Done 2026-11-29 | See "Step 1 notes" below. Committed in `0be5f36`. |
| 2. normalizeName, units, parseItemLine | Done 2026-11-29 | See "Step 2 notes" below. Committed in `0be5f36`. |
| 3–11 | Done 2026-11-29 (code) | See "Steps 3–11 notes". Committed in `e66493d`. What's left needs you: see "Still open" below. |
| Row menu button | Done 2026-11-29 | Each list row has a ⋮ button that opens the item's edit sheet; long press and right click still do. Committed in `9123cdd`. |
| Publish | Done 2026-11-29 | Public repo `karencold/kitchen-list`; CI passes on GitHub. Pages: source GitHub Actions, custom domain `list.karencold.com`, certificate issued, HTTPS enforced. DNS `CNAME list → karencold.github.io`. The live site serves the current build (CSP meta, service worker, manifest, 404 fallback checked with curl). |

**Still open (needs you)**
- Verify `karencold.com` in the GitHub account settings (Pages → Add a domain, TXT record). Prevents takeover of the subdomain.
- Recheck that `http://list.karencold.com` redirects to `https://`. Right after HTTPS was enforced it still answered 200 over plain HTTP (GitHub rolls the setting out gradually).
- In a browser on `https://list.karencold.com`: no CSP violations in the console, the service worker activates, the app loads in airplane mode. Then deploy a second time to see the update banner (SPEC §10).
- `LICENSE` copyright holder ("Kitchen List contributors" for now).
- Real-device checks: install + standalone launch on Android and iOS, notch/home indicator, swipe, long press and the ⋮ button on touch, Android share target, iOS clipboard prompt, backup export/import, airplane mode on the production URL.
- 5 real assistant answers (en + ru) as fixtures for the "no unparsed lines" acceptance check.
- The optional AI-instruction rewording from G10 (not applied).

**Steps 3–11 notes**
- **Tests:** 265 in `shared` + 16 in `web` (store against fake IndexedDB, hash import, i18n parity). Round-trip property over 1,500 generated messy documents per run; a one-off 50,000-document run also passed.
- **Bugs found by tests and fixed:** a trailing `:` hid the quantity; a range at the end left a leading quantity in the name (unstable re-import); the em dash after a name ending in a digit was taken for a range; imported items shared one timestamp, so in-section order followed random UUIDs instead of the paste (fixed by `client_ts + n ms`).
- **Bugs found in the browser and fixed:** `#import=` links never imported (the router read the URL before the startup code ran; now a router guard, which also handles in-app hash changes); bottom-bar buttons weren't centered; Escape closed every stacked sheet; edit-sheet inputs had no accessible names; the merge toast showed the typed text instead of the product name.
- **Verified in the browser (`pnpm preview`, Chromium):** first run seeds sections; import preview (sections, merges, checked, skipped) → import → undo; hash import on load and in-app; tap, mouse swipe, right-click edit; add with autocomplete and merge; finish → result text → manual-copy fallback when the clipboard is blocked; history and re-add; section reorder by button and drag; en/ru switch persists; update banner appears for a new build, never auto-reloads, reloads on tap; offline load of `/history` and `/sections` with the server stopped; zero CSP violations (buffered `ReportingObserver`); 375 px light and dark.
- **Not verified here:** backup export (it's a file download) and import (file picker) were tested only in unit tests; `navigator.share` paths (not available in this browser); `beforeinstallprompt` and the iOS install steps.
- Zod's `json-schema.org` strings are allowlisted in `check-dist` (they're `$schema` identifiers, never fetched). The main bundle is ~96 KB gzipped, Zod is a large part of it; `zod/mini` could shrink it later.
- Screenshots for the README are in `docs/screenshots/`, taken from `pnpm preview` at 375 px.

**Step 1 notes**
- **TypeScript is pinned to `~6.0.3`**, not 7.0: `typescript-eslint` 8.74 supports only TypeScript < 6.1. Revisit when it supports 7.
- Versions: Vite 8.4, Vue 3.5, vite-plugin-pwa 2.0, Vitest 5.1, ESLint 10, `@types/node` 24 (matches `.nvmrc`).
- **Zod + CSP verified in a production build:** the default JIT logs a `script-src eval` violation on the first object parse; `z.config({ jitless: true })` removes it. Step 4 must set it in `packages/shared` before any schema is used.
- Zod's bundle contains `json-schema.org` strings, which `check-dist` flags. Step 4: allowlist it with a reason, or check whether `zod/mini` avoids it.
- Verified in the browser on `pnpm preview`: the exact CSP is present, the SW activates and precaches the shell (`404.html` excluded), the console is empty, and with the server stopped both `/` and `/settings?x=1` load offline.
- `check-dist` verified negatively: a loosened `connect-src` fails the build.
- A minimal i18n module (`t()`, `useI18n()`, en/ru with a type-checked key set) moved up from step 6, so the one placeholder string already goes through `t()`.
- `LICENSE` says "Kitchen List contributors" until you give me a name. The repo/GitHub URL isn't referenced anywhere yet.
- `pnpm lint` runs with `--max-warnings 0`. Two pure-formatting Vue rules are off (`singleline-html-element-content-newline`, `max-attributes-per-line`).
- `.claude/` is gitignored; it holds the local preview launch config.

**Step 2 notes**
- Files: `packages/shared/src/{locale,normalize,units,keywords}.ts`, `src/format/parseItemLine.ts`, a test file beside each, `test/prng.ts` (seeded PRNG, reused in step 3).
- 162 tests: every unit and pack word, the §10 messy inputs, ranges, notes, status keywords, and a 3000-case seeded check that `formatQuantity` output always parses back to the same base value in both locales.
- Mutation-checked: making pack words prefixes, removing the spaced-range rule, removing the last-segment keyword check, or removing NFC each fails the intended tests.
- Format decisions added to SPEC.md §4–5 (tests first): NFC in `normalizeName`; pack words as whole words, including пачек/банок (the spec's `can*`/`пачк*` prefixes broke "2 candy bars" and missed the genitive plural); `2 - 3 шт` is a range, not a note separator; quantity must be > 0; units outside the table are not guessed (`10 штук` stays in the name); leading/trailing `: ; , – —` trimmed from names (handles «— молоко» bullets); ru result title «Итог покупок».
- Possible later extension, not done: word units (`штук`, `грамм`, `литр`) and `2 × 0,5 л`. They need a spec change first.

---

## 0. Before coding

### 0.1 Spec gaps — proposed rules to fold into SPEC.md first

The spec is detailed, but these points are either missing or would break an acceptance criterion if implemented literally. Each row has a proposed default; once approved, they go into SPEC.md (with tests first, per the "format is the contract" rule).

| # | Gap | Proposed rule | § |
|---|---|---|---|
| G1 | **History can't render a result.** `trips` stores only `started_at/finished_at`, but at finish unavailable items return to pending (losing their trip link) and not-bought items were never linked. «Скопировать итог» from History and Phase 2 `get_last_trip` both need "bought / not in store / not bought". | Add `trips.lines`: a snapshot written by `trip.finish` — `{product_id, name, section_name, quantity, unit, note, outcome: taken \| unavailable \| pending}[]`. History and re-add read from it. | 4, 6 |
| G2 | **No item order inside a section.** `items` has no creation time. | Add `items.created_at`; rows sort by it, so the AI's order within a section is kept. | 4 |
| G3 | **No op catalogue.** Only `items.import` is named. | The catalogue in §1.2 below. | 2, 4 |
| G4 | **No way back from "not in store".** Only tap→taken and swipe→unavailable are defined. | pending ⇄ taken by tap; pending ⇄ unavailable by swipe left; unavailable → taken by tap. Unavailable rows stay in their section, dimmed, with the label. | 6 |
| G5 | **`normalizeName` order leaves double spaces.** Stripping punctuation *after* collapsing whitespace turns "Dairy & eggs" into "dairy  eggs". | lowercase → `ё`→`е` → punctuation (except `%`) → space → collapse whitespace → trim. | 4 |
| G6 | **Unavailable item with a note doesn't round-trip.** `Tomatoes 500 g — ripe — not in store` would parse as note "ripe — not in store", status pending. | Split the note at the *first* separator; if the *last* dash segment (or a trailing `(…)`) is a status keyword, set `unavailable` and drop that segment. Serializer always puts the keyword last. | 5 |
| G7 | **Marked lines vs section rules.** Is `- [ ] Dairy:` a section? | Bold-line and trailing-colon section rules apply only to lines **without** a list marker. A marked line is always an item. | 5 |
| G8 | **Empty sections from import.** Rule 3 creates every unknown heading, but if all its items match existing products (rule 4), the new section stays empty. | Create an unknown section only if at least one *new* product lands in it. Items before any heading → existing product's section, else fallback. | 5 |
| G9 | **Merge edge cases.** Rule 5 is silent on missing quantities. | null + x → x; x + null → x (no note); null + null → no change; same base unit → sum; different base units → keep existing, append raw text to note with `; `. Merge targets: items that are `pending` **or** `unavailable` (status unchanged). Duplicates inside one paste merge the same way. Manual add uses the same rules. | 5 |
| G10 | **Re-importing carried-over items doubles them.** After finish, not-bought items stay on the list. The AI instruction says "keep not-bought items for next time", so the next AI list repeats them, and rule 5 sums: `Tomatoes 500 g` becomes `1 kg`. | Preview shows each merge explicitly ("Яйца 10 шт + 5 → 15 шт") and every row has a skip toggle (this also handles stray chatter lines). Optionally change the instruction to: "The app keeps not-bought items. In the next list, include only new items unless I ask for the full list." The §10 round-trip check is done into an empty list. | 5, 10 |
| G11 | **Unparseable is undefined** when every non-empty line counts as an item. | Skipped = checked items (unless toggled) + lines > 120 chars + lines whose name is empty after parsing (`500 g`, `—`, `- [ ]`). Fence lines, HRs, blank lines and the title are ignored silently. Content *inside* code fences is parsed (assistants often wrap lists in ```` ```markdown ````). | 5 |
| G12 | **Exact quantity round-trip.** `1/3 kg` = 333.333… g would not survive display rounding. | Parse rounds base values to 0.01. The formatter uses kg/l only when value ≥ 1000 and the conversion is exact to 2 decimals, otherwise g/ml. Sums are re-rounded. | 5 |
| G13 | **Common Russian forms.** `10 шт.`, `200 гр.` (trailing dot) and `Молоко 3,2%` (not a quantity) aren't covered. | Units accept a trailing `.`; a number followed by `%` is never a quantity; a bare number must be its own token (`7up` stays a name). | 5 |
| G14 | **Backup restore vs "every change is an op".** | Restore emits a `state.replace` op with the Zod-validated state. One reducer path, and Phase 2 can treat it as "needs snapshot". | 6, 7 |
| G15 | **Routing on GitHub Pages.** Pages has no SPA fallback, and `#import=` takes the hash, so hash routing is out. | `createWebHistory`; the build copies `index.html` → `404.html`; Workbox `navigateFallback: index.html`. `share_target` action `/import` (GET, `text`/`title`/`url`). Strip the query and hash with `history.replaceState` right after reading. | 5, 7 |
| G16 | **Russian AI instruction template** isn't written. | Draft in §1.6 below, for your review. | 5 |
| G17 | **Imported `unavailable` lines** (re-importing a result). | Keep the parsed status, so the round-trip holds. The user taps or swipes to change it. | 5 |

### 0.2 Facts that differ from what the docs assume

- **`CNAME` with Actions deploys:** when Pages publishes from a custom GitHub Actions workflow (`actions/deploy-pages`), GitHub ignores the `CNAME` file. The domain lives in repo Settings → Pages and persists across deploys. Keep `apps/web/public/CNAME` anyway (hard rule, harmless), but the setting is what actually keeps the domain.
- **`useSortable` isn't in `@vueuse/core`.** It's in `@vueuse/integrations` and needs `sortablejs` as a peer dependency (see 0.3).
- **Zod 4 and CSP:** Zod 4's JIT probes `new Function("")`. Under our CSP (no `unsafe-eval`) that logs a violation, which would fail the "no CSP violations" check. Set `z.config({ jitless: true })`. **Verified in step 1** (see Progress).
- **JS `\b` is ASCII-only, even with the `u` flag**, so `\bл\b` never matches Cyrillic. Use `(?![\p{L}\p{N}])` lookarounds in the unit regexes.
- **Clipboard and share need the user gesture to still be live.** On iOS, `clipboard.writeText` or `navigator.share` after an `await` on IndexedDB fails. Keep the state in memory so export text is built synchronously inside the click handler.
- **Secure context:** `crypto.randomUUID`, service workers and the clipboard need HTTPS or localhost. Opening `pnpm preview --host` on a phone via a LAN IP breaks all three. Test phones on the production URL (or an HTTPS tunnel), and add a `getRandomValues`-based UUID fallback.
- **Safari tab storage can be evicted** after 7 days without use (ITP). Installed home-screen apps are exempt. This is one more reason for the install onboarding and the 30-day backup reminder.
- **`share_target` uses GET, so the shared text is in the query string.** It's served from the SW precache (`share_target` only exists for installed apps, which have the SW), so it never reaches GitHub. Strip it from the URL immediately.

### 0.3 Dependencies — need your OK (CLAUDE.md: "ask before adding")

Covered by the Stack, no question: `vue`, `vue-router`, `pinia`, `@vueuse/core`, `idb`, `zod`, `vite`, `vite-plugin-pwa`, `vitest`, `typescript`.
Tooling implied by the Stack and `pnpm typecheck/lint`: `@vitejs/plugin-vue`, `vue-tsc`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-vue`, `globals`, `@types/node`.

**Asking:**

| Package | Why | Alternative |
|---|---|---|
| `@vueuse/integrations` + `sortablejs` (+ `@types/sortablejs`) | `useSortable` for section drag-reorder, as SPEC §3 names | Hand-rolled pointer-events drag handle (more touch edge cases) |
| `fake-indexeddb` (dev) | Test persistence, pruning and migrations in Vitest | Only manual testing of the DB layer |
| `@vite-pwa/assets-generator` (dev) | Render 192/512/maskable/180 PNGs from one SVG | You supply the PNGs |

Not needed: `fast-check` (a ~20-line seeded generator covers the property-style tests), component-test libraries (logic stays in `shared` and composables).

### 0.4 Only you can do

1. ~~Create the GitHub repo (proposed name `kitchen-list`) on the account that owns `<user>.github.io`.~~ Done 2026-11-29: `karencold/kitchen-list`, public. `SOURCE_URL` matches it.
2. ~~DNS: `CNAME list → <user>.github.io`.~~ Done 2026-11-29.
3. ~~Repo Settings → Pages: Source = **GitHub Actions**, custom domain `list.karencold.com`, **Enforce HTTPS**.~~ Done 2026-11-29. Still open: verify the domain in account settings (prevents takeover).
4. Tell me the copyright holder name for `LICENSE`.
5. Later: paste 5 real assistant answers (en + ru) that follow the instruction. They become test fixtures for the §10 "no unparsed lines" check.
6. Real-device checks on Android and iOS (§3).

I won't commit or push until you ask.

---

## 1. Architecture

### 1.1 Data flow

```
UI event → action creator (web store: ids, client_ts, calls shared planner)
        → op {op_id, type, payload, client_ts}
        → applyOp(state, op)  [shared, pure]  → next state (in memory, shallowRef)
        → persist queue: one IDB transaction = changed rows (diff by reference) + op append + prune to 500
```

- **The reducer is pure and deterministic.** It never calls `Date.now()` or `randomUUID()`. All ids come in the payload and all timestamps come from `op.client_ts`. Phase 2's server can replay ops byte-for-byte.
- **Planners** (`planAdd`, `planImport`, `invertImport`) are pure functions in `shared` that turn intent + state into a fully resolved payload: new ids, matched products, merge before/after values. The reducer only applies resolved payloads, so it never re-runs matching.
- **State shape:** `{ sections, products, aliases, items, trips }`, each a `Record<id, Entity>`, updated immutably. Persistence diffs each map by reference (`prev[id] !== next[id]`). That's cheap at shopping-list scale, and nothing has to track dirty rows by hand.
- **Timestamps:** ISO 8601 UTC strings (readable backups, SQLite-friendly in Phase 2).

### 1.2 Op catalogue

| Type | Payload | Effect |
|---|---|---|
| `sections.seed` | `sections[]` | First run; no-op if any section exists |
| `section.add` | `id, name` | Inserted right before the fallback |
| `section.rename` | `id, name` | |
| `sections.reorder` | `ids[]` (all) | Rewrites `sort_order`; the fallback may move too |
| `section.delete` | `id` | Its products move to the fallback; refused for the fallback |
| `product.update` | `id, section_id?, default_unit?` | Edit sheet "section" |
| `item.add` | `item`, optional new `product` + `alias` | Manual add, chips, History re-add |
| `item.update` | `id, quantity?, unit?, note?` | Edit sheet; also a merge on manual add |
| `item.set_status` | `id, status, trip_id?` | `trip_id` required for `taken`; creates the trip lazily |
| `item.delete` | `id` | Sets `deleted_at` |
| `items.import` | `sections[], products[], aliases[], items[], merges[{item_id, before, after}]` | Fully resolved by `planImport` |
| `items.import_undo` | `import_op_id`, inverse from `invertImport` | Removes the created items, restores merge `before` values, drops products, aliases and sections created by that import if nothing else uses them |
| `trip.finish` | `trip_id` | Writes `lines` snapshot, sets `finished_at`, unavailable → pending, `use_count++` and `last_used_at` for taken products |
| `state.replace` | full validated state | Backup restore |

All op payloads have Zod schemas (a discriminated union), reused for backup validation and Phase 2 sync.

### 1.3 Parsing pipeline (`packages/shared/src/format/`)

`parseList(text) → { sections: [{name, items[]}], skipped: [{line, lineNo, reason}] }`

1. Split lines (`\r?\n`). Ignore blank lines, HRs and fence lines.
2. `##`–`######` heading → section. `#` → title if the next non-empty line is a heading or the text starts with a result-title keyword (en/ru), otherwise a section. Strip `**` and a trailing `:` from section names.
3. Marked line (`- [ ]`, `- [x]`, `-`, `*`, `•`, `1.`, `1)`, emoji, or a marker + checkbox combo) → item.
4. Unmarked line: entirely bold → section; ends with `:` and has no quantity → section; otherwise an item.
5. Item: > 120 chars → skipped. Otherwise `parseItemLine`; an empty name → skipped.

`parseItemLine(text) → { name, quantity, unit, note, status }`:
1. Split at the first ` — ` / ` – ` / ` - ` → name part + dash note.
2. Loop on the name part: strip a trailing `(…)` into the note, then take a quantity from the end (range first, then `NUMBER UNIT?`), until stable. If there's still no quantity, try the start.
3. Pack words → `pcs`, and the word goes into the note. A range → no quantity, the raw range goes into the note.
4. Status keyword in the last note segment → `unavailable`, and it's removed from the note.
5. Note = `[pack word, range, paren note, dash note]` joined with `, `.

Expected results for the §10 messy inputs (these become tests):

| Input | name | qty | unit | note | other |
|---|---|---|---|---|---|
| `* молоко 2л` | молоко | 2000 | ml | | |
| `1. eggs 10` | eggs | 10 | pcs | | |
| `**Овощи:**` | — | | | | section «Овощи» |
| `сыр (тильзитер) 300г` | сыр | 300 | g | тильзитер | |
| `✅ хлеб` | хлеб | | | | checked → skipped by default |
| `0,5 л сливки` | сливки | 500 | ml | | |
| `Tomatoes 500 g — ripe — not in store` | Tomatoes | 500 | g | ripe | unavailable |
| `Яйца 2-3 шт` | Яйца | | | 2-3 шт | |
| `Молоко 3,2% 1 л` | Молоко 3,2% | 1000 | ml | | |
| `Фасоль 2 банки` | Фасоль | 2 | pcs | банки | |

### 1.4 Round-trip testing

- Hand-written states for `parseList(serializeList(state))` in both locales, all statuses, notes with dashes, sections in user order.
- Property-style: a seeded PRNG generates messy lines → `parseList` → state → `serializeList` → `parseList`, asserting equality with the first parse (idempotence). The generated domain is exactly "names that the parser itself produces", which is the domain the invariant can promise.
- A fixture folder of real assistant answers (0.4 #5).

### 1.5 i18n

- `apps/web/src/i18n/en.ts` is the source of truth (`as const`). `ru.ts` is typed `Record<keyof typeof en, string>`, so a missing key fails typecheck. `t(key, params)` interpolates `{n}`; plurals use `Intl.PluralRules` (built in, no library).
- Format data (units, status keywords, result title, default sections, AI instruction template) lives in `packages/shared`. It's part of the format contract and Phase 2's server will need it. UI chrome stays in `i18n/`.
- Switching the UI language does not rename sections (they're user data).

### 1.6 Russian AI instruction (draft, please review)

```
Когда я прошу список покупок, отвечай ТОЛЬКО markdown-чеклистом в точно таком формате, без другого текста:

## <Отдел>
- [ ] <Продукт> <количество> <единица> — <необязательная заметка>

Правила:
- Используй только эти отделы, в этом порядке: {sections}. Если ничего не подходит, используй «{fallback}».
- Названия продуктов: короткие, общие, на русском, в той форме, как обычно пишут в списке покупок; без брендов, если я не прошу.
- Единицы: г, кг, мл, л, шт. Если количество неизвестно, не указывай его.
- Объединяй повторы.

Когда я вставляю итог покупок в том же формате:
- [x] = куплено; «[ ] … — нет в магазине» = не было в наличии; просто [ ] = ещё не куплено.
- Предложи замены для того, чего не было, если это уместно, и сохрани некупленное на следующий раз.
```

`{sections}` is rendered as a quoted, comma-separated list (`«Овощи и фрукты», «Хлеб и выпечка», …`) so a section name containing `&` or `,` stays unambiguous.

### 1.7 Enforcing the hard rules in tooling

- ESLint `no-restricted-globals`: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` in `apps/web` and `packages/shared`.
- ESLint `no-restricted-imports`: `idb` and `src/db/*` only from `src/db/` and `src/stores/`, so components can't write persisted state.
- `scripts/check-dist.mjs` in CI after build: the exact Phase 1 CSP meta is in `index.html` and `404.html`, `CNAME` exists, no third-party URLs in the JS bundles (allowlist: the GitHub link in About).

---

## 2. Steps (CLAUDE.md build order)

Each step ends with `pnpm typecheck && pnpm lint && pnpm test` green.

### Step 1 — Scaffold, CI, deploy
**Files:** `package.json` (scripts `dev/test/typecheck/lint/build/preview`, `packageManager`, `engines`), `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.nvmrc` (24), `.gitignore`, `.editorconfig`, `LICENSE` (MIT), `README.md` (skeleton), `packages/shared/{package.json,tsconfig.json,vitest.config.ts,src/index.ts}`, `apps/web/{package.json,tsconfig.json,vite.config.ts,index.html,src/main.ts,src/App.vue,src/env.d.ts,public/CNAME}`, `apps/web/build/{csp.ts,spa404.ts}`, `scripts/check-dist.mjs`, `.github/workflows/ci.yml`.
- `shared` is consumed as TS source (`exports` → `src/index.ts`), with no build step.
- CSP plugin: `transformIndexHtml`, `apply: 'build'`, the exact §7 string.
- `vite-plugin-pwa` from day one with `registerType: 'prompt'`, `injectRegister: false` (registration through `virtual:pwa-register/vue`, never an inline script, because of CSP). Placeholder manifest.
- `index.html`: `viewport-fit=cover`, system font stack, no external assets.
- `ci.yml`: job `check` (install, typecheck, lint, test, build, check-dist) on PR and push; job `deploy` (`needs: check`, `main` only) with `configure-pages` → `upload-pages-artifact` (`apps/web/dist`) → `deploy-pages`.
- `git init`.

**Done when:** all six scripts work; `dist/` has the CSP meta, `CNAME`, `404.html`; `pnpm preview` shows an empty shell with no console errors.

### Step 2 — normalizeName, units, parseItemLine
**Files:** `packages/shared/src/{normalize.ts,units.ts,keywords.ts}`, `src/format/parseItemLine.ts`, tests beside them.
- `units.ts`: unit table (§5) + trailing dot, pack words, number parsing (comma/dot, `a/b`), ranges, `%` guard, rounding (G12), `formatQuantity(q, unit, locale)` for display and the serializer.
- `keywords.ts`: en/ru status keywords and variants (`not in store`, `not available`, `out of stock` / `нет в магазине`, `нет в наличии`, `не было`), result titles.

**Tests:** table-driven en/ru cases, including every row in §1.3 and G13.

### Step 3 — parseList / serializeList (+ instruction builder)
**Files:** `src/format/{types.ts,parseList.ts,serializeList.ts,instructions.ts}`, `test/gen.ts` (seeded PRNG), `test/fixtures/*.md`.
- `serializeList(view, {locale, kind: 'list' | 'result', date?})`: sections in order, empty ones skipped, `[x]`/`[ ]`, keyword last (G6).
- `buildAiInstructions(sections, locale)`: the en template from §5 and the ru draft from §1.6.

**Tests:** the §5 examples (3 items / 2 sections), §10 messy inputs, skipped reasons (G11), title detection, fences, hand round-trips, generated idempotence (~1000 seeded cases), "an answer written to the instruction parses with 0 skipped".

### Step 4 — Types, schemas, applyOp, planners
**Files:** `src/model/{types.ts,schemas.ts,defaults.ts}` (default sections en/ru), `src/ops/{types.ts,applyOp.ts}`, `src/planning/{planAdd.ts,planImport.ts,invertImport.ts}`, `src/selectors.ts` (list view grouped by section, taken group, frequent products, alias prefix search ranked by `use_count`).

**Tests:** one suite per op type. Purity (deep-frozen input), determinism. The import cases: alias hit keeps the product's section, unknown section placement (G8), merges (G9) including «яйца 5» onto «Яйца 10 шт» = 15 шт, undo restores the exact prior state. `trip.finish` snapshot (G1) and unavailable → pending.

### Step 5 — Persistence + Pinia store
**Files:** `apps/web/src/db/{schema.ts,open.ts,repo.ts,migrations.ts}`, `src/lib/ids.ts`, `src/stores/{list.ts,meta.ts}`.
- DB `kitchen-list`, version = `SCHEMA_VERSION` 1. Stores as in SPEC §4 (+ G1/G2 fields). Unique index on `product_aliases.alias_norm`, indexes `items.trip_id`, `ops.client_ts`.
- Startup: load everything → state; empty → `sections.seed` in the detected locale; `navigator.storage.persist()` once; `meta.device_id`.
- Store: `state` as `shallowRef`, `dispatch(op)`, a serial persist queue, and action creators that call the planners. Components read getters and call actions only.

**Tests (fake-indexeddb):** dispatch → reopen → identical state; prune keeps the last 500 ops; seed runs once; a failed transaction leaves the DB unchanged.

### Step 6 — List screen
**Files:** `src/router.ts`, `src/i18n/{en.ts,ru.ts,index.ts}` (i18n starts here; the switcher comes in step 9), `src/styles/{tokens.css,base.css}`, `src/views/ListView.vue`, `src/components/{ScreenHeader,SectionGroup,ListRow,TakenGroup,AddField,FrequentChips,EditSheet,BottomSheet,Toast}.vue`, `src/composables/{useRowGestures,useHaptics,useToast}.ts`.
- `useRowGestures`: tap / swipe-left / long-press (`onLongPress`) with a direction lock so vertical scroll wins; ignore starts within 24 px of either edge; state machine G4.
- Add field: autocomplete on the name part as you type; Enter → `planAdd` (merge per G9, new product → fallback). Chips: top `use_count` products not already on the list.
- Light/dark tokens via `prefers-color-scheme`, safe-area padding, `overscroll-behavior: none`, rows ≥ 48 px, sticky «Закончить покупки» bar when taken ≥ 1.

### Step 7 — Import / export
**Files:** `src/views/ImportView.vue`, `src/components/{ImportPreview,SkippedList,UndoToast}.vue`, `src/composables/useShare.ts`, list header menu (copy list, copy AI instructions).
- Textarea always present; «Вставить из буфера» calls `readText()` inside the click handler; a failure falls back to the textarea with a hint.
- Preview grouped by section; «Пропущено: N» expandable; «импортировать и отмеченные» toggle; per-row skip; merge annotations (G10).
- Confirm → one `items.import` → 10 s «Отменить» toast → `items.import_undo`.
- `shareOrCopy(text)`: `navigator.share` if present, else clipboard, always a toast. Text built synchronously.

### Step 8 — Finish, sections, history
**Files:** `src/components/FinishSheet.vue`, `src/views/{SectionsView,HistoryView,TripView}.vue`.
- Finish sheet «Взято N · не было M · осталось K» → `trip.finish` → offer «Скопировать итог».
- Sections: drag reorder (`useSortable`, pending approval), rename, add, delete with a confirm; the fallback can't be deleted.
- History: finished trips newest first; trip detail from `lines`; «Скопировать итог»; tap a line → `item.add`.

### Step 9 — Settings, language, backup
**Files:** `src/views/SettingsView.vue`, `src/lib/backup.ts`, `src/components/BackupReminder.vue`.
- Language en/ru (`meta.locale`). «Скопировать инструкцию для ИИ». About + GitHub link. «Синхронизация (скоро)» placeholder.
- Backup export: `{app, schema_version, exported_at, state}` → `kitchen-list-YYYY-MM-DD.json` download. Import: file → Zod → confirm → `state.replace`. Sets `meta.last_backup_at`; the reminder banner shows after 30 days and is dismissible.

**Tests:** backup export → wipe → import gives a deep-equal state; malformed files are rejected with a readable error.

### Step 10 — PWA polish
**Files:** `vite.config.ts` (full manifest + `share_target`), `public/icons/*`, `index.html` (`apple-touch-icon`, light/dark `theme-color`), `src/components/{UpdateBanner,InstallOnboarding,IosHandoff}.vue`, `src/composables/{usePlatform,useHashImport}.ts`.
- Update banner from `useRegisterSW().needRefresh`; reload only on tap.
- Install onboarding when not standalone: `beforeinstallprompt` button (Chromium) or illustrated iOS steps + the storage-separation note; «Позже» = 14 days.
- `#import=`: base64url → UTF-8, ≤ 8 KB, Zod → preview → `replaceState`. iOS non-standalone Safari: «Скопируйте и вставьте в установленное приложение» + copy button, plus an option to import in this tab anyway.

### Step 11 — README
Live URL, a 1-minute try, phone install (Android/iOS), the AI instructions, screenshots/GIF (from `pnpm preview`), roadmap (Phase 2+). Updated incrementally from step 6 on, as features land.

---

## 3. Acceptance coverage (SPEC §10)

| Criterion | How |
|---|---|
| §5 example → 3 items / 2 sections | Test (step 3) |
| Messy inputs | Test (step 2–3, table in §1.3) |
| Result round-trip | Test (step 3) + manual into an empty list (G10) |
| Instruction has current sections, order, language | Test (step 3) |
| Real Claude answers import with no skipped lines | Fixtures from you (0.4 #5) + manual |
| Airplane mode after first load | Manual, `pnpm preview` + production |
| Install Android + iOS, standalone with icon | Manual, production URL |
| CSP meta + no violations | `check-dist` in CI + manual console pass |
| Update banner, no auto-reload | Manual: deploy twice |
| «яйца 5» + «Яйца 10 шт» = 15 шт | Test (step 4) |
| Finish trip → history, unavailable → pending | Test (step 4) + manual |
| Backup round-trip identical | Test (step 9) |
| en/ru UI; parser language-independent | Types (key parity) + tests |
| Notch / home indicator, light/dark | Manual on devices |
| Every mutation through `applyOp`, tests per op | Lint rule + step 4 suites |
| CI + deploy keeps the domain | CI run + Pages setting (0.2) |
| README contents | Step 11 checklist |

## 4. Main risks

- **Gesture conflicts** (tap vs swipe vs long press vs scroll, iOS edge-back). Mitigation: one composable with a direction lock, tested on real devices early in step 6.
- **Parser drift vs real AI output.** Mitigation: real-answer fixtures, and the preview never hides skipped lines.
- **iOS clipboard and share quirks.** Mitigation: synchronous text building, textarea fallback everywhere.
- **Origin is final.** Mitigation: deploy to `list.karencold.com` before sharing the link anywhere; never reference `github.io`.
