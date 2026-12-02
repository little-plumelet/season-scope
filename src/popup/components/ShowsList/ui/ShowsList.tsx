import type { RadarShow } from '../../../../domain'
import { ShowItem } from '../../ShowItem'
import styles from './ShowsList.module.css'

export type ShowsListProps = { shows: RadarShow[] }
export function ShowsList({ shows }: ShowsListProps) {
  return (
    <ul className={styles.results}>
      {shows.map((show) => (
        <ShowItem key={show.providerId} show={show} />
      ))}
    </ul>
  )
}
