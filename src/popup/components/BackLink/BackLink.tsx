import { Link } from 'react-router-dom'
import styles from './BackLink.module.css'

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link className={styles.backLink} to={to}>
      <span className={styles.content}>
        <span aria-hidden="true">←</span>
        {label}
      </span>
    </Link>
  )
}
