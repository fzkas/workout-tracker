// Publishes an over-the-air update for the Android app.
//   npm run release -- "optional release notes"
// Builds www/ with a new build number, then pushes it to the `ota` branch of this repo as
//   <build>/...files          (the bundle; the latest two are kept)
//   manifest.json             (what the phone checks)
// The manifest is signed with the private key from `npm run ota-key` (default ~/.config/workout-tracker/
// ota-signing-key.pem, or OTA_SIGNING_KEY=<path>); the phone only installs updates whose signature matches
// PUBLIC_KEY in js/ota.js. Lose the key and you need a new key + one APK install; leak it and anyone who can push
// to the `ota` branch can update your phone.
// Native changes (widget, permissions, plugins) still need a new APK: bump versionCode in
// android/app/build.gradle, build it, and the phone will only take updates meant for that APK.
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const KEY_FILE = process.env.OTA_SIGNING_KEY || path.join(os.homedir(), '.config/workout-tracker/ota-signing-key.pem');

/** The PUBLIC_KEY a copy of js/ota.js carries ('' if none). */
const publicKeyIn = src => (src.match(/const PUBLIC_KEY = '([^']*)'/) || [])[1] || '';

/** Adds `signed` (exact JSON text) and `signature` (base64 ECDSA P-256/SHA-256, the format WebCrypto verifies). */
function sign(manifest, privateKeyPem) {
  const signed = JSON.stringify(manifest);
  const signature = crypto.sign('sha256', Buffer.from(signed), { key: privateKeyPem, dsaEncoding: 'ieee-p1363' }).toString('base64');
  return { ...manifest, signed, signature }; // plain fields stay for phones still running an unsigned-era bundle
}

function verify(m, publicKeyB64) {
  if (!publicKeyB64) return false;
  const key = crypto.createPublicKey({ key: Buffer.from(publicKeyB64, 'base64'), format: 'der', type: 'spki' });
  return crypto.verify('sha256', Buffer.from(m.signed), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m.signature, 'base64'));
}

module.exports = { sign, verify, publicKeyIn, KEY_FILE };
if (require.main === module) release();

function release() {
  if (!fs.existsSync(KEY_FILE)) throw new Error(`No signing key at ${KEY_FILE}: run \`npm run ota-key\` first (or set OTA_SIGNING_KEY).`);
  const privateKey = fs.readFileSync(KEY_FILE, 'utf8');
  const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

  const remote = git(['remote', 'get-url', 'origin']);
  const m = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)(\.git)?$/);
  if (!m) throw new Error(`origin is not a GitHub repo: ${remote}`);
  const [, owner, repo] = m;

  const { version, out } = require('./build-www.js');
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const minNativeBuild = +(gradle.match(/versionCode\s+(\d+)/) || [0, 1])[1];

  // list + hash every file in www/
  const files = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else {
        const buf = fs.readFileSync(full);
        files.push({ path: path.relative(out, full).split(path.sep).join('/'), size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
      }
    }
  })(out);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-ota-'));
  try {
    let hasBranch = true;
    try {
      execFileSync('git', ['clone', '--quiet', '--depth', '1', '--branch', 'ota', remote, tmp], { stdio: 'ignore' });
    } catch { hasBranch = false; } // first release: branch doesn't exist yet
    if (!hasBranch) {
      git(['init', '--quiet', '-b', 'ota'], tmp);
      git(['remote', 'add', 'origin', remote], tmp);
    }
    // keep the newest previous bundle too: GitHub caches manifest.json for up to ~5 minutes,
    // so a phone may briefly see the old manifest and must still find its files
    const old = fs.readdirSync(tmp).filter(n => /^\d+$/.test(n)).sort();
    for (const name of old.slice(0, -1)) fs.rmSync(path.join(tmp, name), { recursive: true, force: true });
    fs.cpSync(out, path.join(tmp, version), { recursive: true });
    const manifest = sign({
      version,
      minNativeBuild,
      notes: process.argv.slice(2).join(' '),
      published: new Date().toISOString(),
      base: `https://raw.githubusercontent.com/${owner}/${repo}/ota/${version}/`,
      files,
    }, privateKey);
    // the bundle must carry the key that checks the *next* update, and it must match the key used here
    if (!verify(manifest, publicKeyIn(fs.readFileSync(path.join(out, 'js/ota.js'), 'utf8'))))
      throw new Error('js/ota.js has no PUBLIC_KEY, or it does not match the signing key: nothing published.');
    fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync(path.join(tmp, 'README.md'), '# Over-the-air updates\n\nBuilt by `npm run release` — the Android app downloads from here. Do not edit by hand.\n');
    // publish under the same (GitHub no-reply) identity as this repo, never the global git email
    git(['config', 'user.name', git(['config', 'user.name'])], tmp);
    git(['config', 'user.email', git(['config', 'user.email'])], tmp);
    git(['add', '-A'], tmp);
    git(['commit', '--quiet', '-m', `OTA build ${version}${manifest.notes ? ': ' + manifest.notes : ''}`], tmp);
    git(['push', '--quiet', 'origin', 'HEAD:ota', '--force'], tmp);
    console.log(`Published update ${version} (${files.length} files) — phones pick it up next time the app opens or resumes.`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
