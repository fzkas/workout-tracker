import { Store } from './store.js';
import { UI } from './ui.js';
import { integrations } from './integrations.js';

/* Over-the-air updates for the Android app (only loaded in the Android build).
 *
 * The phone checks manifest.json on the repo's `ota` branch. If there is a newer web bundle that works with
 * this APK, every file is downloaded, checked against its SHA-256 and stored in the app's private storage.
 * The switch happens the next time the app goes to the background (or right away from Settings).
 *
 * Signed: manifest.json carries `signed` (the manifest as exact JSON text) and `signature` (ECDSA P-256 / SHA-256 over
 * that text, made by `npm run release` with the private key that stays on the laptop). Only the signed text is used;
 * the plain copy next to it is for builds from before signing. Every installed bundle was signed, so every bundle
 * that runs this check carries it on (the release script refuses to publish a bundle without PUBLIC_KEY).
 *
 * Safety: the new bundle is first loaded *without* being made permanent. Only once it has started up
 * correctly does it persist itself. If it fails to start, the next cold start falls back to the previous one.
 * Installing a newer APK always resets to the files inside that APK.
 */
function install() {
  if (!Store.desktop || Store.desktop.platform !== 'android' || !window.capacitorExports) return;

  // GitHub's API returns the current manifest (raw.githubusercontent.com can serve a copy up to ~5 min old).
  // The bundle files themselves come from raw.githubusercontent.com: each build has its own folder, so never stale.
  const MANIFEST_URL = 'https://api.github.com/repos/fzkas/workout-tracker/contents/manifest.json?ref=ota';
  // SPKI, base64. Written by `npm run ota-key`; the matching private key never enters the repo.
  const PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE3M4wPCSjaWpviKC1KEtKiWGv5hfuh7zIif16L5JmGqKjZEJN7DtbEOQfdmOanxtLI1GQEnEfIm8+19dekOYGww==';
  const CHECK_EVERY = 60 * 60 * 1000; // at most hourly, on start/resume
  const cx = window.capacitorExports;
  const reg = cx.registerPlugin;
  const WebView = cx.WebView || reg('WebView');
  const Filesystem = reg('Filesystem');
  const AppPlugin = reg('App');

  const current = () => (window.APP_BUILD && +window.APP_BUILD.version) || 0;
  const LS = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} },
  };

  let ready = null;      // { version, path } downloaded and verified, waiting to be applied
  let checking = false;

  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };

  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  /** The signed manifest, or null if it is unsigned or the signature does not match PUBLIC_KEY. */
  async function verified(m) {
    if (!PUBLIC_KEY || !m || typeof m.signed !== 'string' || typeof m.signature !== 'string') return null;
    try {
      const key = await crypto.subtle.importKey('spki', unb64(PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(m.signature), new TextEncoder().encode(m.signed));
      return ok ? JSON.parse(m.signed) : null;
    } catch (e) { return null; } // bad base64 or key: not signed by us
  }

  async function nativeBuild() {
    try { return +(await AppPlugin.getInfo()).build || 0; } catch (e) { return 0; }
  }

  /** Check for and download an update. Returns a status string. */
  async function check({ force = false } = {}) {
    if (checking) return 'busy';
    if (!force && Date.now() - (+LS.get('ota-last-check') || 0) < CHECK_EVERY) return 'skipped';
    checking = true;
    try {
      const res = await fetch(MANIFEST_URL, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } });
      if (!res.ok) return 'offline';
      LS.set('ota-last-check', String(Date.now())); // only throttle after a successful check
      const m = await verified(await res.json());
      if (!m) return 'unsigned';
      if (!(+m.version > current())) return 'up-to-date';
      if (+m.minNativeBuild > (await nativeBuild())) return 'needs-apk';
      if (ready && ready.version === +m.version) return 'ready';

      const dir = `ota/${m.version}`;
      for (const f of m.files) {
        const r = await fetch(m.base + f.path, { cache: 'no-store' });
        if (!r.ok) throw new Error(`download failed: ${f.path}`);
        const buf = await r.arrayBuffer();
        const sum = hex(await crypto.subtle.digest('SHA-256', buf));
        if (sum !== f.sha256) throw new Error(`checksum mismatch: ${f.path}`);
        const text = /\.(html|js|css|json|svg|txt)$/i.test(f.path);
        await Filesystem.writeFile({
          path: `${dir}/${f.path}`, directory: 'DATA', recursive: true,
          data: text ? new TextDecoder().decode(buf) : b64(buf), ...(text ? { encoding: 'utf8' } : {}),
        });
      }
      const uri = (await Filesystem.getUri({ path: dir, directory: 'DATA' })).uri;
      ready = { version: +m.version, path: decodeURIComponent(uri.replace(/^file:\/\//, '')), notes: m.notes || '' };
      return 'ready';
    } catch (e) {
      console.warn('update check failed', e);
      return 'error';
    } finally {
      checking = false;
    }
  }

  /** Switch the WebView to the downloaded bundle (reloads the page). */
  async function apply() {
    if (!ready) return false;
    await Store.flushNow(); // written before the page reloads
    LS.set('ota-trial', JSON.stringify(ready));
    await WebView.setServerBasePath({ path: ready.path }); // not persisted yet
    return true;
  }

  /** Called by every bundle once it has started up fine. */
  async function confirmBoot() {
    const trial = LS.get('ota-trial');
    if (!trial) return;
    LS.del('ota-trial');
    try {
      const t = JSON.parse(trial);
      if (+t.version === current()) {
        await WebView.persistServerBasePath();
        LS.set('ota-applied', String(t.version));
        UI.toast('App updated ✓');
        cleanup(t.version);
      }
    } catch (e) { console.warn(e); }
  }

  async function cleanup(keep) {
    try {
      const { files } = await Filesystem.readdir({ path: 'ota', directory: 'DATA' });
      for (const f of files) {
        const name = typeof f === 'string' ? f : f.name;
        if (+name !== +keep) await Filesystem.rmdir({ path: `ota/${name}`, directory: 'DATA', recursive: true }).catch(() => {});
      }
    } catch (e) { /* nothing to clean */ }
  }

  /** Go back to the files that came inside the installed APK. */
  async function resetToBuiltIn() {
    await Store.flushNow(); // written before the page reloads
    LS.del('ota-trial');
    LS.del('ota-applied');
    // 'public' is the asset folder inside the APK; once persisted, startup ignores it (not a real file path)
    await WebView.setServerAssetPath({ path: 'public' });
    await WebView.persistServerBasePath().catch(() => {});
  }

  integrations.OTA = { check, apply, resetToBuiltIn, current, get ready() { return ready; } };

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      confirmBoot();
      check().then(s => { if (s === 'ready') UI.toast('Update downloaded — it installs next time you leave the app'); });
    }, 2500);
    AppPlugin.addListener('resume', () => check());
    // apply quietly when the app goes to the background, unless a timer is running
    AppPlugin.addListener('pause', () => {
      if (ready && !UI.Timer.end) apply();
    });
  });
}

install();
