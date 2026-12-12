// Over-the-air updates are signed: scripts/release-ota.js signs the manifest, and js/ota.js (run for real in the
// sandbox, with WebCrypto) downloads nothing unless the signature matches its PUBLIC_KEY.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { makeEnv, ROOT } = require('./helpers');
const { sign, verify, publicKeyIn } = require('../scripts/release-ota.js');

const pair = () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { pub: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), priv: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
};
const ours = pair(), theirs = pair();
const FILE = 'js/app.js', BODY = 'window.X = 1;\n';
const manifest = (extra = {}) => ({ version: '99', minNativeBuild: 1, notes: '', base: 'https://example.test/99/',
  files: [{ path: FILE, size: BODY.length, sha256: crypto.createHash('sha256').update(BODY).digest('hex') }], ...extra });

/** js/ota.js with `key` as PUBLIC_KEY, on a fake Android whose server returns `served` as manifest.json. */
async function phone(served, key = ours.pub) {
  const fetched = [], written = [];
  const plugin = { getInfo: async () => ({ build: '1' }), addListener() {},
    writeFile: async o => written.push(o.path), getUri: async () => ({ uri: 'file:///data/ota/99' }) };
  const env = makeEnv({ globals: {
    desktop: { platform: 'android' }, APP_BUILD: { version: '1' },
    capacitorExports: { registerPlugin: () => plugin, WebView: {} },
    crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa, Uint8Array,
    fetch: async url => {
      fetched.push(url);
      if (/manifest\.json/.test(url)) return { ok: true, json: async () => JSON.parse(JSON.stringify(served)) };
      return { ok: true, arrayBuffer: async () => new TextEncoder().encode(BODY).buffer };
    },
  } });
  const src = fs.readFileSync(path.join(ROOT, 'js/ota.js'), 'utf8');
  assert.match(src, /const PUBLIC_KEY = '[^']*';/);
  env.ctx.document.addEventListener = () => {};
  env.getModule('js/ota.js', src.replace(/const PUBLIC_KEY = '[^']*';/, `const PUBLIC_KEY = '${key}';`));
  await env.load('js/ota.js');
  const status = await env.ctx.integrations.OTA.check({ force: true });
  return { status, fetched, written, ready: env.ctx.integrations.OTA.ready };
}

test('a manifest signed with our key is downloaded', async () => {
  const r = await phone(sign(manifest(), ours.priv));
  assert.equal(r.status, 'ready');
  assert.deepEqual(r.written, ['ota/99/' + FILE]);
});

test('unsigned, wrongly signed or tampered manifests download nothing', async () => {
  const signed = sign(manifest(), ours.priv);
  const cases = {
    unsigned: manifest(),
    'other key': sign(manifest(), theirs.priv),
    'payload changed': { ...signed, signed: signed.signed.replace('example.test', 'evil.test') },
    'plain fields changed': { ...signed, base: 'https://evil.test/', version: '100' }, // only the signed text counts
    'garbage signature': { ...signed, signature: '!!' },
  };
  for (const [name, m] of Object.entries(cases)) {
    const r = await phone(m);
    if (name === 'plain fields changed') { assert.equal(r.status, 'ready', name); assert.ok(r.fetched.every(u => !/evil/.test(u)), name); continue; }
    assert.equal(r.status, 'unsigned', name);
    assert.equal(r.fetched.length, 1, `${name}: only the manifest was fetched`);
    assert.deepEqual(r.written, [], name);
  }
});

test('a phone without a public key accepts no update at all', async () => {
  const r = await phone(sign(manifest(), ours.priv), '');
  assert.equal(r.status, 'unsigned');
});

test('the signed manifest keeps the plain fields, for phones on a bundle from before signing', () => {
  const m = sign(manifest(), ours.priv);
  assert.deepEqual(JSON.parse(m.signed), manifest());
  for (const k of Object.keys(manifest())) assert.deepEqual(m[k], manifest()[k]);
  assert.ok(verify(m, ours.pub));
  assert.ok(!verify(m, theirs.pub));
  assert.ok(!verify(m, ''), 'no key: the release script refuses to publish');
});

test('the release script finds the key in a copy of js/ota.js', () => {
  assert.equal(publicKeyIn("  const PUBLIC_KEY = 'abc';"), 'abc');
  assert.equal(publicKeyIn("  const PUBLIC_KEY = '';"), '');
  assert.equal(publicKeyIn('nothing here'), '');
});
