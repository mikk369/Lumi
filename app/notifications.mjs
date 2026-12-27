function applicationKey(value) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
export async function registerReminder({
  permission,
  registration,
  api,
  key,
  minutes,
}) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    throw Error("Choose 1 to 1440 whole minutes.");
  if ((await permission()) !== "granted")
    throw Error("Notifications are off. Check notification settings for Lumi.");
  const manager = (await registration).pushManager;
  const previous = await manager.getSubscription();
  const subscription =
    previous ||
    (await manager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationKey(key),
    }));
  try {
    return await api("subscribe", { endpoint: subscription.endpoint, minutes });
  } catch (error) {
    if (!previous) await subscription.unsubscribe().catch(() => {});
    throw error;
  }
}
export async function showNotificationControls(panel, api, minutes) {
  panel.innerHTML = "<h3>Background reminder</h3><p>Checking this device…</p>";
  const message = panel.querySelector("p");
  if (
    !("Notification" in window) ||
    !navigator.serviceWorker ||
    !("PushManager" in window)
  ) {
    message.textContent =
      "On iPhone, add Lumi to your Home Screen, then open it from the icon.";
    return;
  }
  try {
    const { publicKey, minutes: enabled } = await api("reminders");
    if (!publicKey) {
      message.textContent =
        "Background delivery is off on this server. Today reminders still work.";
      return;
    }
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) {
      message.textContent = "Reopen Lumi when installation finishes.";
      return;
    }
    const field = document.createElement("input");
    field.type = "number";
    field.min = 1;
    field.max = 1440;
    field.placeholder = "Minutes after feed";
    field.value = enabled || minutes || "";
    field.setAttribute(
      "aria-label",
      "Minutes after feed for background reminder",
    );
    const enable = document.createElement("button"),
      disable = document.createElement("button");
    disable.textContent = "Turn off background reminder";
    panel.append(field, enable, disable);
    const update = (value) => {
      message.textContent = value
        ? "Enabled on this device · " +
          value +
          " min after the last synced feed."
        : "Optional. Choose minutes after the latest synced feed. Delivery can be delayed.";
      disable.hidden = !value;
      enable.textContent = value
        ? "Update background reminder"
        : "Enable background reminder";
    };
    update(enabled);
    enable.onclick = async () => {
      enable.disabled = disable.disabled = true;
      try {
        const result = await registerReminder({
          permission: () => Notification.requestPermission(),
          registration,
          api,
          key: publicKey,
          minutes: field.valueAsNumber,
        });
        update(result.minutes);
      } catch (e) {
        message.textContent = e.message;
      } finally {
        enable.disabled = disable.disabled = false;
      }
    };
    disable.onclick = async () => {
      enable.disabled = disable.disabled = true;
      try {
        await api("subscribe", { minutes: 0 });
        update(0);
        const sub = await registration.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      } catch (e) {
        message.textContent = e.message;
      } finally {
        enable.disabled = disable.disabled = false;
      }
    };
  } catch (e) {
    message.textContent = e.message;
  }
}
