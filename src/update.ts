// A tab that stays open for days keeps running the old code. Look for a newer build now and then; when there is one, offer a one-tap reload.
const current = () => [...document.scripts].map((s) => s.src).find((u) => /app-[A-Za-z0-9]+\.js/.test(u))?.match(/app-[A-Za-z0-9]+\.js/)?.[0];

let shown = false;
async function check() {
  const me = current(); if (!me || shown) return;
  try {
    const html = await (await fetch(`${location.pathname}?_=${Date.now()}`, { cache: 'no-store' })).text();
    const latest = html.match(/app-[A-Za-z0-9]+\.js/)?.[0];
    if (latest && latest !== me) offer();
  } catch { /* offline: nothing to do */ }
}

function offer() {
  shown = true;
  const b = document.createElement('button');
  b.id = 'updateBar'; b.textContent = '🔄 New version ready — tap to update';
  b.onclick = () => location.reload();
  document.body.appendChild(b);
}

export function watchForUpdates() {
  setInterval(() => void check(), 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
  addEventListener('focus', () => void check());
  setTimeout(() => void check(), 3000);
}

/** Any script error is shown on the screen (red box, tap to close), so a bug on the phone can be read from a photo instead of guessed. */
export function showErrors() {
  const show = (text: string) => {
    let box = document.getElementById('errBox');
    if (!box) { box = document.createElement('pre'); box.id = 'errBox'; box.onclick = () => box!.remove(); document.body.appendChild(box); }
    box.textContent = (box.textContent ? box.textContent + '\n' : '') + text.slice(0, 300);
  };
  addEventListener('error', (e) => show(`⚠ ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
  addEventListener('unhandledrejection', (e) => show(`⚠ ${(e.reason && (e.reason.stack || e.reason.message)) || e.reason}`));
}
