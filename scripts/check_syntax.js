// scripts/check_syntax.js — 项目自有 JS 的语法检查（用 node --check 逐个校验）
// 用法: node scripts/check_syntax.js
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', '.trae', 'assets', 'data']);

function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function(ent) {
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) return;
      walk(path.join(dir, ent.name), out);
    } else if (ent.name.endsWith('.js')) {
      out.push(path.join(dir, ent.name));
    }
  });
  return out;
}

const files = walk(ROOT, []);
let failed = 0;

files.forEach(function(file) {
  const rel = path.relative(ROOT, file);
  if (rel === path.join('scripts', 'segmentit.js')) return; // 第三方库，跳过
  const res = cp.spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (res.status !== 0) {
    failed++;
    console.error('✗ ' + rel);
    console.error((res.stderr || '').trim().split('\n').slice(0, 4).join('\n'));
  }
});

if (failed === 0) {
  console.log('✓ 语法检查通过：' + files.length + ' 个文件');
  process.exit(0);
} else {
  console.error('✗ ' + failed + ' 个文件存在语法错误');
  process.exit(1);
}
