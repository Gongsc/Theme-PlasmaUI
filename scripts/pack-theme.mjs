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

// Sync version from Git tag if RELEASE_TAG is provided in CI (e.g. v1.0.2 -> 1.0.2)
const rawTag = process.env.RELEASE_TAG?.trim();
const cleanVersion = rawTag ? rawTag.replace(/^v/i, '') : themeMeta.version;
themeMeta.version = cleanVersion;

const stageDir = path.join(rootDir, '.pkg-stage');
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

// Monitor Hub (`frontend.rs::publish`) requires `theme.json`, `dist/index.html`,
// and optional `preview.png` directly at the ROOT of `theme.tar.gz` (not nested
// inside a subdirectory).
fs.writeFileSync(
  path.join(stageDir, 'theme.json'),
  `${JSON.stringify(themeMeta, null, 2)}\n`,
  'utf8'
);

const entriesToPack = ['dist', 'theme.json'];
if (fs.existsSync(previewPath)) {
  fs.copyFileSync(previewPath, path.join(stageDir, 'preview.png'));
  entriesToPack.push('preview.png');
}

fs.cpSync(distDir, path.join(stageDir, 'dist'), { recursive: true });

const standardArchive = 'theme.tar.gz';
execFileSync('tar', ['-czf', path.join(rootDir, standardArchive), '-C', stageDir, ...entriesToPack], {
  stdio: 'inherit',
  env: { ...process.env, COPYFILE_DISABLE: '1' },
});

const sha256Hex = crypto
  .createHash('sha256')
  .update(fs.readFileSync(path.join(rootDir, standardArchive)))
  .digest('hex');

fs.writeFileSync(path.join(rootDir, 'theme.tar.gz.sha256'), `${sha256Hex}\n`, 'utf8');
fs.rmSync(stageDir, { recursive: true, force: true });

console.log(`Packaged ${standardArchive} (version ${cleanVersion}, sha256: ${sha256Hex})`);
