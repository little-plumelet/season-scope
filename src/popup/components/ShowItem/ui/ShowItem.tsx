import { Link } from 'react-router-dom'
import type { RadarShow } from '../../../../domain'
import { ShowCardPoster } from '../../ShowCardPoster'
import { cx } from '../../../utils/cx'
import styles from './ShowItem.module.css'

export type ShowItemProps = { show: RadarShow; detailLayout?: boolean }
export function ShowItem({ show, detailLayout }: ShowItemProps) {
  const outlet = show.network ?? show.webChannel
  const distinguishingDetails = [outlet, show.language, ...(show.genres ?? [])]
    .filter(Boolean)
    .join(' · ')

  return (
    <li className={cx(styles.result, detailLayout && styles.resultWithNext)}>
      <Link
        className={cx(styles.cardLink, detailLayout && styles.cardLinkExpanded)}
        to={`/show/${show.providerId}?from=search`}
      >
        <ShowCardPoster
          posterUrl={show.posterUrl}
          title={show.title}
          variant={detailLayout ? 'fill' : 'default'}
        />
        <div className={styles.layout}>
          <p className={styles.resultTitle}>{show.title}</p>
          <p className={styles.resultMeta}>
            {show.premiered
              ? `First aired ${show.premiered}`
              : 'First air date unknown'}{' '}
            · {show.status}
          </p>
          {distinguishingDetails ? (
            <p className={styles.resultMetaMuted}>{distinguishingDetails}</p>
          ) : null}
        </div>
      </Link>
    </li>
  )
}
