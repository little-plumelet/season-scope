# <img src="public/icon-128.png" alt="" width="32" height="32"> seasonScope

**Track upcoming TV seasons in Chrome.**

Follow up to five shows for free. seasonScope looks for the next season after
each premiere and shows a toolbar badge when a premiere date is added, changed,
or removed. Your watchlist and updates stay in your Chrome profile.

## Install from source

Use Node.js 22.14.0 and pnpm 12.18.0 via Corepack.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Select **Load unpacked** and choose the `dist` folder.
3. Pin seasonScope to the toolbar to keep the update badge visible.

## Development

- Load `dist-qa` for a QA build with unlimited tracked shows.
- Run `pnpm test`, `pnpm lint`, and `pnpm format:check` to check changes.
- Run `pnpm build:release` to build, verify, and archive both variants.

[Privacy policy](docs/privacy-policy.md) · Show data and posters by
[TVmaze](https://www.tvmaze.com) under its [API licensing terms](https://www.tvmaze.com/api#licensing).
