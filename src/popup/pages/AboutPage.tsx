import { Link } from 'react-router-dom'
import { MAX_TRACKED_RADARS } from '../../application/radarPolicy'
import { RadarVisual } from '../components/RadarVisual/RadarVisual'
import { useToolbarPin } from '../hooks/useToolbarPin'
import styles from './AboutPage.module.css'

function ToolbarPinNotice() {
  const pinned = useToolbarPin()

  return (
    <div className={styles.pinStatus} role="status" aria-atomic="true">
      {pinned ? (
        <p className={styles.pinned}>
          <span aria-hidden="true">✓</span> Pinned to the toolbar
        </p>
      ) : (
        <section className={styles.pinHelp} aria-labelledby="pin-help-title">
          <h2 id="pin-help-title">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3h8m-7 0v7l-4 4v1h14v-1l-4-4V3m-3 12v7" />
            </svg>
            Pin to see toolbar alerts
          </h2>
          <p>
            Open <strong>Extensions</strong> (puzzle icon). Click the{' '}
            <strong>pin icon</strong> next to seasonScope.
          </p>
        </section>
      )}
    </div>
  )
}

export function AboutPage() {
  return (
    <section
      className={`intro-page intro-hero ${styles.page}`}
      aria-labelledby="about-title"
    >
      <div>
        <p className="eyebrow">Welcome to seasonScope</p>
        <h1 id="about-title">
          Keep track of <em>upcoming seasons.</em>
        </h1>
        <p className={styles.lede}>
          Follow{' '}
          {import.meta.env.MODE !== 'qa' && `up to ${MAX_TRACKED_RADARS} `}
          shows for season premiere updates.
        </p>
        <ToolbarPinNotice />
        <div className={styles.actions}>
          <Link
            className={`button-link standard-action accent-action ${styles.searchLink}`}
            to="/"
          >
            Search shows <span aria-hidden="true">→</span>
          </Link>
          <p className={styles.benefits}>Free · No account · Saved locally</p>
        </div>
      </div>
      <RadarVisual className={styles.radar} />
    </section>
  )
}

export function AboutFooter() {
  return (
    <footer className={`site-footer ${styles.footer}`}>
      <p>
        Data and images by{' '}
        <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">
          TVmaze
        </a>
        {' · '}
        <a
          href="https://www.tvmaze.com/api#licensing"
          target="_blank"
          rel="noreferrer"
          aria-label="CC BY-SA licensing terms"
        >
          CC BY-SA
        </a>
      </p>
      <Link to="/privacy" aria-label="Read the privacy notice">
        Privacy notice
      </Link>
    </footer>
  )
}
