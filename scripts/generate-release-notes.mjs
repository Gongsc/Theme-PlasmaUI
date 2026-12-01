import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const rawTag = (process.env.RELEASE_TAG || process.argv[2] || 'v1.0.0').trim();
const cleanVersion = rawTag.replace(/^v/i, '');
const repoSlug = process.env.GITHUB_REPOSITORY || 'Gongsc/Theme-PlasmaUI';

function git(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

// 1. Extract matching section from CHANGELOG.md if present
function extractChangelogSection(version) {
  const changelogPath = path.join(rootDir, 'CHANGELOG.md');
  if (!fs.existsSync(changelogPath)) return '';
  const text = fs.readFileSync(changelogPath, 'utf8');
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const headerRegex = new RegExp(`^##\\s+(?:\\[?v?${escaped}\\]?)(?:\\s+-.*)?$`, 'm');
  const match = headerRegex.exec(text);
  if (!match) return '';

  const rest = text.slice(match.index + match[0].length);
  const nextHeader = rest.search(/^##\s+/m);
  return (nextHeader === -1 ? rest : rest.slice(0, nextHeader)).trim();
}

// 2. Collect commit log since the previous tag
const allTags = git(['tag', '--sort=-creatordate'])
  .split('\n')
  .map((t) => t.trim())
  .filter(Boolean);

const currentIdx = allTags.indexOf(rawTag);
const prevTag =
  currentIdx >= 0
    ? allTags[currentIdx + 1]
    : allTags.find((t) => t !== rawTag);

const logRange = prevTag ? `${prevTag}..HEAD` : 'HEAD';
const rawCommits = git(['log', logRange, '--no-merges', '--pretty=format:%h|%s']);

const feats = [];
const fixesAndRefactors = [];
const others = [];

for (const line of rawCommits.split('\n').filter(Boolean)) {
  const sep = line.indexOf('|');
  if (sep === -1) continue;
  const hash = line.slice(0, sep);
  const subject = line.slice(sep + 1).trim();
  const entry = `- ${subject} (\`${hash}\`)`;

  if (/^feat(\(.+\))?:/i.test(subject)) {
    feats.push(entry);
  } else if (/^(fix|refactor|perf|style)(\(.+\))?:/i.test(subject)) {
    fixesAndRefactors.push(entry);
  } else {
    others.push(entry);
  }
}

const sections = [];
sections.push(`## PlasmaProbe \`${rawTag}\` 版本发布`);

const curatedNotes = extractChangelogSection(cleanVersion);
if (curatedNotes) {
  sections.push(curatedNotes);
}

if (feats.length || fixesAndRefactors.length || others.length) {
  const commitLines = ['### 变更记录（Commit Changelog）'];
  if (prevTag) {
    commitLines.push(`> 对比范围：[\`${prevTag}...${rawTag}\`](https://github.com/${repoSlug}/compare/${prevTag}...${rawTag})\n`);
  }
  if (feats.length) {
    commitLines.push('#### 新增特性', ...feats, '');
  }
  if (fixesAndRefactors.length) {
    commitLines.push('#### 体验优化与重构', ...fixesAndRefactors, '');
  }
  if (others.length) {
    commitLines.push('#### 文档与工程维护', ...others, '');
  }
  sections.push(commitLines.join('\n').trim());
}

let checksumBlock = '';
const sumsPath = path.join(rootDir, 'SHA256SUMS.txt');
if (fs.existsSync(sumsPath)) {
  const sums = fs.readFileSync(sumsPath, 'utf8').trim();
  checksumBlock = `\n### 安装包校验（SHA-256）\n\n\`\`\`text\n${sums}\n\`\`\``;
}

sections.push(
  `### 安装与升级方式（极简探针 Monitor）

1. **后台在线安装 / 更新**：登录极简探针 \`/admin\` 管理后台，在「主题」页面填入仓库或安装包地址：
   \`\`\`text
   https://github.com/${repoSlug}/releases/download/${rawTag}/theme.tar.gz
   \`\`\`
2. **服务器目录手动部署**：下载 \`theme.tar.gz\`（或 \`plasma-probe-${rawTag}.tar.gz\`）并解压至 Hub 的 \`--themes\` 目录：
   \`\`\`bash
   tar -xzf theme.tar.gz -C /path/to/monitor/themes/
   \`\`\`${checksumBlock}`
);

const output = `${sections.join('\n\n')}\n`;
fs.writeFileSync(path.join(rootDir, 'RELEASE_NOTES.md'), output, 'utf8');
console.log('Generated RELEASE_NOTES.md');
