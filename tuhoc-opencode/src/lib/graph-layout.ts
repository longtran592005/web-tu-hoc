import { KNOWLEDGE_GRAPH } from './constants';
import type { ConceptRelation, ID } from '@/types';

/**
 * Bố cục theo tầng cho sơ đồ kiến thức (mốc 4, mục 5).
 *
 * Đây là **hàm thuần** tự viết, không dùng thư viện ngoài (repo không cài dagre):
 *
 * 1. **Xếp tầng** bằng thuật toán Kahn kết hợp đường đi dài nhất — khái niệm
 *    tiên quyết luôn nằm ở tầng nhỏ hơn khái niệm phụ thuộc nó. Nhờ vậy cạnh
 *    tiên quyết luôn trỏ từ trái sang phải.
 * 2. **Sắp thứ tự trong tầng** theo trung vị vị trí của các khái niệm tiên quyết
 *    (barycenter) để giảm số cạnh cắt nhau, có chốt phá hoà theo `courseId` rồi
 *    tới nhãn nên kết quả **tất định** giữa các lần chạy.
 * 3. **Chu trình** (dữ liệu sai) bị phát hiện và báo ra `cycleIds`; các node còn
 *    lại vẫn được bố cục bình thường để giao diện không vỡ.
 */

export interface LayoutNodeInput {
  id: ID;
  /** Nhãn dùng để sắp xếp tất định trong cùng một tầng */
  label: string;
  courseId?: ID;
}

export interface LayoutPosition {
  x: number;
  y: number;
}

export interface LayoutResult {
  positions: Record<ID, LayoutPosition>;
  /** Danh sách node theo từng tầng, đã sắp thứ tự hiển thị */
  layers: ID[][];
  layerOf: Record<ID, number>;
  /** Các node nằm trong chu trình (dữ liệu tiên quyết không hợp lệ) */
  cycleIds: ID[];
  width: number;
  height: number;
}

export interface LayoutOptions {
  direction?: 'horizontal' | 'vertical';
  layerGap?: number;
  nodeGap?: number;
  nodeWidth?: number;
  nodeHeight?: number;
}

/**
 * Gán mỗi khái niệm vào một tầng sao cho mọi cạnh tiên quyết đi từ tầng nhỏ
 * sang tầng lớn. Trả về `cycleIds` nếu phát hiện chu trình.
 */
export function layerAssignments(
  ids: ID[],
  relations: ConceptRelation[],
): { layerOf: Record<ID, number>; cycleIds: ID[] } {
  const idSet = new Set(ids);
  const outgoing = new Map<ID, ID[]>();
  const indegree = new Map<ID, number>();
  ids.forEach((id) => {
    outgoing.set(id, []);
    indegree.set(id, 0);
  });

  relations.forEach((relation) => {
    if (!idSet.has(relation.source) || !idSet.has(relation.target)) return;
    if (relation.source === relation.target) return;
    outgoing.get(relation.source)?.push(relation.target);
    indegree.set(relation.target, (indegree.get(relation.target) ?? 0) + 1);
  });

  const layerOf: Record<ID, number> = {};
  ids.forEach((id) => {
    layerOf[id] = 0;
  });

  // Kahn: node vào hàng đợi khi mọi tiên quyết đã được xử lý
  const queue: ID[] = ids.filter((id) => (indegree.get(id) ?? 0) === 0);
  const indegreeLeft = new Map(indegree);
  const processed = new Set<ID>();

  while (queue.length > 0) {
    const current = queue.shift() as ID;
    processed.add(current);
    (outgoing.get(current) ?? []).forEach((target) => {
      layerOf[target] = Math.max(layerOf[target] ?? 0, (layerOf[current] ?? 0) + 1);
      const remaining = (indegreeLeft.get(target) ?? 1) - 1;
      indegreeLeft.set(target, remaining);
      if (remaining === 0) queue.push(target);
    });
    // Giữ hàng đợi tất định để kết quả không phụ thuộc thứ tự duyệt
    queue.sort((a, b) => layerOf[a] - layerOf[b] || a.localeCompare(b));
  }

  const cycleIds = ids.filter((id) => !processed.has(id));
  // Node trong chu trình: đẩy xuống dưới tiên quyết đã xử lý (nếu có) để hình vẽ hợp lý
  cycleIds.forEach((id) => {
    const predecessors = relations
      .filter((relation) => relation.target === id && processed.has(relation.source))
      .map((relation) => relation.source);
    const base = predecessors.length > 0 ? Math.max(...predecessors.map((source) => layerOf[source] ?? 0)) + 1 : 0;
    layerOf[id] = Math.max(layerOf[id] ?? 0, base);
  });

  return { layerOf, cycleIds };
}

