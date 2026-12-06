// Copies the web app into www/ for the Android (Capacitor) build.
// - adds Capacitor's runtime + the Android adapter (js/mobile.js) before the app scripts
// - keeps viewport-fit=cover: the app draws edge-to-edge and pads itself with env(safe-area-inset-*)
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const dir of ['css', 'js']) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
for (const f of ['icon.png', 'icon.svg']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.copyFileSync(path.join(root, 'node_modules/@capacitor/core/dist/capacitor.js'), path.join(out, 'capacitor.js'));

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const first = '<script src="js/exercises.js"></script>';
if (!html.includes(first)) throw new Error('index.html changed: cannot find first script tag');
html = html.replace(first, `<script src="capacitor.js"></script>\n  <script src="js/version.js"></script>\n  <script src="js/mobile.js"></script>\n  <script src="js/ota.js"></script>\n  ${first}`);
fs.writeFileSync(path.join(out, 'index.html'), html);

// build number = UTC timestamp (YYYYMMDDHHmmss); the phone only installs updates with a higher number
const version = process.env.BUILD_VERSION || new Date().toISOString().replace(/\D/g, '').slice(0, 14);
fs.writeFileSync(path.join(out, 'js/version.js'), `window.APP_BUILD = { version: '${version}' };\n`);
module.exports = { version, out };
console.log(`www/ ready (build ${version})`);
