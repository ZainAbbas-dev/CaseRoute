import Image from "next/image";
import styles from "./ui.module.css";

export function initials(name) {
  return (name?.trim() || "?").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function Avatar({ name, src, size = 36, alt = "" }) {
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden={alt ? undefined : true}>
      {src ? <Image unoptimized src={src} alt={alt} width={size} height={size} /> : initials(name)}
    </span>
  );
}
