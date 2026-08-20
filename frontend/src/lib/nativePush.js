// Registra push notifications nativas (só executa em build Capacitor iOS/Android).
// No navegador/PWA este arquivo não faz nada (usamos Web Push via service worker).
import { api } from "@/lib/api";

export async function initNativePush() {
  const Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== "function" || !Cap.isNativePlatform()) return;
  try {
    const pkg = "@capacitor/push-notifications";
    const { PushNotifications } = await import(/* webpackIgnore: true */ pkg);
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return;

    PushNotifications.addListener("registration", async (token) => {
      try {
        await api.post("/push/native-registration", {
          platform: Cap.getPlatform(),
          token: token.value,
        });
      } catch (e) { console.error("native push registration save failed", e); }
    });
    PushNotifications.addListener("registrationError", (e) => console.error("push reg error", e));
    PushNotifications.addListener("pushNotificationReceived", () => {
      window.dispatchEvent(new Event("notifications:refresh"));
    });
    PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
      const url = action?.notification?.data?.url || "/app";
      window.location.href = url;
    });
    await PushNotifications.register();
  } catch (e) {
    console.error("native push init failed", e);
  }
}
