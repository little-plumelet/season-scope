import styles from './LoadingSpinner.module.css'

export function LoadingSpinner() {
  return <span className={styles.spinner} aria-hidden="true" />
}
