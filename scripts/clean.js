// Removes build output directories using only Node.js built-ins.
// Works in both dev and production environments (no devDependency on shx).
import { rmSync } from 'node:fs';

for (const dir of ['dist', 'coverage']) {
  rmSync(dir, { recursive: true, force: true });
}
