import { Link } from 'react-router-dom'

export function PrivacyPage() {
  return (
    <section className="content-panel">
      <p className="eyebrow">Local by design</p>
      <h1>Privacy</h1>
      <p>
        Your tracked shows and migration status stay in Chrome local storage.
        There is no account, backend, payment, cloud sync, or analytics.
      </p>
      <p>
        Searches and show checks are sent directly from your browser to TVmaze.
        Chrome displays a local badge on the extension icon when seasonScope has
        an unseen premiere-date update. No system notifications are used.
      </p>
      <p>
        Search terms are not retained by the extension. When you track a show,
        its TVmaze metadata, season tracking state, check status, update
        history, and seen state are stored only in this Chrome profile. Remove a
        tracked show to delete that record, or uninstall the extension to remove
        all extension data.
      </p>
      <p>
        The extension does not sell data, use it for advertising, or allow the
        developer to read it. Connections to TVmaze use HTTPS.
      </p>
      <p>
        Checks run only while this Chrome profile is available; browser and
        operating-system scheduling may delay them.
      </p>
      <p>
        <Link to="/about">Back to About</Link>
      </p>
    </section>
  )
}
