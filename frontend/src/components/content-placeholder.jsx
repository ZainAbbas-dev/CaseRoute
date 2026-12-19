import styles from "./content-placeholder.module.css";

export default function ContentPlaceholder() {
  return <div className={styles.placeholder} role="status" aria-label="Content is being prepared" aria-busy="true">
    <span /><span /><span />
  </div>;
}
