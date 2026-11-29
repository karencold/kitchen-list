# Kitchen List — Specification

Status: draft v0.5 (local-first PWA on list.karencold.com + optional self-hosted sync server with MCP). v0.5 resolves the Phase 1 gaps found before implementation (PLAN.md §0.1).
License: MIT, open source on GitHub
App URL: **https://list.karencold.com**

---

## 1. Idea

A shopping list app for people who already plan meals with an AI assistant.

- **The AI does the thinking:** meal ideas, the shopping list, normalizing names, grouping by store section, reading receipts. It uses the subscription the user already has (Claude, or any other assistant).
- **The app does what chat is bad at:** a fast, one-handed list in the store that works offline, plus a clean result to hand back to the AI.
- **The app contains no LLM and no API keys.**

| Phase | What | Infra |
|---|---|---|
| **1** | **Local PWA:** list + import/export in a markdown checklist format + «copy AI instructions» | Static files on `list.karencold.com` (GitHub Pages + custom domain). Data never leaves the device |
| 2 | **Sync server + MCP:** Claude reads and writes the list directly through a custom connector; the same PWA on `list.karencold.com` optionally syncs with the user's own server | One small self-hosted server per person; the app URL does not change |
| 3+ | Recipes, meal plan, pantry, cooking mode as MCP tools; optional MCP App list inside Claude | Same server |

**Current scope: Phase 1.** Phase 2 is specified so that Phase 1 stays compatible with it.

---

## 2. Principles

- **Local-first.** In Phase 1 all data lives in IndexedDB on the device. There are no network calls besides loading the app.
- **One reducer.** Every mutation is an op applied through `applyOp(state, op)` in `packages/shared`. In Phase 2 the same reducer runs on the server, and the local op log becomes the sync queue. `applyOp` is pure and deterministic: every id is in the payload and every timestamp is the op's `client_ts`, so the reducer never reads the clock or generates ids.
- **One text format both ways** (§5): what the AI writes, the app imports; what the app exports, the AI reads. Round-trips are tested.
- **Deterministic parsing.** Tolerant parsing, but no guessing with AI inside the app.
- **Base units.** Quantities are stored in `g`, `ml` or `pcs`, and converted only for display.
- **Client-generated UUIDs** for every entity, and an `op_id` on every op.
- **Open-source hygiene.** No secrets, no tracking, no analytics. The README is updated with every feature.

---

## 3. Repo layout & stack

```
apps/web/          Vue 3 PWA                         (Phase 1)
apps/server/       Hono sync API + MCP server        (Phase 2 — do not create in Phase 1)
packages/shared/   types, zod schemas, applyOp, list format (parse/serialize),
                   parseItemLine, units, normalizeName, format keywords (en/ru)
```

pnpm workspaces, Node.js (current LTS) for tooling, TypeScript `strict`.

| Layer | Phase 1 |
|---|---|
| UI | Vue 3 (`<script setup>`) + Pinia + Vue Router + Vite + VueUse (`useSwipe`, `onLongPress`; `useSortable` from `@vueuse/integrations`, which needs `sortablejs`) |
| Storage | IndexedDB via `idb` |
| PWA | `vite-plugin-pwa` (Workbox `generateSW`) |
| Validation | Zod (backup import, URL import, future sync payloads), configured with `z.config({ jitless: true })`: its default JIT probes `eval`, which the CSP reports as a violation (§7) |
| Tests | Vitest |
| CI / hosting | GitHub Actions: typecheck + test on PR; deploy `apps/web` to GitHub Pages on `main` |

### Hosting & domain
- The production URL is **`https://list.karencold.com`**: GitHub Pages with a custom domain.
  - DNS: a `CNAME` record from `list` to `<github-user>.github.io`.
  - `apps/web/public/CNAME` contains `list.karencold.com`.
  - Repo Settings → Pages: source "GitHub Actions", custom domain `list.karencold.com`, "Enforce HTTPS" on. When Pages deploys from a custom Actions workflow, GitHub ignores the `CNAME` file, so this setting is what keeps the domain across deploys.
