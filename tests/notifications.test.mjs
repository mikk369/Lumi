import test from "node:test";
import assert from "node:assert/strict";
import { registerReminder } from "../app/notifications.mjs";
test("permission is requested only for valid times, and denial never subscribes", async () => {
  let asks = 0;
  const input = {
    permission: () => {
      asks++;
      return "denied";
    },
  };
  await assert.rejects(registerReminder({ ...input, minutes: 0 }), /Choose/);
  await assert.rejects(
    registerReminder({ ...input, minutes: 10 }),
    /Notifications/,
  );
  assert.equal(asks, 1);
});
test("subscription sends only endpoint and minutes, rolls back a failed registration", async () => {
  let cleared = false;
  const input = {
    key: "AQID",
    minutes: 70,
    permission: () => "granted",
    registration: {
      pushManager: {
        getSubscription: async () => null,
        subscribe: async (options) => {
          assert.deepEqual([...options.applicationServerKey], [1, 2, 3]);
          assert.ok(options.userVisibleOnly);
          return {
            endpoint: "test",
            unsubscribe: async () => {
              cleared = true;
            },
          };
        },
      },
    },
  };
  await registerReminder({
    ...input,
    api: async (route, body) => {
      assert.equal(route, "subscribe");
      assert.deepEqual(body, { endpoint: "test", minutes: 70 });
    },
  });
  assert.equal(cleared, false);
  await assert.rejects(
    registerReminder({
      ...input,
      api: async () => {
        throw Error("offline");
      },
    }),
    /offline/,
  );
  assert.ok(cleared);
});
test("worker notification is generic and focuses an open app", async () => {
  let pending,
    notification,
    focused = false;
  globalThis.self = {
    registration: {
      scope: "https://example.test/",
      showNotification: async (name, options) => {
        notification = options;
      },
    },
    clients: {
      matchAll: async () => [
        {
          url: "https://example.test/",
          focus() {
            focused = true;
          },
        },
      ],
    },
  };
  await import("../app/sw.js");
  const event = {
    waitUntil(task) {
      pending = task;
    },
    notification: { close() {} },
    data: "private",
  };
  self.onpush(event);
  await pending;
  assert.doesNotMatch(notification.body, /private/);
  self.onnotificationclick(event);
  await pending;
  assert.ok(focused);
});
