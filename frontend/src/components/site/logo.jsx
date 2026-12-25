import Link from "next/link";
import { Route } from "lucide-react";
import styles from "./site.module.css";

export default function Logo({ href = "/", inverse = false }) {
  return (
    <Link href={href} className={styles.logo} data-inverse={inverse || undefined}>
      <span className={styles.logoMark} aria-hidden="true"><Route size={18} strokeWidth={2.25} /></span>
      <span>CaseRoute</span>
    </Link>
  );
}
