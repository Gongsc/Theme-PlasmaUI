import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const themeJsonPath = path.join(rootDir, 'theme.json');
const distDir = path.join(rootDir, 'dist');
const previewPath = path.join(rootDir, 'preview.png');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Error: dist/index.html not found. Run `pnpm build` first.');
  process.exit(1);
}

const themeMeta = JSON.parse(fs.readFileSync(themeJsonPath, 'utf8'));
const shortName = themeMeta.short || 'plasma-probe';

// Sync version from Git tag if RELEASE_TAG is provided in CI (e.g. v1.1.0 -> 1.1.0)
const rawTag = process.env.RELEASE_TAG?.trim();
const cleanVersion = rawTag ? rawTag.replace(/^v/i, '') : themeMeta.version;
themeMeta.version = cleanVersion;

const stageRoot = path.join(rootDir, '.pkg-stage');
const stageThemeDir = path.join(stageRoot, shortName);

fs.rmSync(stageRoot, { recursive: true, force: true });
fs.mkdirSync(stageThemeDir, { recursive: true });

// Write version-aligned theme.json + copy preview.png and dist/
fs.writeFileSync(
  path.join(stageThemeDir, 'theme.json'),
  `${JSON.stringify(themeMeta, null, 2)}\n`,
  'utf8'
);

if (fs.existsSync(previewPath)) {
  fs.copyFileSync(previewPath, path.join(stageThemeDir, 'preview.png'));
}

fs.cpSync(distDir, path.join(stageThemeDir, 'dist'), { recursive: true });

// 1. Standard Monitor Hub archive name: theme.tar.gz
const standardArchive = 'theme.tar.gz';
execFileSync('tar', ['-czf', path.join(rootDir, standardArchive), '-C', stageRoot, shortName], {
  stdio: 'inherit',
});

// 2. Versioned archive name: plasma-probe-vX.Y.Z.tar.gz (and local plasma-probe.tar.gz)
const tagLabel = rawTag || `v${cleanVersion}`;
const versionedArchive = `${shortName}-${tagLabel}.tar.gz`;
fs.copyFileSync(path.join(rootDir, standardArchive), path.join(rootDir, versionedArchive));
fs.copyFileSync(path.join(rootDir, standardArchive), path.join(rootDir, `${shortName}.tar.gz`));

// 3. Generate SHA256SUMS.txt for release assets
const sha256Of = (filePath) =>
  crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

const sumsContent = [
  `${sha256Of(path.join(rootDir, standardArchive))}  ${standardArchive}`,
  `${sha256Of(path.join(rootDir, versionedArchive))}  ${versionedArchive}`,
].join('\n');

fs.writeFileSync(path.join(rootDir, 'SHA256SUMS.txt'), `${sumsContent}\n`, 'utf8');
fs.rmSync(stageRoot, { recursive: true, force: true });

console.log(`Packaged ${standardArchive} & ${versionedArchive} (version ${cleanVersion})`);