- The app lives at the root: Vite `base: "/"`, manifest `start_url: "/"` and `scope: "/"`, service worker scope `/`.
- Routing uses HTML5 history (`createWebHistory`), because the hash is reserved for `#import=` (§5). Pages has no SPA fallback, so the build copies `index.html` to `404.html` for deep links before the service worker is installed; after that, Workbox's `navigateFallback` serves them.
- **The domain is final before the link is shared with anyone.** IndexedDB, the service worker and the install are bound to the origin, so moving to another domain later would lose users' local data. The only way across would be a manual JSON backup/restore.
- The `karencold.github.io/<repo>` URL is not linked anywhere. The README and posts always point to `list.karencold.com`.
- Developers find the code on GitHub, and users only ever see `list.karencold.com`.
- Test install and offline behavior on the production URL, not only on localhost.

---

## 4. Data model (client, IndexedDB)

The object stores mirror future server tables. There is no `user_id`: the plan is one person per device in Phase 1 and one person per self-hosted instance in Phase 2.

| Store | Fields | Notes |
|---|---|---|
| `sections` | id, name, sort_order, is_fallback | exactly one fallback («Другое» / "Other"), cannot be deleted |
| `products` | id, name, section_id, default_unit, use_count, last_used_at | canonical display name |
| `product_aliases` | id, product_id, alias_norm, source (`import` \| `manual`) | unique `alias_norm` |
| `items` | id, product_id, quantity, unit, note, status (`pending` \| `taken` \| `unavailable`), added_via (`manual` \| `import` \| `mcp`), taken_at, trip_id, deleted_at, created_at, updated_at | `mcp` is reserved for Phase 2; rows sort by `created_at` within a section, so the AI's order is kept |
| `trips` | id, started_at, finished_at, lines | created lazily on the first `taken`, closed on finish; `lines` is the result snapshot written at finish |
| `ops` | op_id, type, payload, client_ts, synced | append-only log |
| `meta` | schema_version, device_id, locale, sync_config (Phase 2), onboarding flags | |

- **Op log in Phase 1:** with sync disabled, keep the last 500 ops and prune older ones. On the first sync in Phase 2, the client uploads a full snapshot and then streams ops.
- **Timestamps** are ISO 8601 UTC strings. Items created by one `items.import` get `client_ts + n ms` (n = position in the payload), so the pasted order survives: in-section order is `created_at`, then `id`, and ids are random UUIDs.
- **`meta`** holds per-device settings (`device_id`, `locale`, `first_run_at`, `last_backup_at`, `backup_reminder_dismissed_at`, `install_snoozed_until`, `persist_requested`). They are not list state: no ops, not in backups, never synced.
- **Backup file:** `{ "app": "kitchen-list", "format_version": 1, "exported_at", "state" }`, validated with Zod and the cross-entity checks in `stateProblems` (one fallback section, references resolve, unique aliases) before the confirm.
- **Trip snapshot:** `trip.finish` writes `trips.lines = [{ product_id, name, section_name, quantity, unit, note, outcome: taken | unavailable | pending }]` in section order. History, «Скопировать итог» and Phase 2's `get_last_trip` read it: at finish, unavailable items go back to pending and lose their link to the trip, and not-bought items never had one.
- **Default sections** are seeded on first run in the detected locale (`navigator.language` starting with `ru` → ru, otherwise en):
  - en: Produce · Bakery · Dairy & eggs · Meat & fish · Pantry · Frozen · Drinks · Snacks & sweets · Household · Other
  - ru: Овощи и фрукты · Хлеб и выпечка · Молочное и яйца · Мясо и рыба · Бакалея · Заморозка · Напитки · Сладкое и снеки · Бытовая химия · Другое
- **`normalizeName(s)`:** Unicode NFC → lowercase → `ё`→`е` → replace punctuation (except `%`) with a space → collapse whitespace → trim. NFC goes first so that «ё» typed as «е» + U+0308 (common in text copied on macOS/iOS) still matches. Punctuation goes before collapsing, otherwise "Dairy & eggs" becomes "dairy  eggs".

### Ops (Phase 1)

