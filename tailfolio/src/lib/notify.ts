"use client";

/** Device notifications for alerts. Uses the service worker when available (works on phones and installed apps). */

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;

export async function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

export async function requestNotifications(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return "default";
  }
}

/** Shows a system notification if the person allowed it. Tapping it opens `url`. */
export async function showNotification(title: string, body: string, url: string) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  const options: NotificationOptions = { body, icon: "/pwa-icon/192", badge: "/pwa-icon/192", tag: url, data: { url } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    /* fall back to a plain notification */
  }
  try {
    new Notification(title, options);
  } catch {
    /* notifications unavailable */
  }
}
