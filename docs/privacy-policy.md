# seasonScope privacy policy

Effective date: 2026-12-23.

seasonScope tracks upcoming season premiere dates for TV shows you follow. It
shows a local badge and an in-app update when an exact date is added, changed,
or withdrawn. After a premiere, it looks for the next season of the same show.

## Data handled by the extension

- A search term is sent directly from the user's browser to the TVmaze public
  API over HTTPS. The extension does not retain the search term.
- When you track a show, the extension stores its TVmaze metadata, season
  tracking state (including season numbers and premiere dates), check status and
  time, migration status, update history, and seen state in
  `chrome.storage.local` in that Chrome profile.
- Poster images are requested directly from TVmaze's HTTPS image host.
- Chrome displays the extension's local toolbar badge. The extension does not
  use system notifications.

The extension has no developer-operated backend, account system, cloud sync,
payment system, advertising, or analytics. The developer does not receive or
read the locally stored Radar data. Data is not sold or used for advertising.

## Sharing and retention

Search terms and TVmaze show IDs are sent to TVmaze for searches and show
checks. If older watchlist records exist, the extension sends their show titles
to TVmaze to match them during migration. TVmaze's own terms and privacy
practices apply to those requests and to poster requests. No Radar data is sent
to the developer.

A Radar remains in the Chrome profile until the user removes it. The user can
remove individual Radars in the extension. Uninstalling the extension or
clearing its local extension storage removes all locally stored extension data.

## Security

All provider and image requests use HTTPS. The extension requests the Chrome
storage and alarms permissions. It uses TVmaze's public API with CORS and
loads posters from TVmaze's image host.

## Contact and changes

Questions or privacy requests can be filed in the project's issue tracker:
<https://github.com/little-plumelet/season-scope/issues>.

Material changes to this policy will be reflected in this document and in the
extension's disclosures before changed data practices are introduced.

TVmaze metadata and images are provided under TVmaze's licensing terms:
<https://www.tvmaze.com/api#licensing>.
