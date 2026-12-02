import { Link } from 'react-router-dom'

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
        in-app update. Pin seasonScope to the Chrome toolbar if you want the
        badge to remain visible.
      </p>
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
