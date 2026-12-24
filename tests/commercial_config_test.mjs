import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import '../js/supabase-public-config.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const fixture = mkdtempSync(join(tmpdir(), 'medcontrol-commercial-'));
const staging = globalThis.MedControlSupabaseConfig;
const stagingRef = new URL(staging.url).hostname.split('.')[0];
const commercialRef = 'fixturecommercial123';
const commercialUrl = `https://${commercialRef}.supabase.co`;
const commercialKey = 'sb_publishable_fixture_for_offline_test';
const environment = {
  ...process.env,
  MEDCONTROL_COMMERCIAL_SUPABASE_REF: commercialRef,
  MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY: commercialKey,
  VERCEL_ENV: 'production',
  MEDCONTROL_COMMERCIAL_DATA_SCHEMA: ''
};

function build(name, overrides = {}) {
  const directory = join(fixture, name);
  const result = spawnSync(process.execPath, [join(root, 'scripts/build-commercial.mjs'), directory], {
    env: { ...environment, ...overrides },
    encoding: 'utf8'
  });
  assert.ifError(result.error);
  return { directory, ...result };
}

try {
  for (const [name, override] of [
    ['missing project', { MEDCONTROL_COMMERCIAL_SUPABASE_REF: '' }],
    ['missing key', { MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY: '' }],
    ['staging project', { MEDCONTROL_COMMERCIAL_SUPABASE_REF: stagingRef }],
    ['staging key', { MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY: staging.publishableKey }],
    ['secret key', { MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example_for_offline_test' }],
    ['preview deployment', { VERCEL_ENV: 'preview' }],
    ['invalid data schema', { MEDCONTROL_COMMERCIAL_DATA_SCHEMA: 'unexpected' }]
  ]) {
    const result = build(name, override);
    assert.notEqual(result.status, 0, name);
    assert.equal(existsSync(result.directory), false, name);
    assert.equal(result.stderr.includes(staging.publishableKey), false, name);
  }

  const built = build('commercial');
  assert.equal(built.status, 0, built.stderr);
  assert.notEqual(build('commercial').status, 0, 'An existing artifact cannot be overwritten');

  const deployment = JSON.parse(readFileSync(join(root, 'deployment/vercel.commercial.json'), 'utf8'));
  assert.equal(deployment.buildCommand, 'node scripts/build-commercial.mjs');
  assert.equal(deployment.outputDirectory, 'dist-commercial');
  for (const route of deployment.rewrites) {
    assert.ok(existsSync(join(built.directory, route.destination)));
  }

  const files = readdirSync(built.directory, { recursive: true, withFileTypes: true });
  for (const file of files.filter(entry => entry.isFile())) {
    const content = readFileSync(join(file.parentPath, file.name), 'utf8');
    assert.equal(content.includes(staging.url), false, file.name);
    assert.equal(content.includes(staging.publishableKey), false, file.name);
  }
  assert.equal(existsSync(join(built.directory, 'recover-local.html')), false);
  assert.equal(existsSync(join(built.directory, 'supabase')), false);

  const configName = 'js/supabase-public-config.js';
  for (const page of ['auth.html', 'action.html', 'dashboard.html', 'input.html']) {
    const html = readFileSync(join(built.directory, page), 'utf8');
    assert.ok(html.indexOf(configName) > -1 && html.indexOf(configName) < html.indexOf('js/supabase-live-bridge.js'));
  }

  const modern = await import(pathToFileURL(join(built.directory, 'supabase-config.js')));
  assert.equal(modern.SUPABASE_URL, commercialUrl);
  assert.equal(modern.SUPABASE_PUBLISHABLE_KEY, commercialKey);
  const window = { supabase: { createClient: (url, key) => ({ url, key }) } };
  const context = createContext({ window });
  for (const file of [configName, 'js/supabase-live-bridge.js']) {
    runInContext(readFileSync(join(built.directory, file), 'utf8'), context);
  }
  assert.deepEqual(window.MedControlSupabaseBridge.client(), { url: commercialUrl, key: commercialKey });

  const v2 = build('commercial-v2', { MEDCONTROL_COMMERCIAL_DATA_SCHEMA: 'medcontrol_v2' });
  assert.equal(v2.status, 0, v2.stderr);
  const v2Config = createContext({});
  runInContext(readFileSync(join(v2.directory, configName), 'utf8'), v2Config);
  assert.equal(v2Config.MedControlSupabaseConfig.dataSchema, 'medcontrol_v2');
  assert.ok(existsSync(join(v2.directory, 'js/legacy-history.js')));

  console.log('commercial_config_test: PASS');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
