# Kitchen List

A local-first shopping list for people who plan meals with an AI assistant.

Your assistant (Claude, or any other) writes the shopping list as a markdown checklist. Kitchen List imports it, works offline in the store with one hand, and gives you a clean result to paste back to the assistant. The app has no LLM, no API keys, no accounts and no tracking: your data stays on your device.

**App:** https://list.karencold.com

<p>
  <img src="docs/screenshots/list.jpg" alt="The shopping list grouped by store section, with one item marked not in store" width="240">
  <img src="docs/screenshots/import.jpg" alt="Import preview of a pasted list, grouped by section" width="240">
  <img src="docs/screenshots/finish-dark.jpg" alt="Finish shopping sheet in dark mode: taken 2, not in store 1, left 7" width="240">
</p>

## Try it in a minute

1. Open **https://list.karencold.com**.
2. Open **⋮ → Copy AI instructions** and paste them into your assistant: the instructions of a Claude Project, or simply the chat.
3. Ask for a list, e.g. *"Plan three dinners for two and give me the shopping list."*
4. Copy the answer, tap **Import → Paste from clipboard**, check the preview, and tap **Import**.
5. In the store: **tap** to tick an item off, **swipe left** for "not in store", and tap **⋮** on the row (or long press it) to edit.
6. Tap **Finish shopping → Copy result** and paste it back to your assistant. It sees what you bought, what wasn't there, and what's left.

Importing again merges with what's already on the list (`eggs 5` onto `Eggs 10 pcs` gives `Eggs 15 pcs`), and the preview shows every merge before you confirm. Each import can be undone for 10 seconds.

## Install on your phone

Kitchen List is a web app that installs to your home screen and works offline.

- **Android (Chrome):** open the site and tap **Install** on the banner, or **⋮ → Install app**. Once installed, you can share text from the Claude app (or any app) straight into Kitchen List.
- **iPhone (Safari):** tap **Share → Add to Home Screen**. Use the installed app from then on: on iOS, a Safari tab and the installed app keep their data separately, and links always open in Safari.

Your list lives in the browser storage of the device. Use **Settings → Export (JSON)** now and then; the app reminds you every 30 days.

## The list format

One markdown format works both ways: what the assistant writes, the app imports; what the app exports, the assistant reads.

```markdown
## Dairy & eggs
- [ ] Milk 1 l
- [ ] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — ripe, for salad
```

A result after a trip:

```markdown
# Shopping result · 2026-11-29
## Dairy & eggs
- [x] Milk 1 l
- [x] Eggs 10 pcs
## Produce
- [ ] Tomatoes 500 g — not in store
- [ ] Tarragon
```

`[x]` means bought, `[ ] … — not in store` means it wasn't available, a plain `[ ]` means not bought yet.

The parser is tolerant: it also reads lists with no headings, `*`, `•` or `1.` bullets, ✅ checkmarks, **bold** or `Dairy:` section lines, units in English or Russian (`g kg ml l pcs`, `г кг мл л шт`), decimal commas (`0,5 л`), fractions (`1/2 kg`), and pack words (`2 cans`, `3 пачки`). It never guesses: anything it can't read is listed as skipped in the preview. The full rules are in [SPEC.md §5](SPEC.md).

## AI instructions

The app copies these with **your** sections in **your** order (Russian too, if the app is in Russian):

```
When I ask for a shopping list, reply with ONLY a markdown checklist in this exact format, no other text:

## <Section>
- [ ] <Product> <quantity> <unit> — <optional note>

Rules:
- Use only these sections, in this order: "Produce", "Bakery", "Dairy & eggs", "Meat & fish", "Pantry", "Frozen", "Drinks", "Snacks & sweets", "Household", "Other". If nothing fits, use "Other".
- Product names: short, generic, in English, singular or plural as on a typical shopping list; no brands unless I ask.
- Units: g, kg, ml, l, pcs. Omit quantity if unknown.
- Merge duplicates.

When I paste a shopping result in the same format:
- [x] = bought; "[ ] … — not in store" = unavailable; plain [ ] = not bought yet.
- Suggest substitutes for unavailable items if relevant, and keep not-bought items for next time.
```

## Privacy

- Everything stays in IndexedDB on your device. Apart from loading the app itself, nothing is sent anywhere.
- The production page carries a Content Security Policy with `connect-src 'self'`, so the app *can't* talk to other servers.
- No accounts, analytics, cookies, fonts or CDNs. Everything is bundled.
- Import links (`https://list.karencold.com/#import=<base64url>`) keep the list in the URL fragment, which browsers never send to the server; the app removes it from the address bar right away.

## Development

Requirements: Node.js 24 (see `.nvmrc`) and pnpm (version pinned in `package.json`).

```sh
pnpm install
pnpm dev          # Vite dev server
pnpm test         # Vitest, all workspaces
pnpm typecheck
pnpm lint
pnpm build        # production build + dist checks (CSP, CNAME, 404 fallback, manifest, URLs)
pnpm preview      # serve the production build; test install and offline here
```

```
apps/web/          Vue 3 PWA (Pinia, Vue Router, VueUse, idb, vite-plugin-pwa)
packages/shared/   list format (parseList / serializeList / parseItemLine), units,
                   normalizeName, Zod schemas, the applyOp reducer, import planning
```

Ground rules (details in [CLAUDE.md](CLAUDE.md) and [SPEC.md](SPEC.md)):

- **One reducer.** Every change is an op applied by `applyOp` in `packages/shared` and appended to an op log. Components never write persisted state.
- **The format is the contract.** `parseList(serializeList(x))` must give `x` back; it's covered by tests, including 1,500 generated messy documents. Format changes need tests first.
- **No network.** ESLint forbids `fetch` and friends in app code; `scripts/check-dist.mjs` fails the build if the CSP is missing or loosened.
- **Icons** are generated from `apps/web/public/favicon.svg` with `pnpm --filter @kitchen-list/web icons` and committed.

### Deploying

Pushing to `main` runs CI (typecheck, lint, test, build) and deploys `apps/web/dist` to GitHub Pages. The repository's Pages settings need: source **GitHub Actions**, custom domain **list.karencold.com**, **Enforce HTTPS**. The DNS has a `CNAME` record from `list` to the account's `github.io` host.

## Roadmap

- **Phase 1 (this):** local PWA with import/export in a markdown checklist format.
- **Phase 2:** optional self-hosted sync server with an MCP connector, so Claude can read and update the list directly. The same app URL, opt-in, with your own server and token.
- **Phase 3+:** recipes, meal plan, pantry, cooking mode.

## License

[MIT](LICENSE)
