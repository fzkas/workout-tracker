// Makes the key pair that signs over-the-air updates (once):
//   npm run ota-key
// The private key goes to ~/.config/workout-tracker/ota-signing-key.pem (or OTA_SIGNING_KEY=<path>), readable only
// by you, never into the repo. The public key is written into js/ota.js, which the phone uses to check each update.
// Back the private key up (e.g. a password manager): without it, the next update needs a new key and one APK install.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { KEY_FILE } = require('./release-ota.js');

const ota = path.join(__dirname, '..', 'js/ota.js');
if (fs.existsSync(KEY_FILE)) {
  console.error(`${KEY_FILE} already exists; not replacing it (a new key would lock out phones with the old one).`);
  process.exit(1);
}
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
fs.writeFileSync(KEY_FILE, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const src = fs.readFileSync(ota, 'utf8');
if (!/const PUBLIC_KEY = '[^']*';/.test(src)) throw new Error('js/ota.js: PUBLIC_KEY line not found');
fs.writeFileSync(ota, src.replace(/const PUBLIC_KEY = '[^']*';/, `const PUBLIC_KEY = '${pub}';`));
console.log(`Private key: ${KEY_FILE} (back it up; never commit it)\nPublic key written to js/ota.js; commit that.`);
