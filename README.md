# Kitchen List

A local-first shopping list for people who plan meals with an AI assistant.

Your assistant (Claude, or any other) writes the list as a markdown checklist. Kitchen List imports it, works offline in the store with one hand, and gives you a clean result to paste back to the assistant. The app has no LLM, no API keys, no accounts and no tracking: your data stays on your device.

**App:** https://list.karencold.com

> Status: early development (Phase 1, local PWA). Nothing is usable yet.

## How it works

1. Ask your assistant for a shopping list in the Kitchen List format.
2. Paste it into the app and check the import preview.
3. In the store, tap to tick items off, swipe left for "not in store".
4. Finish the trip and copy the result back to your assistant.

## Development

Requirements: Node.js 24 (see `.nvmrc`) and pnpm (version pinned in `package.json`).

```sh
pnpm install
pnpm dev          # Vite dev server
pnpm test         # Vitest, all workspaces
pnpm typecheck
pnpm lint
pnpm build        # production build + dist checks (CSP, CNAME, 404 fallback)
pnpm preview      # serve the production build; test PWA and offline here
```

Layout:

```
apps/web/          Vue 3 PWA
packages/shared/   list format (parse/serialize), units, types, reducer
```

The full specification is in [SPEC.md](SPEC.md).

## Roadmap

- **Phase 1:** local PWA with import/export in a markdown checklist format.
- **Phase 2:** optional self-hosted sync server with an MCP connector, so the assistant can read and write the list directly.
- **Phase 3+:** recipes, meal plan, pantry, cooking mode.

## License

[MIT](LICENSE)
