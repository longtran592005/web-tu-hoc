import { build } from 'esbuild';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Seed demo có chủ đích cho Mốc 8c.
 *
 * 1. Bundle module TypeScript `src/services/mock/demo-seed.ts` bằng esbuild.
 * 2. Import bundle, kiểm tra các yêu cầu tối thiểu (12+ sinh viên, đủ DH12–DH15,
 *    60 ngày AI log mỗi sinh viên, diễn đàn/nhóm/bài nộp).
 * 3. Ghi snapshot deterministic vào `docs/perf/demo-seed.json`.
 *
 * Ứng dụng dùng chính các seed cố định này khi chạy mock; script chỉ tạo bằng
 * chứng kiểm tra và snapshot, không sửa dữ liệu localStorage của người dùng.
 */

const root = process.cwd();
const outDir = path.join(root, '.next', 'demo-seed');
const outFile = path.join(outDir, 'demo-seed.mjs');

await mkdir(outDir, { recursive: true });
await build({
  entryPoints: [path.join(root, 'src/services/mock/demo-seed.ts')],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  alias: { '@': path.join(root, 'src') },
  logLevel: 'silent',
});

const moduleUrl = `${pathToFileURL(outFile).href}?t=${Date.now()}`;
const { buildDemoSeedSummary, assertDemoSeed } = await import(moduleUrl);
const summary = buildDemoSeedSummary();
assertDemoSeed(summary);

const outputPath = path.join(root, 'docs', 'perf', 'demo-seed.json');
await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

console.log(
  JSON.stringify(
    {
      students: summary.students.length,
      cohorts: summary.cohorts,
      aiLogs: summary.ai.totalLogs,
      aiDaysPerStudent: 60,
      forumQuestions: summary.forum.questions,
      forumAnswers: summary.forum.answers,
      groups: summary.forum.groups,
      submissions: summary.submissions.total,
      output: path.relative(root, outputPath).replaceAll('\\', '/'),
    },
    null,
    2,
  ),
);

await rm(outDir, { recursive: true, force: true });