Envelope: `{ op_id, type, payload, client_ts }`, plus `synced` in the `ops` store. Payloads are fully resolved: pure planners in `packages/shared` (`planAdd`, `planImport`, `invertImport`) do the matching, the web store hands them fresh ids and the timestamp, and the reducer only applies the result. Every payload has a Zod schema (one discriminated union).

| Type | Payload | Effect |
|---|---|---|
| `sections.seed` | `sections[]` | First run; no-op if any section exists |
| `section.add` | `id, name` | Inserted right before the fallback |
| `section.rename` | `id, name` | |
| `sections.reorder` | `ids[]` (all sections) | Rewrites `sort_order`; the fallback may move too |
| `section.delete` | `id` | Its products move to the fallback; refused for the fallback |
| `product.update` | `id, section_id?, default_unit?` | Edit sheet |
| `item.add` | `item`, optional new `product` + `alias` | Manual add, chips, History re-add |
| `item.update` | `id, quantity?, unit?, note?` | Edit sheet; also a merge on manual add |
| `item.set_status` | `id, status, trip_id?` | `trip_id` is required for `taken` and creates the trip if it doesn't exist |
| `item.delete` | `id` | Sets `deleted_at` |
| `items.import` | `sections[], products[], aliases[], items[], merges[{ item_id, before, after }]` | One op per confirmed import |
| `items.import_undo` | `import_op_id` + the inverse from `invertImport` | Removes the created items, restores each merge's `before`, and drops the products, aliases and sections that import created if nothing else uses them |
| `trip.finish` | `trip_id` | Writes `lines`, sets `finished_at`, unavailable → pending, `use_count + 1` and `last_used_at` for taken products |
| `state.replace` | the full, validated state | Backup restore |

---

## 5. List format (the contract with the AI)

A markdown checklist with sections. It is the same format for import and export.

### Example: AI → app
```markdown
## Dairy & eggs
- [ ] Milk 1 l
- [ ] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — ripe, for salad
```

### Example: app → AI (result after a trip)
```markdown
# Shopping result · 2026-11-29
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon
```
Here `[x]` means bought, `[ ] … — not in store` means it was not available, and a plain `[ ]` means not bought yet.

### Parsing rules (`parseList(text)` in `packages/shared`)

**Sections**
- Lines with `##` or `###` headings (or deeper) are sections.
- A `#` heading is a section, unless the next non-empty line is also a heading or its text starts with a result-title keyword (en/ru). In that case it is a title and is ignored.
- A line that is entirely bold (`**Dairy**`, `**Dairy:**`) is a section.
- A line ending with `:` that has no quantity (`Dairy:`) is a section.
- The bold-line and trailing-colon rules apply only to lines **without** an item marker. A line with a marker is always an item.
- `**` and a trailing `:` are stripped from section names.

**Items**
- Item markers: `- [ ]`, `- [x]`/`[X]`, `-`, `*`, `•`, `1.`/`1)`, or no marker at all (a plain non-empty line). A list marker may be followed by a checkbox or an emoji marker (`1. [x] milk`).
- Emoji markers: `✅ ☑ ✔` mean checked; `⬜ ☐` mean unchecked.

**Note**
- The text after the **first** ` — `, ` – ` or ` - ` (with spaces around the dash), or in trailing parentheses, is the note. Later dashes stay inside the note. A hyphen or en dash between two standalone numbers (`2 - 3 шт`) is a range, not a separator. The em dash, which the serializer writes, always separates (so `Vitamin B12 — 2 - 3 pcs` splits after «Vitamin B12»).
- Status keywords («нет в магазине», «нет в наличии», «не было», "not in store", "not available", "out of stock"): if the **last** dash segment of the note, or a trailing `(…)`, equals one of them (after `normalizeName`), the item is `unavailable` and that segment is dropped from the note. The serializer always writes the keyword last, so `Tomatoes 500 g — ripe — not in store` round-trips as note "ripe", status `unavailable`.
- When several parts produce a note (pack word, raw range, parentheses, dash note), they are joined with `, ` in that order.

**Quantity and unit** (via `parseItemLine`, taken from the start or the end of the name)

