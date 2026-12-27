// 2026-12-27 — Every failed test of a run, in one note on that run (.github/workflows/clock-ahead.yml): a pipeline shows at most ten notes
// a step, and its log is for the repository's admins only. Reads the JSON that jest and vitest both write.
// Usage: node failed-tests.mjs <results.json> <what ran>
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [file, what] = process.argv.slice(2);
if (!existsSync(file)) {
  console.log(`::error title=${what}::It ended before it wrote its results.`);
} else {
  const lines = JSON.parse(readFileSync(file, 'utf8')).testResults.flatMap((f) => {
    const failed = f.assertionResults.filter((a) => a.status === 'failed').map((a) => `${basename(f.name)} › ${a.fullName}`);
    return failed.length || f.status !== 'failed' ? failed : [`${basename(f.name)} › did not start`];
  });
  if (lines.length) console.log(`::error title=${what}: ${lines.length} failed::${lines.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
}
