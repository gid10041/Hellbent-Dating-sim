// 모든 테스트를 실행하고, 하나라도 실패하면 종료 코드 1을 돌려준다.
// 사용: 프로젝트 루트에서 `node tests/run_all.js`
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname);
const files = fs.readdirSync(dir)
  .filter(f => /^test_.*\.js$/.test(f))
  .sort();

let failedFiles = [];
let total = 0;

for (const f of files) {
  let out = '';
  let code = 0;
  try {
    out = execFileSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    code = e.status || 1;
    out = (e.stdout || '') + (e.stderr || '');
  }
  const fails = out.split('\n').filter(l => /^FAIL\b/.test(l));
  const m = out.match(/(\d+) passed/);
  if (m) total += Number(m[1]);
  if (code !== 0 || fails.length) {
    failedFiles.push(f);
    console.log(`✗ ${f}`);
    fails.forEach(l => console.log('   ' + l));
    if (code !== 0 && !fails.length) console.log('   종료 코드 ' + code);
  } else {
    console.log(`✓ ${f} ${m ? m[0] : ''}`.trimEnd());
  }
}

console.log('');
if (failedFiles.length) {
  console.log(`실패: ${failedFiles.length}개 파일`);
  process.exit(1);
} else {
  console.log(`모든 테스트 통과 (${files.length}개 파일, 검사 ${total}개)`);
  process.exit(0);
}
