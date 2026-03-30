// Full release pipeline: build → strip devDeps → mcpb pack → restore devDeps
// Usage: node scripts/release.js
import { execSync } from 'node:child_process';

const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
};

run('npm install'); // 1. full install (needs tsc, rollup, @types/*)
run('npm run build'); // 2. compile TypeScript → dist/
run('npm install --omit=dev'); // 3. strip devDeps for packaging
run('mcpb pack'); // 4. package
