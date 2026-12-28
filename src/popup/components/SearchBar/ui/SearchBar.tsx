import { useState, type FormEvent } from 'react'
import type { RadarShow } from '../../../../domain'
import { tvmazeClient } from '../../../../providers/tvmaze'
import styles from './SearchBar.module.css'

export type SearchBarSubmitPayload = { seriesName: string }
type SearchBarProps = {
  onSearchSuccess?: (shows: RadarShow[]) => void
  onSearchError?: (message: string) => void
  onLoadingChange?: (loading: boolean) => void
}

export function SearchBar({
  onSearchSuccess,
  onSearchError,
  onLoadingChange,
}: SearchBarProps) {
  const [seriesName, setSeriesName] = useState('')
  const [searching, setSearching] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = seriesName.trim()
    if (!query || searching) return
    setSearching(true)
    onLoadingChange?.(true)
    try {
      onSearchSuccess?.(await tvmazeClient.searchShows(query))
    } catch (error) {
      onSearchError?.(
        error instanceof Error
          ? error.message
          : 'Search failed. Please try again.',
      )
    } finally {
      setSearching(false)
      onLoadingChange?.(false)
    }
  }

  return (
    <form
      className={styles.root}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <label className={styles.field}>
        <div className={styles.inputRow}>
          <input
            type="text"
            name="seriesName"
            value={seriesName}
            onChange={(event) => setSeriesName(event.target.value)}
            placeholder="Series name (e.g. The Bear)"
            autoComplete="off"
            aria-label="Series name"
          />
          <button
            type="submit"
            className={`accent-action ${styles.searchButton}`}
            disabled={!seriesName.trim() || searching}
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
        </div>
      </label>
    </form>
  )
}