| Input | Unit | Factor |
|---|---|---|
| `g`, `gr`, `г`, `гр` | g | ×1 |
| `kg`, `кг` | g | ×1000 |
| `ml`, `мл` | ml | ×1 |
| `l`, `л` | ml | ×1000 |
| `pcs`, `pc`, `шт`, bare number | pcs | ×1 |

- Pack words → pcs, with the word kept in the note. They match as **whole words**, not prefixes: `can`/`cans`, `pack(s)`, `packet(s)`, `package(s)`, `bottle(s)`, `пачка/пачки/пачку/пачек`, `банка/банки/банку/банок`, `бутылка/бутылки/бутылку/бутылок`, `упаковка/упаковки/упаковку/упаковок`, `упак(.)`. A prefix like `can*` would read "2 candy bars" as two cans of "bars", and the prefixes `пачк*`/`банк*` would miss the genitive plural (5 пачек, 3 банок).
- Number formats: decimal comma or dot (`0,5 л`); simple fractions (`1/2 kg`). A range (`2-3 шт`) is kept raw in the note, with no quantity. Ranges are detected before single numbers.
- Units may end with a dot (`10 шт.`, `200 гр.`). Units match only as whole tokens: JS `\b` is ASCII-only, so the regexes use `(?![\p{L}\p{N}])` lookarounds.
- A number followed by `%` is never a quantity (`Молоко 3,2% 1 л` → name «Молоко 3,2%», 1000 ml). A bare number (no unit) must be its own token (`7up` stays a name). A quantity must be > 0 after rounding; otherwise the text stays in the name.
- Units outside the table are not guessed: `1000 mg`, `10 штук` stay in the name.
- The name is trimmed of leading and trailing `: ; , – —`. This also handles a leading dash used as a bullet («— молоко»).
- Order: strip trailing `: ; ,` (so `Milk 1 l:` keeps its quantity); strip a trailing `(…)` into the note and take a quantity from the end, repeating until nothing changes; if there is still no quantity, try the start (`0,5 л сливки`). A range found at the end doesn't stop the start check, otherwise `1/2 kg молоко 2 - 3 pcs` would keep «1/2 kg» in the name and re-import differently.
- **Stability** (tested with ~50,000 generated messy documents): for any parsed line, `parseList(serializeList(parsed))` gives the same name, quantity, unit, note and status.
- **Exact round-trip:** base values are rounded to 0.01 on parse and after every sum. The formatter uses kg/l only when the value is ≥ 1000 and the conversion is exact to 2 decimals; otherwise it prints g/ml.

