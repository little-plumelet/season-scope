import type { ReactNode } from 'react'
import { RadarVisual } from '../RadarVisual/RadarVisual'
import { cx } from '../../utils/cx'
import styles from './IntroHero.module.css'

type IntroHeroProps = {
  page: 'home' | 'about'
  eyebrow: string
  title: ReactNode
  subtitle: ReactNode
  children: ReactNode
  radarContent?: ReactNode
}

export function IntroHero({
  page,
  eyebrow,
  title,
  subtitle,
  children,
  radarContent,
}: IntroHeroProps) {
  const titleId = `${page}-title`
  return (
    <section
      className={cx(styles.hero, page === 'about' && styles.about)}
      aria-labelledby={titleId}
    >
      <div className={styles.copy}>
        <p className="eyebrow">{eyebrow}</p>
        <h1 id={titleId}>{title}</h1>
        <p className={styles.lede}>{subtitle}</p>
        {children}
      </div>
      <div className={styles.visual}>
        <RadarVisual className={styles.radar}>{radarContent}</RadarVisual>
      </div>
    </section>
  )
}
