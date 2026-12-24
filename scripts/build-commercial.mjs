import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../js/supabase-public-config.js';

const repository = fileURLToPath(new URL('..', import.meta.url));
const destination = resolve(process.argv[2] ?? join(repository, 'dist-commercial'));
const projectRef = process.env.MEDCONTROL_COMMERCIAL_SUPABASE_REF?.trim();
const publishableKey = process.env.MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY?.trim();
const vercelEnvironment = process.env.VERCEL_ENV;
const dataSchema = process.env.MEDCONTROL_COMMERCIAL_DATA_SCHEMA?.trim() || 'public';
const staging = globalThis.MedControlSupabaseConfig;

if (vercelEnvironment && vercelEnvironment !== 'production') {
  throw new Error('The commercial build is disabled in Vercel Preview and Development.');
}
if (!/^[a-z0-9]{20}$/.test(projectRef ?? '')) {
  throw new Error('Set MEDCONTROL_COMMERCIAL_SUPABASE_REF to the approved commercial project reference.');
}
if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(publishableKey ?? '')) {
  throw new Error('Set MEDCONTROL_COMMERCIAL_SUPABASE_PUBLISHABLE_KEY to a browser publishable key.');
}

if (!['public', 'medcontrol_v2'].includes(dataSchema)) {
  throw new Error('MEDCONTROL_COMMERCIAL_DATA_SCHEMA must be public or medcontrol_v2.');
}

const url = `https://${projectRef}.supabase.co`;
if (url === staging.url || publishableKey === staging.publishableKey) {
  throw new Error('The commercial build cannot use the Staging project or its publishable key.');
}

const pages = ['action', 'app', 'auth', 'auth-login', 'dashboard', 'demo', 'index', 'input', 'settings'];
mkdirSync(destination);
for (const file of [...pages.map(page => page + '.html'), 'core.js', 'supabase-config.js']) {
  cpSync(join(repository, file), join(destination, file));
}
const config = 'js/supabase-public-config.js';
cpSync(join(repository, 'js'), join(destination, 'js'), {
  recursive: true,
  filter: source => source !== join(repository, config)
});
writeFileSync(
  join(destination, config),
  `globalThis.MedControlSupabaseConfig = Object.freeze(${JSON.stringify(dataSchema === 'public' ? { url, publishableKey } : { url, publishableKey, dataSchema })});\n`
);
console.log('Commercial static artifact built.');
