"use client";

import { ElysiumAlertsWatcher } from "./alerts-watcher";

/** Keeps the alert checker mounted for as long as the Elysium page is open. */
export function AlertsWatcherMount() {
  return <ElysiumAlertsWatcher />;
}
