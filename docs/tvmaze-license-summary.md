# TVmaze public API terms summary

Checked: 2026-11-11

Source: [TVmaze API documentation](https://www.tvmaze.com/api)

This is an implementation summary, not legal advice.

- TVmaze states that public API use is licensed under CC BY-SA.
- The data may be used for any purpose when TVmaze is properly credited and the use complies with ShareAlike.
- TVmaze says attribution can be satisfied by linking back to TVmaze from the application or website. The extension includes TVmaze attribution and licensing links in About and identifies TVmaze as the source on show details.
- The public API is rate limited to at least 20 calls per 10 seconds per IP. Clients should back off on HTTP 429. This extension uses bounded retry, honors short `Retry-After` values, and defers long waits to a later alarm/manual refresh.
- API output may be cached by TVmaze for up to 60 minutes.
- TVmaze permits hotlinking its image CDN. The extension requests only the returned `static.tvmaze.com` poster URLs.

Recheck these terms before each store submission or if the provider boundary changes.
