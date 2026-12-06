# Browser acceptance (E1)

Use Node.js 24 and Bun. Port `4173` must be free; the suite will not reuse another app instance.
From the repository root, in an environment allowed to install tools and run browser tests:

```sh
bun install --no-frozen-lockfile --linker hoisted
bun run playwright install --with-deps chromium  # Linux; elsewhere omit --with-deps
E2E_SCREENSHOT_DIR=/workspace/outputs/shots bun run test:e2e
```

Use `--project=mobile-chrome` or `--project=desktop-chrome` to select a project. Run one suite
per checkout at a time. Mutating cases have separate seed orders for the two projects; restart
Playwright for a fresh run rather than using `--repeat-each` or in-process retries against the same orders.

The launcher binds Vite to loopback, strips inherited provider configuration, and seeds the existing
local backend in a fresh system temp directory, separate from the checkout's `.data` and `.env`.
The fixture uses local auth, seeded internal credit, real server actions, and a real PNG served by
local signed media. Browser HTTP(S) requests outside the application origin are blocked. No real
Supabase, AI, payment gateway, or notification credentials are used. This does not test production
integrations or notification delivery.

Desktop Chromium uses 1280 × 800 CSS pixels. The touch project uses 360 × 740 and checks the document's
horizontal width across visited UI states. Its keyboard test focuses the composer, resizes to 360 × 400,
and checks full visibility and hit-testing, not an operating system's actual virtual keyboard.

The pipeline at the baseline uses a **Chuyển bước** button and confirmation, not draggable cards.
The suite exercises that transition using Enter and tests the `Alt+ArrowDown` reorder separately
on the workflow editor's drag handle.

The PR/manual workflow uploads the Playwright report, failure traces and screenshots. Named screenshots
are optional locally (`E2E_SCREENSHOT_DIR`); they are captured only when execution reaches the corresponding state.
