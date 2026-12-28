import { Link } from 'react-router-dom'
import styles from './AboutPage.module.css'

export function AboutPage() {
  return (
    <section className="content-panel detail-panel detail-card">
      <p className="eyebrow">A quieter kind of tracker</p>
      <h1>About</h1>
      <p>
        seasonScope stores your tracked shows in this Chrome profile and checks
        TVmaze directly for season-premiere dates.
      </p>
      <p>
        New date information appears as a badge on the extension icon and as an
        in-app update.
      </p>
      <Link
        className={`button-link standard-action accent-action ${styles.searchLink}`}
        to="/"
      >
        Search shows <span aria-hidden="true">→</span>
      </Link>
      <section className={styles.pinHelp} aria-labelledby="pin-help-title">
        <h2 id="pin-help-title">Pin seasonScope to see updates</h2>
        <p>
          Open the <strong>Extensions</strong> menu (the puzzle icon) in Chrome,
          then click the <strong>pin icon</strong> next to seasonScope. This
          keeps the update badge visible on your toolbar.
        </p>
      </section>
      <p>
        Show metadata and images are provided by{' '}
        <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">
          TVmaze
        </a>{' '}
        under its{' '}
        <a
          href="https://www.tvmaze.com/api#licensing"
          target="_blank"
          rel="noreferrer"
        >
          CC BY-SA licensing terms
        </a>
        .
      </p>
      <p>
        <Link to="/privacy">Read the privacy notice</Link>
      </p>
    </section>
  )
}