**Not item lines**
- Blank lines, horizontal rules and code-fence lines are ignored. The content *inside* a fence is parsed (assistants often wrap the list in ```` ```markdown ````).
- **Skipped** (listed in the preview, never silently dropped): checked items (unless «импортировать и отмеченные» is on), lines longer than 120 characters, and lines whose name is empty after parsing (`500 g`, `—`, `- [ ]`).

**Expected parses** (tests):

| Input | Result |
|---|---|
| `* молоко 2л` | молоко · 2000 ml |
| `1. eggs 10` | eggs · 10 pcs |
| `**Овощи:**` | section «Овощи» |
| `сыр (тильзитер) 300г` | сыр · 300 g · note «тильзитер» |
| `✅ хлеб` | хлеб · checked (skipped by default) |
| `0,5 л сливки` | сливки · 500 ml |
| `Tomatoes 500 g — ripe — not in store` | Tomatoes · 500 g · note "ripe" · unavailable |
| `Яйца 2-3 шт` | Яйца · no quantity · note «2-3 шт» |
| `Фасоль 2 банки` | Фасоль · 2 pcs · note «банки» |
| `2 candy bars` | candy bars · 2 pcs |
| `Eggs 2 - 3 pcs` | Eggs · no quantity · note "2 - 3 pcs" |
| `— молоко 1 л` | молоко · 1000 ml |
| `Яйца 10 штук` | «Яйца 10 штук» (unit not in the table) |

### Import behaviour
1. Paste the text or use «Вставить из буфера» (`navigator.clipboard.readText()`, on a user gesture).
2. A **preview sheet** shows the parsed items grouped by section, plus «Пропущено: N» (checked items and unparseable lines). Checked items are skipped by default, with a toggle «импортировать и отмеченные». Every row has its own skip toggle, and a row that will merge shows the result («Яйца 10 шт + 5 → 15 шт»).
3. Section matching uses the normalized name of the existing sections. An unknown section is created only if at least one **new** product lands in it, and is placed before the fallback. Items before any heading go to their existing product's section, otherwise to the fallback.
4. Product matching uses `product_aliases`. A hit keeps the product's own section (the user's earlier choice wins over the AI's heading). A miss creates a new product and an alias.
5. Merge targets are items that are `pending` or `unavailable` (their status doesn't change). For the same product: no quantity + x → x; x + no quantity → x (no note); neither has one → no change; same base unit → sum; different base units → keep the existing item and append the raw text to its note with `; `. Duplicates inside one paste merge the same way, and manual add follows the same rules.
6. Imported lines keep their parsed status: `[ ] … — not in store` imports as `unavailable`.
7. Confirming the import emits one `items.import` op, so the whole import can be undone with a 10 s toast «Отменить».

Why the merge preview matters: not-bought items stay on the list after a trip, and the AI is told to keep them for next time, so its next list often repeats them. Summing silently would double them; the preview makes every merge visible and skippable.

### Export
- **«Скопировать итог»** (offered right after finishing a trip, and available from History): the format above, in the UI locale. The title is `# Shopping result · YYYY-MM-DD` or `# Итог покупок · YYYY-MM-DD`; both titles are recognized on import whatever the UI locale.
- **«Скопировать список»**: the current list (pending, plus unavailable with its keyword).
- Use `navigator.share({ text })` when available (the system share sheet), and fall back to the clipboard. Always show a toast confirming the copy.
- **Round-trip invariant:** `parseList(serializeList(state))` reproduces items, statuses, quantities and notes. This is covered by property-style tests.

### «Скопировать инструкцию для ИИ»
Copies a prompt in the UI locale, with the user's **current sections in their current order** filled in. The user pastes it into the instructions of a Claude Project, or into any assistant.

English template:
```
When I ask for a shopping list, reply with ONLY a markdown checklist in this exact format, no other text:

## <Section>
- [ ] <Product> <quantity> <unit> — <optional note>

Rules:
- Use only these sections, in this order: {sections}. If nothing fits, use "{fallback}".
- Product names: short, generic, in {language}, singular or plural as on a typical shopping list; no brands unless I ask.
- Units: g, kg, ml, l, pcs. Omit quantity if unknown.
- Merge duplicates.

When I paste a shopping result in the same format:
- [x] = bought; "[ ] … — not in store" = unavailable; plain [ ] = not bought yet.
- Suggest substitutes for unavailable items if relevant, and keep not-bought items for next time.
```

Russian template:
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

`{sections}` is a quoted, comma-separated list (`"Produce", "Bakery", …` / `«Овощи и фрукты», «Хлеб и выпечка», …`), so a section name containing `&` or `,` stays unambiguous. The templates live in `packages/shared` with the rest of the format.

### URL import (bonus)
- `/#import=<base64url(utf-8 markdown)>`: on load, decode it (max 8 KB), validate, open the preview, and clear the hash with `history.replaceState`. The data stays in the fragment and is never sent to the hosting server. This runs in a router guard, so it also works when the hash changes while the app is open (a same-document navigation, with no page load), and the redirect to `/import` replaces the history entry.
- `share_target` in the manifest (`action: "/import"`, GET, params `text`, `title`, `url`) lets the user share text into the PWA on Android. GET puts the text in the query string; it is served from the SW precache (share targets exist only for installed apps), so it never reaches the hosting server. The app reads it and strips it with `history.replaceState` right away.
- iOS: links do not open the installed web app, and Safari's storage is separate from the installed app. When a hash import arrives in a non-standalone Safari tab on iOS, show «Скопируйте и вставьте в установленное приложение» with a copy button.

---

## 6. UI

### Screens

**1. List** (default)
- Items are grouped by section in the user's order. Empty sections are hidden.
- Each row shows the name, the formatted quantity and the note in small text. Minimum row height is 48 px.
- **Tap** toggles `taken`. Taken items move to a collapsed group «Взято (N)» at the bottom, struck through.
- **Swipe left** sets «Нет в магазине» (`unavailable`). Ignore swipes that start within 24 px of the screen edge.
- Status transitions: pending ⇄ taken by tap; pending ⇄ unavailable by swipe left; unavailable → taken by tap. Unavailable rows stay in their section, dimmed, with the «Нет в магазине» label.
- The **⋮ button** at the right end of the row, a **long press** or a **right click** opens the item's edit sheet: quantity, unit, note, the product's section, delete. A swipe can start on the ⋮ button too.
- **Add field** at the top: autocomplete from products (prefix match on aliases, ranked by `use_count`). Free text goes through `parseItemLine`. A new product goes to the fallback section; an existing pending or unavailable item merges by the §5 import rules.
- **«Часто покупаю» chips** are shown under the empty add field.
- A primary action «Импорт» is always visible.
- A sticky bottom bar holds «Закончить покупки», visible when at least one item is taken.

**2. Import preview** (§5).

**3. Finish**: a confirm sheet «Взято N · не было M · осталось K». On confirm:
- taken items are archived to the trip;
- unavailable items return to pending;
- `use_count` is incremented;
- the app then offers «Скопировать итог».

**4. Sections**: drag to reorder, rename, add and delete (products move to the fallback).

**5. History**: finished trips. Each trip has «Скопировать итог», and tapping an item adds it to the list again.

**6. Settings**:
- language (en/ru);
- «Скопировать инструкцию для ИИ»;
- backup: «Экспорт (JSON)» and «Импорт (JSON)», Zod-validated, with a confirm before replacing; the restore is applied as one `state.replace` op;
- an «О приложении» section with a link to GitHub;
- a placeholder block «Синхронизация (скоро)».

### Look & feel
- Light and dark themes follow `prefers-color-scheme`, via CSS custom properties. No UI kit.
- `viewport-fit=cover` plus `env(safe-area-inset-*)` padding. `overscroll-behavior: none` on the scroller.
- Every sub-screen has an in-app back button, since standalone mode has no browser back button.
- Haptics: `navigator.vibrate?.(10)` behind feature detection (a no-op on iOS).

### i18n
- en and ru dictionaries live in `apps/web/src/i18n/{en,ru}.ts`, accessed through a typed `t()` composable. No library.
- The format keywords (`not in store` / «нет в магазине», result title) live in `packages/shared` and are recognized in both languages on import, regardless of the UI locale.

---

## 7. PWA

- **Manifest:** `name`, `short_name`, `display: "standalone"`, `theme_color`, `background_color`, icons at 192 and 512 px plus a 512 maskable icon. In `index.html`, add `apple-touch-icon` (180 px) and `theme-color` meta tags for light and dark.
- **Service worker:** precache the app shell, with `index.html` as the navigation fallback. `registerType: "prompt"` with a banner «Доступна новая версия · Обновить»; never auto-reload.
- **Storage:** call `navigator.storage.persist()` on first run. Remind the user to export a backup in Settings every 30 days, as a dismissible notice.
- **CSP:** GitHub Pages cannot set response headers, so the production `index.html` carries a `<meta http-equiv="Content-Security-Policy">` tag. Inject it only in the build, not in dev (Vite HMR needs websockets).
  - Phase 1: `default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'`. This also enforces the "no network" rule.
  - Phase 2 widens `connect-src` to `'self' https:`, so the app can reach the user's own server.
  - `scripts/check-dist.mjs` runs after every `pnpm build` (and so in CI). It fails if the meta tag is missing or differs from the policy above, if it isn't placed before every script and stylesheet, if `404.html` isn't an exact copy of `index.html`, or if the output references a third-party host outside a short, commented allowlist.
  - Service worker registration goes through the bundled `virtual:pwa-register` module (`injectRegister: false`), never an inline script.
  - Zod must run `jitless` (§3). Verified 2026-11-29: Zod 4's default JIT triggers a `script-src eval` violation on its first object parse; with `z.config({ jitless: true })` there is none.
- **Install onboarding:** show it when the app is not standalone.
  - Android / Chromium: a `beforeinstallprompt` button.
  - iOS: illustrated steps (Share → Add to Home Screen), plus a note that data in a Safari tab and in the installed app are separate.
  - «Позже» hides it for 14 days.

---

## 8. Phase 2 — Sync server + MCP (spec for compatibility; do not build yet)

### Shape
```
list.karencold.com (PWA, static)  ⇄  user's own server: /api (sync) + /mcp  ⇄  Claude (custom connector)
```
- **The app URL stays `list.karencold.com`.** Sync is an opt-in setting in the same PWA, so nobody's local data is lost.
- `apps/server`: Hono + Drizzle (SQLite, WAL) + Zod + the MCP TypeScript SDK (Streamable HTTP transport at `/mcp`; check the current SDK docs for the Hono/web-standard integration).
- **Self-hosted, one instance per person.** There are no user accounts. The owner runs his own instance (e.g. `sync.karencold.com`) and uses it from `list.karencold.com` like any other user.
- **Auth:** a single random token (≥ 32 bytes, from env), sent as `Authorization: Bearer <token>` on `/api/*` and `/mcp`. Compare it in constant time and never log it. In Claude, the token goes into the custom connector's request headers.
- **Hosting:** a public **HTTPS** URL on the default port 443, reachable from Anthropic's servers. Options: a VPS + Caddy, or Cloudflare Tunnel from a home machine. Plain HTTP is not an option: the HTTPS page cannot call it.

### CORS
- `ALLOWED_ORIGINS` env, default `https://list.karencold.com`, comma-separated. Never `*`.
- `Authorization` triggers a preflight, so handle `OPTIONS` on `/api/*`:
  - `Access-Control-Allow-Origin`: the matched origin;
  - `Access-Control-Allow-Methods: GET, POST, OPTIONS`;
  - `Access-Control-Allow-Headers: Authorization, Content-Type`;
  - `Access-Control-Max-Age: 600`;
  - `Vary: Origin`.
- No cookies, so no `Allow-Credentials`.
- `/mcp` needs no CORS: Claude calls it server-to-server.

### Optional: serve the PWA from the user's server
- With `SERVE_WEB=true`, the server also serves the PWA build at `/` (same origin, no CORS). This is for self-hosters who want full independence from `list.karencold.com`.
- **Migration via the server:** sync once from `list.karencold.com`, then open the app on the new origin and connect it to the same server. The data is pulled down, and no backup file is needed.

### Sync setup in the PWA (Settings → «Синхронизация»)
1. Enter the server URL and token, then press «Проверить подключение». This calls `GET /api/ping` (authenticated) and shows OK, a wrong token, CORS/unreachable, or not-HTTPS, each with a human-readable hint.
2. First connection:
   - **server empty** → `POST /api/snapshot` with the local state, then normal sync;
   - **server has data, local is empty** → pull the server state;
   - **both have data** → ask «Заменить данные на этом устройстве данными с сервера?» or «Отмена». There is no merge in v1.
3. The connection is stored in `meta.sync_config`. «Отключить синхронизацию» removes the token from the device and keeps the local data.
4. A sync indicator in the list header shows synced / N pending / offline / error.

### Sync API
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/ping` | auth + reachability check; returns server version and whether it is empty |
| GET | `/api/state?since=<version>` | full state or changes since version |
| POST | `/api/ops` | batch of ops, idempotent via `applied_ops`; returns the new version |
| POST | `/api/snapshot` | bootstrap: accepted only when the server is empty |
| GET | `/health` | liveness (no auth) |

The server applies ops with the same `applyOp` from `packages/shared`. Every applied op increments `version`. The PWA pulls on open, on focus and on `online`, and every 60 s while visible.

### MCP tools
| Tool | Purpose | Annotations |
|---|---|---|
| `list_sections` | sections in order | read-only |
| `get_shopping_list` | items grouped by section with statuses | read-only |
| `add_items({ items: [{ name, quantity?, unit?, section?, note? }] })` | Claude passes canonical names and existing section names; the server matches aliases and merges | |
| `update_item({ id, quantity?, unit?, note?, status? })` | | |
| `remove_items({ ids })` | | destructive |
| `get_last_trip` / `get_trips({ limit })` | bought / not in store / not bought | read-only |

MCP writes become server-generated ops with `added_via = "mcp"`, so the PWA picks them up on its next pull.

**Server `instructions`:**
- call `list_sections` before `add_items`;
- use short generic names in the user's language;
- never invent quantities;
- confirm in chat before `remove_items`;
- after the user mentions shopping, use `get_last_trip` to see the result.

**Dev:** test the tools with MCP Inspector before connecting Claude.

### Phase 2 acceptance (for later)
- [ ] In the Claude mobile app with the connector, «add milk and 10 eggs» shows up in the PWA on its next pull.
- [ ] Offline ticks in the PWA sync after reconnecting, and `get_last_trip` reports them correctly.
- [ ] A missing or wrong token gets 401 on `/api/*` and `/mcp`. Replaying an op batch changes nothing.
- [ ] Turning on sync on a device with existing local data bootstraps the server through a snapshot, without duplicates.
- [ ] `list.karencold.com` syncs with a server on another domain. A request from a non-allowed origin is blocked by CORS.
- [ ] «Проверить подключение» distinguishes a wrong token, an unreachable server or CORS problem, and an HTTP (non-HTTPS) URL.
- [ ] With `SERVE_WEB=true`, the PWA works same-origin, and migrating from `list.karencold.com` through the server keeps all data.

---

## 9. Phase 3+ (outline)
- **MCP App:** an interactive list inside Claude (online only), for planning sessions.
- **Recipes & meal plan:** stored on the server. Claude plans through tools (`save_recipe`, `search_recipes`, `plan_week`, `add_missing_to_list`); the server has no LLM.
- **Pantry:** finished trips feed the pantry. Claude reads receipt photos in chat and calls `add_pantry_items`; `get_expiring(days)`.
- **Cooking mode:** a PWA screen with steps, timers and Screen Wake Lock, fed from saved recipes.

---

## 10. Phase 1 acceptance criteria

**Format**
- [ ] The §5 "AI → app" example imports as 3 items in 2 sections.
- [ ] Messy input parses correctly: no headings, `* молоко 2л`, `1. eggs 10`, `**Овощи:**`, `сыр (тильзитер) 300г`, `✅ хлеб`, `0,5 л сливки`.
- [ ] Round-trip: exporting a result and re-importing it into an empty list (checked items skipped) gives exactly the not-bought and unavailable items.
- [ ] «Скопировать инструкцию для ИИ» contains the current sections in the current order and the UI language.
- [ ] A pasted Claude answer that follows the instruction imports with no unparsed lines (manual check with 5 real prompts, en and ru).

**App**
- [ ] After the first load, everything works in airplane mode.
- [ ] The app installs on Android and iOS from `https://list.karencold.com` and launches standalone with its icon.
- [ ] The production build has the Phase 1 CSP meta tag, and the browser console shows no CSP violations during normal use.
- [ ] A new deploy shows the update banner, and the app never reloads without consent.
- [ ] Merge: a second import of «яйца 5» onto «Яйца 10 шт» gives «Яйца 15 шт».
- [ ] Finish trip: taken items go to history, and unavailable items return to pending.
- [ ] Backup: export, wipe the data, import, and the state is identical.
- [ ] Switching en/ru switches the UI. Import understands units and keywords in both languages.
- [ ] Nothing is hidden under the notch or the home indicator, and light and dark themes work.

**Engineering**
- [ ] Every mutation goes through `applyOp`, with unit tests per op type.
- [ ] Tests cover `parseList` / `serializeList`, `parseItemLine` and the units.
- [ ] CI runs typecheck and tests. Pushing to `main` deploys to GitHub Pages, and the custom domain survives the deploy (`CNAME` file).
- [ ] README: what it is, a 1-minute try at `list.karencold.com`, install on a phone, the AI instructions, screenshots or a GIF, the roadmap (Phase 2+).

---

## 11. Non-goals (Phase 1)
Any backend or network sync · an LLM inside the app · accounts · sharing between people · analytics · native apps.
