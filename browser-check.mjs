import { openDatabase, setOwner } from "./account.mjs";
﻿// Run with npm run check:browser on a machine with Playwright and its browsers.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { familyServer } from "./server.mjs";
import { chromium, webkit } from "playwright";
import { mkdir } from "node:fs/promises";

const artifacts = new URL("./browser-results/", import.meta.url);
await mkdir(artifacts, { recursive: true });
async function testServer() {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const owner = randomBytes(32).toString("hex");
  const base = "http://127.0.0.1:" + port;
  const db = openDatabase(":memory:");
  await setOwner(db, "test-owner", owner);
  const service = familyServer(db, base);
  service.listen(port, "127.0.0.1");
  await once(service, "listening");
  return { service, base, owner };
}

for (const engine of [webkit, chromium]) {
  const browser = await engine.launch();
  try {
    for (const width of [320, 390]) {
      const { service, base, owner } = await testServer();
      try {
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          isMobile: true,
          hasTouch: true,
          timezoneId: "Europe/Tallinn",
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const button = (name) =>
          page.getByRole("button", { name, exact: true });
        const screen = async (name) => {
          assert.ok(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
            name + " overflows",
          );
          const { fileURLToPath } = await import("node:url");
          await page.screenshot({
            path: fileURLToPath(
              new URL(
                engine.name() + "-" + width + "-" + name + ".png",
                artifacts,
              ),
            ),
            fullPage: true,
          });
        };
        await page.goto(base);
        const signIn = button("Sign in");
        const field = page.getByLabel("Password", { exact: true });
        await signIn.waitFor();
        assert.equal(await page.locator("nav").count(), 0);
        assert.equal(await page.locator("#checking").isVisible(), false);
        await button("Show").click();
        assert.equal(await field.getAttribute("type"), "text");
        await button("Hide").click();
        assert.equal(await field.getAttribute("type"), "password");
        await screen("login");
        await page.getByLabel("Username").fill("test-owner");
        await field.fill("wrong");
        await signIn.click();
        await page.getByText(/Incorrect username or password/).waitFor();
        assert.equal(await page.locator("nav").count(), 0);
        await field.fill(owner);
        await signIn.click();
        await page.locator("#status").filter({ hasText: "Synced" }).waitFor();
        await button("Bottle").click();
        await page.locator("[name=amount]").fill("105");
        await button("Save bottle").click();
        await page
          .locator("section")
          .getByText(/105 ml/)
          .waitFor();
        await button("Profile").click();
        await page.locator("#minutes").fill("90");
        await button("Save reminder").click();
        await page.getByText("Reminder saved", { exact: true }).waitFor();
        await button("Today").click();
        await page.locator(".remind").waitFor();
        await button("Wet").click();
        await page.locator("[data-undo]").waitFor();
        await screen("today");
        await page.reload();
        await page.locator(".row").filter({ hasText: "Wet" }).waitFor();
        await page.locator(".remind").waitFor();
        await button("History").click();
        await page.locator("#query").fill("formula");
        assert.equal(await page.locator("#results .row").count(), 1);
        await screen("history");
        await button("Growth").click();
        await button("Add weight").click();
        await page.locator("[name=amount]").fill("3.125");
        await button("Save weight").click();
        await page.locator("strong").filter({ hasText: "3.125 kg" }).waitFor();
        await button("Stats").click();
        await button("30 days").click();
        assert.equal(await page.locator("tbody tr").count(), 30);
        await screen("report");
        if (engine === chromium) {
          await page.waitForFunction(
            () => navigator.serviceWorker.controller !== null,
          );
          await context.setOffline(true);
          await page.reload();
          await button("Dirty").click();
          await page.locator("[data-undo]").waitFor();
          await page.reload();
          await page.locator(".row").filter({ hasText: "Dirty" }).waitFor();
          await context.setOffline(false);
        }
        await page.locator("#status").filter({ hasText: "Synced" }).waitFor();
        await button("Profile").click();
        assert.equal(await page.locator("#invite").count(), 0);
        const partner = await browser.newPage();
        partner.setDefaultTimeout(12000);
        partner.on("pageerror", (error) => errors.push(error.message));
        await partner.goto(base);
        await partner.getByLabel("Username").fill("test-owner");
        await partner.getByLabel("Password", { exact: true }).fill(owner);
        await partner.getByRole("button", { name: "Sign in" }).click();
        await partner.locator("section").getByText(/105 ml/).waitFor();
        await partner.getByRole("button", { name: "Profile" }).click();
        await partner.getByText("Signed in as Owner").waitFor();
        assert.equal(await partner.locator("#invite").count(), 0);
        page.once("dialog", (dialog) => dialog.accept());
        await button("Sign out other devices").click();
        await partner.locator("#username").waitFor();
        assert.equal(await partner.locator("nav").count(), 0);
        await partner.close();
        await button("Sign out and clear device").click();
        await signIn.waitFor();
        await page.reload();
        await signIn.waitFor();
        assert.equal(await page.locator("nav").count(), 0);
        if (engine === chromium) {
          await context.setOffline(true);
          await page.reload();
          await signIn.waitFor();
          assert.equal(await page.locator("nav").count(), 0);
        }
        assert.deepEqual(errors, []);
        await context.close();
        console.log("Passed", engine.name(), width);
      } finally {
        service.close();
      }
    }
  } finally {
    await browser.close();
  }
}
