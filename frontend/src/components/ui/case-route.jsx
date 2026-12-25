import { Check, Pause, XCircle } from "lucide-react";
import { routePosition, routeStops, statusLabel } from "../../lib/case-status.mjs";
import styles from "./case-route.module.css";

function stopState(index, position) {
  if (position.state === "complete") return index === position.index ? "complete" : "done";
  if (index < position.index) return "done";
  if (index === position.index) return position.state;
  return "upcoming";
}

const stateText = { done: "Completed", current: "Current", hold: "On hold", complete: "Closed", upcoming: "Upcoming" };

/** Full case route with labelled stops, for the case detail page. */
export function CaseRoute({ status }) {
  const position = routePosition(status);
  if (position.state === "cancelled") {
    return <p className={styles.cancelled}><XCircle size={20} aria-hidden="true" /><span><strong>Cancelled.</strong> This case was cancelled and will not progress further.</span></p>;
  }
  return (
    <ol className={styles.route} style={{ "--stops": routeStops.length }} aria-label={`Case route, currently ${statusLabel(status)}`}>
      {routeStops.map((stop, index) => {
        const state = stopState(index, position);
        const current = ["current", "hold", "complete"].includes(state);
        return (
          <li key={stop.status} className={styles.stop} data-state={state} aria-current={current ? "step" : undefined}>
            <span className={styles.marker}>
              {state === "done" && <Check size={16} strokeWidth={3} aria-hidden="true" />}
              {state === "complete" && <Check size={16} strokeWidth={3} aria-hidden="true" />}
              {state === "hold" && <Pause size={14} strokeWidth={3} aria-hidden="true" />}
            </span>
            <span className={styles.stopLabel}>{stop.label}<span className="sr-only">: {stateText[state]}</span></span>
            {current && <span className={styles.stopState} aria-hidden="true">{state === "hold" ? "On hold" : state === "complete" ? "Done" : "Now"}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Compact case route for lists: dots for each stop and the current stop name. */
export function CaseRouteCompact({ status }) {
  const position = routePosition(status);
  const current = position.index >= 0 ? routeStops[position.index] : null;
  return (
    <div className={styles.compact}>
      <span className={styles.dots} aria-hidden="true">
        {routeStops.map((stop, index) => (
          <span key={stop.status} style={{ display: "contents" }}>
            {index > 0 && <span className={styles.link} data-done={position.state !== "cancelled" && index <= position.index} />}
            <span className={styles.dot} data-state={position.state === "cancelled" ? "upcoming" : stopState(index, position)} />
          </span>
        ))}
      </span>
      <span className={styles.compactLabel}>
        {position.state === "cancelled" ? "Cancelled" : <>Stop {position.index + 1} of {routeStops.length}: <strong>{position.state === "hold" ? "On hold" : current.label}</strong></>}
      </span>
    </div>
  );
}
