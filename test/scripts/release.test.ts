/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 *
 * What goes out: `npm run release` starts both bundles on the production install before it packs
 * the npm tarball, the Build MCPB workflow builds the .mcpb and attaches it to the GitHub release,
 * and npm publishes only the tarball that the release checked, never the project folder.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const pkg = JSON.parse(read('package.json')) as { name: string; version: string; scripts: Record<string, string> };

describe('npm run release', () => {
  const release = read('scripts/release.js');
  const at = (text: string): number => {
    const index = release.indexOf(text);
    expect(index, text).toBeGreaterThan(-1);
    return index;
  };

  it('starts both bundles on the production install before it packs, and builds no .mcpb', () => {
    expect(at("run('node scripts/smoke.mjs');")).toBeGreaterThan(at("run('npm ci --omit=dev --ignore-scripts');"));
    expect(at("run('node scripts/smoke.mjs');")).toBeLessThan(at("execSync('npm pack --ignore-scripts --json'"));
    // The Claude Desktop extension is built and attached to the release by the Build MCPB workflow.
    expect(release).not.toMatch(/mcpb@|\bpack \. /);
    expect(release).toContain('The Build MCPB workflow then');
  });

  it('runs the release gates and restores the dev install, whatever happened', () => {
    expect(pkg.scripts.release).toBe('node scripts/release.js');
    expect(at("run('npm run check');")).toBeLessThan(at("run('npm run build');"));
    expect(at("run('npm audit --omit=dev');")).toBeLessThan(at("run('npm run build');"));
    expect(at("run('npm ci'); // 8.")).toBeGreaterThan(at('} finally {'));
  });
});

describe('the Build MCPB workflow', () => {
  const workflow = read('.github/workflows/build-mcpb.yml');
  const step = (text: string): number => {
    const index = workflow.indexOf(text);
    expect(index, text).toBeGreaterThan(-1);
    return index;
  };

  it('checks, builds and starts the bundles on the production install, then packs the .mcpb with a pinned mcpb', () => {
    expect(workflow).toMatch(/MCPB: '@anthropic-ai\/mcpb@\d+\.\d+\.\d+'/);
    expect(step('run: npm run check')).toBeLessThan(step('run: npm run build'));
    expect(step('run: npm run build')).toBeLessThan(step('run: npm ci --omit=dev --ignore-scripts'));
    expect(step('run: npm ci --omit=dev --ignore-scripts')).toBeLessThan(step('run: node scripts/smoke.mjs'));
    expect(step('run: node scripts/smoke.mjs')).toBeLessThan(step('npx -y "$MCPB" pack . "$FILE"'));
  });

  it('names the .mcpb after the version, and refuses a release tag that is not v plus that version', () => {
    expect(workflow).toContain('echo "file=magiclane-mcp-$version.mcpb"');
    expect(workflow).toContain('if [[ -n "$tag" && "$tag" != "v$version" ]]; then');
  });

  it('attaches the .mcpb for a published release and for the push of its tag, which waits for the release', () => {
    expect(workflow).toMatch(/push:\n\s+branches: \[main\]\n(?:\s+#.*\n)*\s+tags: \['v\*'\]/);
    expect(workflow).toMatch(/release:\n\s+types: \[published\]/);
    // The tag comes from either event, and only a tag makes the attach job run.
    expect(workflow).toContain('tag="${GITHUB_REF#refs/tags/}"');
    expect(workflow).toContain("if: needs.build.outputs.tag != ''");
    expect(workflow).toContain('gh release view "$TAG_NAME"');
    // The file is attached once: an upload never replaces one, which a second pack (other bytes) would.
    expect(workflow).toContain('grep -qxF "$FILE"');
    expect(workflow).toContain('gh release upload "$TAG_NAME" "$FILE" ||');
    expect(workflow).not.toMatch(/gh release upload [^\n]*--clobber/);
    // A tag's run is never cancelled by a later one, so both triggers reach the attach job.
    expect(workflow).toContain("!startsWith(github.ref, 'refs/tags/')");
  });

  it('may write to the repository only in the job that attaches the file', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(workflow.match(/contents: write/g)).toHaveLength(1);
    expect(step('contents: write')).toBeGreaterThan(step('  release:\n'));
  });
});

describe('npm run clean:deep', () => {
  it('is the deep clean of scripts/clean.js', () => {
    expect(pkg.scripts['clean:deep']).toBe('node scripts/clean.js --deep');
  });
});

describe('npm publish', () => {
  /** The name npm pack gives the tarball: the scope's @ dropped and its / made a -. */
  const tarball = `magiclane-mcp-server-${pkg.version}.tgz`;

  it('refuses to publish the project folder, and names the checked tarball to publish instead', () => {
    // npm runs prepublishOnly only when it publishes a folder: `npm publish <tarball>` runs no scripts.
    expect(pkg.scripts.prepublishOnly).toBe('node scripts/refuse-folder-publish.mjs');
    const result = spawnSync(process.execPath, [join(root, 'scripts', 'refuse-folder-publish.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(result.status).toBe(1);
    expect(result.stderr.trim().split(/\r?\n/)).toEqual([
      '[publish] Publishing the project folder is refused: it would skip the checks of the release.',
      `[publish] Run npm run release, then publish the tarball it checked: npm publish ${tarball}`,
    ]);
  });

  it('leaves the publish to the tarball npm run release packs, under the name the refusal gives', () => {
    const release = read('scripts/release.js');
    // npm pack never runs prepublishOnly, so the refusal cannot stop the release. --ignore-scripts
    // keeps prepare and prepack from running there: dist/ is already built and checked.
    expect(release).toContain("execSync('npm pack --ignore-scripts --json'");
    expect(release).toContain("const tarball = `${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`;");
    expect(release).toContain('npm publish ${tarball}');
    expect(pkg.name).toBe('@magiclane/mcp-server');
  });
});
