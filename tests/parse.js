// كل ملفات اللعبة لازم تنقرأ بدون أخطاء كتابة (مرة تعليق قطع سطر وخرّب فتح اللعبة كلها)
const fs = require('fs'), path = require('path'), dir = path.join(process.env.REPO, 'public/js'); let bad = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\s*import\b[^;]*;?\s*$/mg, '').replace(/\bexport (default )?(?=(async |function|const|let|var|class))/g, '').replace(/\bimport\(/g, 'Promise.resolve(').replace(/\bimport\.meta\b/g, '({})');
  try { new Function(s); } catch (e) { bad++; console.log('BAD', f, e.message); }
}
console.log(bad ? 'parse errors ' + bad : 'all files parse');
