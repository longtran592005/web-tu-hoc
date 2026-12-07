import type { CodeProblemSeed } from './code';
import { algorithmSeeds } from './code-seeds-algorithms';
import { dsaSeeds } from './code-seeds-dsa';
import { oopWebSeeds } from './code-seeds-oop-web';
import { sqlSeeds } from './code-seeds-sql';

/**
 * Tổng hợp **bài luyện code** (mốc 5, mục 2) — dùng chung một định dạng seed.
 *
 * Nhóm bài theo cách chấm trong bản demo:
 * - JavaScript: Web Worker (chạy thật)
 * - SQL: sql.js WASM (chạy thật)
 * - C / C++ / Java / Python: mô phỏng xác định
 */
export const codeProblemSeeds: CodeProblemSeed[] = [...sqlSeeds, ...algorithmSeeds, ...dsaSeeds, ...oopWebSeeds];

export { algorithmSeeds, dsaSeeds, oopWebSeeds, sqlSeeds };
