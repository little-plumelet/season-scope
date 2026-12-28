import { Link } from 'react-router-dom'
import { MAX_TRACKED_RADARS } from '../../application/radarPolicy'
import { RadarVisual } from '../components/RadarVisual/RadarVisual'
import styles from './AboutPage.module.css'

export function AboutPage() {
  return (
    <section className={`content-panel detail-panel intro-page ${styles.page}`}>
      <div className={styles.intro}>
        <div>
          <p className="eyebrow">Welcome to seasonScope</p>
          <h1>
            Keep track of <em>upcoming seasons.</em>
          </h1>
          <p className={styles.lede}>
            Follow{' '}
            {import.meta.env.MODE !== 'qa' && `up to ${MAX_TRACKED_RADARS} `}
            shows. Get updates when a premiere date is announced, changed or
            withdrawn.
          </p>
          <Link
            className={`button-link standard-action accent-action ${styles.searchLink}`}
            to="/"
          >
            Search shows <span aria-hidden="true">→</span>
          </Link>
          <p className={styles.benefits}>Free · No account · Saved locally</p>
        </div>
        <RadarVisual className={styles.radar} />
      </div>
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
          Pin seasonScope to your toolbar
        </h2>
        <p>
          Open Chrome’s <strong>Extensions</strong> menu (the puzzle icon) and
          click the <strong>pin icon</strong> next to seasonScope. The badge
          counts shows with unread updates.
        </p>
      </section>
      <div className={styles.details}>
        <p>
          Show data and images provided by{' '}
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
        <Link to="/privacy">Read the privacy notice</Link>
      </div>
    </section>
  )
}
