// Writes a deploy version marker that app.js polls to detect new releases.
import {execSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';

let sha = 'unknown';
try { sha = execSync('git rev-parse --short HEAD').toString().trim(); } catch {}
const version = `${sha}.${new Date().toISOString()}`;
writeFileSync(new URL('../site/version.txt', import.meta.url), version);
console.log('version:', version);
