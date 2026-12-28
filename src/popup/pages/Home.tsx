import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatTrackedCount } from '../../application/radarPolicy'
import type { RadarRecord, RadarShow } from '../../domain'
import { readRadarState } from '../../storage/radarStateRepository'
import { RadarVisual } from '../components/RadarVisual/RadarVisual'
import { SearchBar } from '../components/SearchBar'
import { ShowsList } from '../components/ShowsList'
import styles from './Home.module.css'

export function Home() {
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<RadarShow[] | null>(null)
  const [tracked, setTracked] = useState<RadarRecord[]>([])
  const resultsAreaRef = useRef<HTMLElement>(null)

  useEffect(() => {
    let cancelled = false
    void readRadarState().then(
      (state) => {
        if (!cancelled) setTracked(Object.values(state.radars))
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (results === null) return
    resultsAreaRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'start',
    })
  }, [results])

  return (
    <div className={`intro-page ${styles.page}`}>
      <section
        className={`intro-hero ${styles.hero}`}
        aria-labelledby="home-title"
      >
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Your next season, clearly in sight</p>
          <h1 id="home-title">
            Know when the story <em>continues.</em>
          </h1>
          <p className={styles.lede}>
            Track the next season—not every episode. A quiet toolbar badge leads
            to the in-app update when TVmaze lists, moves, or withdraws the
            exact premiere date.
          </p>
          <SearchBar
            onLoadingChange={(loading) => {
              if (loading) {
                setResults(null)
                setError(null)
              }
            }}
            onSearchSuccess={(shows) => {
              setResults(shows)
              setError(null)
            }}
            onSearchError={(message) => {
              setError(message)
              setResults(null)
            }}
          />
          <p className={styles.trustLine}>
            <span>Local-first</span>
            <span>Powered by TVmaze</span>
            <span>No account</span>
          </p>
          <p className={styles.dataNotice}>
            Searches go directly to TVmaze. A show is stored locally only when
            you choose to track it.
          </p>
        </div>
        <RadarVisual>
          <div className={styles.signalCard}>
            <small>UPCOMING SIGNAL</small>
            <strong>{tracked[0]?.show.title ?? 'The next chapter'}</strong>
            <span>
              {tracked[0]?.targetSeason?.premiereDate ?? 'Date watch active'}
            </span>
          </div>
        </RadarVisual>
      </section>
      <section
        ref={resultsAreaRef}
        className={styles.resultsArea}
        aria-live="polite"
      >
        {error ? (
          <p className={`${styles.status} ${styles.statusError}`} role="alert">
            {error}
          </p>
        ) : null}
        {results?.length === 0 ? (
          <p className={`${styles.status} ${styles.statusInfo}`}>
            No series found. Try another title.
          </p>
        ) : null}
        {results && results.length > 0 ? (
          <div
            className={styles.resultsScroll}
            role="region"
            aria-label="Search results"
          >
            <div className={styles.sectionHeading}>
              <p className={styles.eyebrow}>Search results</p>
              <h2>Choose the right show</h2>
            </div>
            <ShowsList shows={results} />
          </div>
        ) : null}
      </section>
      {!results ? (
        <>
          {tracked.length > 0 ? (
            <section
              className={styles.trackedSummary}
              aria-labelledby="tracked-summary-title"
            >
              <div>
                <p className={styles.eyebrow}>In your scope</p>
                <h2 id="tracked-summary-title">
                  Tracked {formatTrackedCount(tracked.length)}
                </h2>
                <p>
                  {tracked
                    .slice(0, 3)
                    .map((radar) => radar.show.title)
                    .join(' · ')}
                </p>
              </div>
              <Link className={styles.arrowLink} to="/tracked">
                View all <span aria-hidden="true">↗</span>
              </Link>
            </section>
          ) : null}
          <section className={styles.steps} aria-labelledby="steps-title">
            <div className={styles.sectionHeading}>
              <p className={styles.eyebrow}>Simple by design</p>
              <h2 id="steps-title">One clear focus. Three small steps.</h2>
            </div>
            <ol>
              <li>
                <span>01</span>
                <strong>Find a show</strong>
                <p>Search TVmaze directly from your browser.</p>
              </li>
              <li>
                <span>02</span>
                <strong>Track the next season</strong>
                <p>Pin one provider-listed future season.</p>
              </li>
              <li>
                <span>03</span>
                <strong>Get date updates</strong>
                <p>See a toolbar badge when the exact date changes.</p>
              </li>
            </ol>
          </section>
          <section className={styles.bento} aria-label="Product benefits">
            <article className={styles.bentoPrimary}>
              <span>SEASON 04</span>
              <strong>
                Exact dates.
                <br />
                Less noise.
              </strong>
              <p>No rumors, trailers, episode schedules, or renewal guesses.</p>
            </article>
            <article>
              <span>PRIVATE BY DEFAULT</span>
              <strong>Stored in Chrome.</strong>
              <p>No account, backend, analytics, or cloud sync.</p>
            </article>
            <article>
              <span>QUIETLY WATCHING</span>
              <strong>Badge-based updates.</strong>
              <p>
                Found, moved, or withdrawn—review each update inside
                seasonScope.
              </p>
            </article>
          </section>
        </>
      ) : null}
    </div>
  )
}
