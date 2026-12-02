# seasonScope privacy policy

Effective date: 2026-11-16.

seasonScope has one purpose: track the premiere date of the future TV
season explicitly selected by the user and show a local badge and in-app update
when that date is found, changed, or withdrawn.

## Data handled by the extension

- A search term is sent directly from the user's browser to the TVmaze public
  API over HTTPS. The extension does not retain the search term.
- When the user creates a Radar, the extension stores the selected show's
  TVmaze metadata, the selected season and premiere date, check status and
  time, migration status, update history, and seen state in
  `chrome.storage.local` in that Chrome profile.
- Poster images are requested directly from TVmaze's HTTPS image host.
- Chrome displays the extension's local toolbar badge. The extension does not
  use system notifications.

The extension has no developer-operated backend, account system, cloud sync,
payment system, advertising, or analytics. The developer does not receive or
read the locally stored Radar data. Data is not sold or used for advertising.

## Sharing and retention

Searches and show checks are shared only with TVmaze because that is necessary
to provide the extension's single purpose. TVmaze's own terms and privacy
practices apply to those requests. No Radar data is sent to the developer.

A Radar remains in the Chrome profile until the user removes it. The user can
remove individual Radars in the extension. Uninstalling the extension or
clearing its local extension storage removes all locally stored extension data.

## Security

All provider and image requests use HTTPS. The extension requests only the
Chrome storage and alarms permissions and access to the two
documented TVmaze origins.

## Contact and changes

Questions or privacy requests can be filed in the project's issue tracker:
<https://github.com/little-plumelet/season-scope/issues>.

Material changes to this policy will be reflected in this document and in the
extension's disclosures before changed data practices are introduced.

TVmaze metadata and images are provided under TVmaze's licensing terms:
<https://www.tvmaze.com/api#licensing>.
