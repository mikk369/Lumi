const form = document.querySelector("#login");
const username = document.querySelector("#username");
const password = document.querySelector("#password");
const reveal = document.querySelector("#reveal");
const submit = form.querySelector(".primary");
const message = document.querySelector("#message");
const checking = document.querySelector("#checking");
const offlineKey = "lumi-owner-session";

function lock() {
  localStorage.removeItem(offlineKey);
  document.body.hidden = true;
  document.body.inert = true;
  location.replace("./");
}

function showLogin(error = "") {
  localStorage.removeItem(offlineKey);
  checking.remove();
  form.hidden = false;
  message.textContent = error;
  submit.disabled = false;
}

async function post(route, body = {}) {
  return fetch("./" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
}

reveal.onclick = () => {
  const hidden = password.type === "password";
  password.type = hidden ? "text" : "password";
  reveal.textContent = hidden ? "Hide" : "Show";
};

form.onsubmit = async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  message.textContent = "";
  try {
    const response = await post("login", {
      username: username.value.trim(),
      password: password.value,
    });
    if (response.status === 401) {
      password.value = "";
      password.focus();
      return showLogin("Incorrect username or password.");
    }
    if (response.status === 429)
      return showLogin("Too many attempts. Try again in a minute.");
    if (!response.ok) return showLogin("Sign-in failed. Check the site address.");
    password.value = "";
    location.replace("./");
  } catch {
    showLogin("Cannot reach Lumi. Check your connection and try again.");
  }
};

async function start() {
  let access, response;
  try {
    response = await post("session");
  } catch {
    // Only an offline browser with a previous unexpired sign-in may reopen.
    if (!navigator.onLine)
      access = JSON.parse(localStorage.getItem(offlineKey) || "null");
    if (!access) return showLogin("Connect to the internet to sign in.");
  }

  if (response) {
    if (!response.ok)
      return showLogin("Cannot verify this session. Check the site address.");
    access = await response.json();
    if (!access.role) return showLogin();
    // Only the role and expiry are kept offline. The cookie stays HttpOnly.
    localStorage.setItem(offlineKey, JSON.stringify(access));
  }

  const expired = () => !(access.expires > Date.now());
  if (expired() || access.role !== "Owner") return showLogin();

  window.addEventListener("lumi-locked", lock, { once: true });
  window.addEventListener("storage", (event) => {
    if (event.key === offlineKey && !event.newValue) lock();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && expired()) lock();
  });
  setInterval(() => {
    if (expired()) lock();
  }, 5000);

  document.body.className = "";
  document.body.dataset.role = access.role;
  document.body.innerHTML = `
    <header>
      <img width="40" height="40" src="moon.png" alt="" />Lumi
      <button id="theme" aria-label="Toggle night mode"></button>
    </header>
    <small id="status"></small>
    <main></main>
    <nav></nav>
    <dialog><form></form></dialog>`;
  await import("./main.mjs");
}

start().catch(() => {
  document.body.textContent =
    "Lumi could not open this device's log. Reconnect and reload. Do not clear site data.";
});
