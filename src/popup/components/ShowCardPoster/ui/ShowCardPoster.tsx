import { tvmazePosterUrl } from '../../../../providers/tvmaze/posterUrl'
import { cx } from '../../../utils/cx'
import styles from './ShowCardPoster.module.css'

const variantClass = {
  default: undefined,
  fill: styles.posterFrameFill,
  compact: styles.posterFrameCompact,
} as const
export type ShowCardPosterProps = {
  posterUrl?: string
  title: string
  variant?: keyof typeof variantClass
}
export function ShowCardPoster({
  posterUrl,
  title,
  variant = 'default',
}: ShowCardPosterProps) {
  const safePosterUrl = tvmazePosterUrl(posterUrl)
  return (
    <div className={cx(styles.posterFrame, variantClass[variant])}>
      {safePosterUrl ? (
        <img
          className={styles.posterImg}
          src={safePosterUrl}
          alt={`${title} poster`}
          width={46}
          height={69}
        />
      ) : null}
    </div>
  )
}
