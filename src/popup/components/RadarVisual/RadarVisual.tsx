import type { ReactNode } from 'react'
import { cx } from '../../utils/cx'
import styles from './RadarVisual.module.css'

type RadarVisualProps = {
  className?: string
  children?: ReactNode
}

export function RadarVisual({ className, children }: RadarVisualProps) {
  return (
    <div className={cx(styles.radarVisual, className)} aria-hidden="true">
      <div className={styles.orbit}>
        <span />
      </div>
      {children}
    </div>
  )
}