/** Bố cục toàn bộ sơ đồ thành toạ độ sẵn sàng cho React Flow */
export function layoutGraph(
  nodes: LayoutNodeInput[],
  relations: ConceptRelation[],
  options: LayoutOptions = {},
): LayoutResult {
  const {
    direction = 'horizontal',
    layerGap = KNOWLEDGE_GRAPH.layerGapX,
    nodeGap = KNOWLEDGE_GRAPH.nodeGapY,
    nodeWidth = KNOWLEDGE_GRAPH.nodeWidth,
    nodeHeight = KNOWLEDGE_GRAPH.nodeHeight,
  } = options;

  if (nodes.length === 0) {
    return { positions: {}, layers: [], layerOf: {}, cycleIds: [], width: 0, height: 0 };
  }

  const ids = nodes.map((node) => node.id);
  const { layerOf, cycleIds } = layerAssignments(ids, relations);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const layerCount = Math.max(...ids.map((id) => layerOf[id])) + 1;
  const layers: ID[][] = Array.from({ length: layerCount }, () => []);
  ids.forEach((id) => layers[layerOf[id]].push(id));

  // Barycenter: node con nằm gần trung bình vị trí của các tiên quyết
  const incoming = new Map<ID, ID[]>();
  relations.forEach((relation) => {
    if (!nodeById.has(relation.source) || !nodeById.has(relation.target)) return;
    const list = incoming.get(relation.target) ?? [];
    list.push(relation.source);
    incoming.set(relation.target, list);
  });

  const rankInLayer: Record<ID, number> = {};
  const stableCompare = (a: ID, b: ID): number => {
    const nodeA = nodeById.get(a);
    const nodeB = nodeById.get(b);
    const courseA = nodeA?.courseId ?? '';
    const courseB = nodeB?.courseId ?? '';
    if (courseA !== courseB) return courseA.localeCompare(courseB);
    const labelCompare = (nodeA?.label ?? a).localeCompare(nodeB?.label ?? b, 'vi');
    return labelCompare !== 0 ? labelCompare : a.localeCompare(b);
  };

  layers.forEach((layer, layerIndex) => {
    const scored = layer.map((id) => {
      const predecessors = (incoming.get(id) ?? []).filter((source) => (layerOf[source] ?? 0) < layerIndex);
      const positions = predecessors
        .map((source) => rankInLayer[source])
        .filter((value): value is number => typeof value === 'number');
      const barycenter = positions.length > 0 ? positions.reduce((sum, value) => sum + value, 0) / positions.length : null;
      return { id, barycenter };
    });

    // Tầng đầu không có tiên quyết ⇒ xếp theo môn rồi nhãn; tầng sau ưu tiên barycenter
    scored.sort((a, b) => {
      if (a.barycenter !== null || b.barycenter !== null) {
        const left = a.barycenter ?? Number.MAX_SAFE_INTEGER;
        const right = b.barycenter ?? Number.MAX_SAFE_INTEGER;
        if (left !== right) return left - right;
      }
      return stableCompare(a.id, b.id);
    });

    layer.splice(0, layer.length, ...scored.map((entry) => entry.id));
    layer.forEach((id, index) => {
      rankInLayer[id] = index;
    });
  });

  const positions: Record<ID, LayoutPosition> = {};
  let maxColumnSize = 0;
  layers.forEach((layer, layerIndex) => {
    maxColumnSize = Math.max(maxColumnSize, layer.length);
    layer.forEach((id, index) => {
      positions[id] =
        direction === 'horizontal'
          ? { x: layerIndex * layerGap, y: index * (nodeHeight + nodeGap) }
          : { x: index * (nodeWidth + nodeGap), y: layerIndex * layerGap };
    });
  });

  const width = direction === 'horizontal' ? Math.max(1, layerCount) * layerGap : maxColumnSize * (nodeWidth + nodeGap);
  const height = direction === 'horizontal' ? maxColumnSize * (nodeHeight + nodeGap) : Math.max(1, layerCount) * layerGap;

  return { positions, layers, layerOf, cycleIds, width, height };
}

/** Kích thước gợi ý của khung vẽ sau khi bố cục */
export interface LayoutBounds {
  width: number;
  height: number;
}

/** Biên của đồ thị đã bố cục (dùng để canh khung nhìn ban đầu) */
export function layoutBounds(result: LayoutResult, options: LayoutOptions = {}): LayoutBounds {
  if (result.layers.length === 0) return { width: 0, height: 0 };
  const nodeWidth = options.nodeWidth ?? KNOWLEDGE_GRAPH.nodeWidth;
  const nodeHeight = options.nodeHeight ?? KNOWLEDGE_GRAPH.nodeHeight;
  const maxY = Math.max(...Object.values(result.positions).map((position) => position.y));
  const maxX = Math.max(...Object.values(result.positions).map((position) => position.x));
  return { width: maxX + nodeWidth, height: maxY + nodeHeight };
}
