# seasonScope

A free, local Chrome extension that tracks one explicitly selected future season per TV show. It uses TVmaze season records, stores Radars and update history in the current Chrome profile, and shows a toolbar badge when a pinned season's exact premiere date is found, changed, or withdrawn.

## Development

Use Node.js 22.14.0 and pnpm 12.18.0, recorded in `.node-version` and `package.json`.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm format:check
pnpm build
```

`pnpm-lock.yaml` is the canonical lockfile.

`pnpm build` produces working builds in `dist` and `dist-qa`. Run
`pnpm verify:build` and `pnpm verify:qa` to check them. The release allows
five tracked shows. **seasonScope QA** has no tracking cap.

## Archive a release

Set the extension version in `manifest.json`, then run `pnpm build:release`.
The command builds and verifies both variants and saves them in
`releases/<version>/` and `releases-qa/<version>/`. It refuses to overwrite
either folder. Increase the manifest version for the next release. Keep
these local archives as long as you need the corresponding versions.

For the Chrome Web Store ZIP, package the **contents** of
`releases/<version>/`. To test a saved QA build, load
`releases-qa/<version>/` as an unpacked extension. Chrome associates an
unpacked installation with its path, so a new version directory can have
separate tracking data. Use the same `dist-qa` path and **Reload** when you
want to keep one QA installation across working builds.

For local development, run `pnpm dev` and load `dist-dev` as an unpacked
extension. Vite listens on localhost and CRXJS permits extension-origin
requests.

## Load the extension

1. Run `pnpm build`.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Choose **Load unpacked** and select this repository's `dist` directory.

On first install, seasonScope opens **About** with instructions for pinning
the extension so the update badge stays visible.

The toolbar action opens the responsive full-page SPA in a dedicated tab, or
focuses its existing tab. The SPA searches TVmaze, inspects the next
provider-listed season, creates a Radar, refreshes it, and removes it. Periodic
checks require the local Chrome profile to be running or available to Chrome's
extension scheduler. See the [tracking behavior specification](docs/tracking-behavior-spec.md)
for product behavior and the [privacy policy](docs/privacy-policy.md) for how
the extension handles data.

## Architecture

- `src/providers/tvmaze`: private response types, request/retry policy, and normalized provider output.
- `src/domain`: provider-neutral season discovery, pinned-target lifecycle, and transition comparison.
- `src/storage`: runtime-validated aggregate `radarStateV1` repository for Radars and update events.
- `src/background`: the sole writer, serialized commands/refreshes, legacy migration, alarms, update badges, and acknowledgement.
- `src/popup`: legacy directory name for the full-page SPA presentation layer;
  its views use read-only storage access and typed commands sent to the
  background worker.

Legacy `{ id, poster_path, name }` entries are migrated only when TVmaze returns one exact case-insensitive title match. The old ID is retained as `externalIds.tmdb`, and ambiguous or missing matches are recorded for review. Migration is resumable and idempotent. Migration and initial baselines create no update event or badge.

## Permissions and network access

- `storage`: keep Radars, update events, seen state, and migration progress locally.
- `alarms`: schedule season checks.
- `https://api.tvmaze.com/*`: search and season metadata.
- `https://static.tvmaze.com/*`: provider poster images.

There is no account, backend, billing, cloud sync, or analytics. Searches and checks go directly from the browser to TVmaze.

## Attribution and licensing

Show metadata and images are provided by [TVmaze](https://www.tvmaze.com). Use of its public API is subject to TVmaze's [CC BY-SA and attribution terms](https://www.tvmaze.com/api#licensing). See [docs/tvmaze-license-summary.md](docs/tvmaze-license-summary.md).

## Current release limits

- No more than five active Radars may be tracked at once in the approved next
  release; UI and background enforcement are specified in
  `docs/tracking-behavior-spec.md`.
- Only exact `YYYY-MM-DD` season premiere dates are tracked.
- Episodes, production status, rumors, partial dates, trailers, and renewal inference are not signals.
- Update checks are best effort and depend on Chrome's extension scheduler. New events persist locally until the user explicitly marks them as seen.
- Pin seasonScope to the Chrome toolbar to keep its update badge visible.
