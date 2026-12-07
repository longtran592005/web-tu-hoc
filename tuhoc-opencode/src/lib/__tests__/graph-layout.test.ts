import { describe, expect, it } from 'vitest';
import { layerAssignments, layoutBounds, layoutGraph } from '../graph-layout';
import type { ConceptRelation, ID } from '@/types';

function relation(source: ID, target: ID, kind: ConceptRelation['kind'] = 'prerequisite'): ConceptRelation {
  return { source, target, kind, label: `${source} → ${target}` };
}

const nodes = [
  { id: 'a', label: 'A', courseId: 'crs_c' },
  { id: 'b', label: 'B', courseId: 'crs_c' },
  { id: 'c', label: 'C', courseId: 'crs_c' },
  { id: 'd', label: 'D', courseId: 'crs_c' },
];

describe('layerAssignments', () => {
  it('xếp tiên quyết ở tầng nhỏ hơn khái niệm phụ thuộc', () => {
    const relations = [relation('a', 'b'), relation('b', 'c'), relation('a', 'c')];
    const { layerOf, cycleIds } = layerAssignments(['a', 'b', 'c'], relations);

    expect(layerOf.a).toBe(0);
    expect(layerOf.b).toBe(1);
    expect(layerOf.c).toBe(2);
    expect(cycleIds).toEqual([]);
  });

  it('lấy đường đi dài nhất khi một node có nhiều tiên quyết', () => {
    // a → b → d và c → d ⇒ d phải ở tầng 2 (không phải 1)
    const relations = [relation('a', 'b'), relation('b', 'd'), relation('c', 'd')];
    const { layerOf } = layerAssignments(['a', 'b', 'c', 'd'], relations);

    expect(layerOf.d).toBe(2);
  });

  it('bỏ qua cạnh tới node không có trong danh sách', () => {
    const relations = [relation('a', 'zzz')];
    const { layerOf } = layerAssignments(['a', 'b'], relations);

    expect(layerOf.a).toBe(0);
    expect(layerOf.b).toBe(0);
  });

  it('phát hiện chu trình thay vì lặp vô hạn', () => {
    const relations = [relation('a', 'b'), relation('b', 'a')];
    const { cycleIds } = layerAssignments(['a', 'b'], relations);

    expect(cycleIds.sort()).toEqual(['a', 'b']);
  });

  it('không coi cạnh tự nối là tiên quyết', () => {
    const { layerOf, cycleIds } = layerAssignments(['a'], [relation('a', 'a')]);

    expect(layerOf.a).toBe(0);
    expect(cycleIds).toEqual([]);
  });
});

describe('layoutGraph', () => {
  it('trả về kết quả rỗng khi không có node', () => {
    const result = layoutGraph([], [relation('a', 'b')]);

    expect(result.layers).toEqual([]);
    expect(result.positions).toEqual({});
    expect(result.width).toBe(0);
    expect(result.height).toBe(0);
  });

  it('node cô lập nằm ở tầng 0', () => {
    const result = layoutGraph(nodes, []);

    expect(result.layers).toHaveLength(1);
    expect(result.layers[0]).toHaveLength(4);
    expect(Object.values(result.layerOf).every((layer) => layer === 0)).toBe(true);
  });

  it('toạ độ tăng dần theo tầng, node cùng tầng không trùng nhau', () => {
    const relations = [relation('a', 'b'), relation('c', 'd'), relation('b', 'd')];
    const result = layoutGraph(nodes, relations);

    expect(result.positions.b.x).toBeGreaterThan(result.positions.a.x);
    expect(result.positions.d.x).toBeGreaterThan(result.positions.b.x);

    const positions = Object.values(result.positions).map((position) => `${position.x}:${position.y}`);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it('cho kết quả tất định giữa hai lần gọi', () => {
    const relations = [relation('a', 'b'), relation('b', 'd'), relation('c', 'd')];

    expect(layoutGraph(nodes, relations)).toEqual(layoutGraph(nodes, relations));
  });

  it('giảm số cạnh cắt nhau nhờ thứ tự barycenter', () => {
    // a → b, a → c: b và c nên đứng sát nhau theo thứ tự nhãn
    const relations = [relation('a', 'b'), relation('a', 'c')];
    const result = layoutGraph(nodes, relations);
    const layerOne = result.layers[1];

    expect(layerOne).toEqual(['b', 'c']);
  });

  it('giữ node thuộc chu trình trong đồ thị nhưng báo ra cycleIds', () => {
    const relations = [relation('a', 'b'), relation('b', 'a')];
    const result = layoutGraph(nodes, relations);

    expect(result.cycleIds.sort()).toEqual(['a', 'b']);
    expect(result.layers.flat().sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('hỗ trợ hướng bố cục dọc', () => {
    const relations = [relation('a', 'b')];
    const result = layoutGraph(nodes, relations, { direction: 'vertical' });

    expect(result.positions.b.y).toBeGreaterThan(result.positions.a.y);
    expect(result.positions.b.x).toBe(result.positions.a.x);
  });
});

describe('layoutBounds', () => {
  it('bao đủ node cuối cùng', () => {
    const relations = [relation('a', 'b')];
    const result = layoutGraph(nodes, relations);
    const bounds = layoutBounds(result, { nodeWidth: 100, nodeHeight: 50 });

    expect(bounds.width).toBeGreaterThan(result.positions.b.x);
    expect(bounds.height).toBeGreaterThanOrEqual(50);
  });

  it('trả về 0 khi không có node', () => {
    expect(layoutBounds(layoutGraph([], []))).toEqual({ width: 0, height: 0 });
  });
});
