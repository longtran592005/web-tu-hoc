"""Bố cục đồ thị kiến thức theo tầng (mốc 4, mục 5) — logic thuần, không AI.

Chuyển đổi từ src/lib/graph-layout.ts.
"""

from __future__ import annotations

from typing import Any

NODE_WIDTH = 220
NODE_HEIGHT = 76
LAYER_GAP_X = 300
NODE_GAP_Y = 40


def layer_assignments(
    ids: list[str],
    relations: list[dict[str, Any]],
) -> tuple[dict[str, int], list[str]]:
    """Gán mỗi khái niệm vào một tầng sao cho mọi cạnh tiên quyết đi từ tầng nhỏ sang lớn."""
    id_set = set(ids)
    outgoing: dict[str, list[str]] = {}
    indegree: dict[str, int] = dict.fromkeys(ids, 0)

    for rel in relations:
        kind = rel.get("kind") or rel.get("type", "prerequisite")
        if kind != "prerequisite":
            continue
        src = rel.get("source") or rel.get("source_concept_id", "")
        tgt = rel.get("target") or rel.get("target_concept_id", "")
        if src in id_set and tgt in id_set:
            outgoing.setdefault(src, []).append(tgt)
            indegree[tgt] = indegree.get(tgt, 0) + 1

    # Thuật toán Kahn tìm tầng
    queue = [node_id for node_id in ids if indegree.get(node_id, 0) == 0]
    layer_of: dict[str, int] = dict.fromkeys(queue, 0)
    processed = 0

    while queue:
        curr = queue.pop(0)
        processed += 1
        curr_layer = layer_of.get(curr, 0)
        for child in outgoing.get(curr, []):
            layer_of[child] = max(layer_of.get(child, 0), curr_layer + 1)
            indegree[child] -= 1
            if indegree[child] == 0:
                queue.append(child)

    cycle_ids: list[str] = []
    if processed < len(ids):
        # Có chu trình
        cycle_ids = [node_id for node_id in ids if indegree.get(node_id, 0) > 0]
        max_layer = max(layer_of.values()) if layer_of else 0
        for node_id in cycle_ids:
            layer_of[node_id] = max_layer + 1

    return layer_of, cycle_ids


def layout_graph(
    nodes: list[dict[str, Any]],
    relations: list[dict[str, Any]],
    direction: str = "horizontal",
    layer_gap: int = LAYER_GAP_X,
    node_gap: int = NODE_GAP_Y,
    node_width: int = NODE_WIDTH,
    node_height: int = NODE_HEIGHT,
) -> dict[str, Any]:
    if not nodes:
        return {
            "positions": {},
            "layers": [],
            "layerOf": {},
            "cycleIds": [],
            "width": 0,
            "height": 0,
        }

    ids = [n["id"] for n in nodes]
    node_by_id = {n["id"]: n for n in nodes}
    layer_of, cycle_ids = layer_assignments(ids, relations)

    layer_count = (max(layer_of.values()) + 1) if layer_of else 1
    layers: list[list[str]] = [[] for _ in range(layer_count)]
    for node_id in ids:
        layers[layer_of[node_id]].append(node_id)

    # Barycenter
    incoming: dict[str, list[str]] = {}
    for rel in relations:
        src = rel.get("source") or rel.get("source_concept_id", "")
        tgt = rel.get("target") or rel.get("target_concept_id", "")
        if src in node_by_id and tgt in node_by_id:
            incoming.setdefault(tgt, []).append(src)

    rank_in_layer: dict[str, int] = {}

    def stable_compare_key(node_id: str) -> tuple[str, str, str]:
        nd = node_by_id.get(node_id, {})
        course_id = nd.get("courseId") or nd.get("course_id", "")
        label = nd.get("label") or nd.get("name", node_id)
        return (course_id, label, node_id)

    for layer_index, layer in enumerate(layers):
        scored: list[tuple[str, float | None]] = []
        for node_id in layer:
            preds = [src for src in incoming.get(node_id, []) if layer_of.get(src, 0) < layer_index]
            pos_list = [rank_in_layer[src] for src in preds if src in rank_in_layer]
            bary = sum(pos_list) / len(pos_list) if pos_list else None
            scored.append((node_id, bary))

        def sort_key(item: tuple[str, float | None]) -> tuple[float, tuple[str, str, str]]:
            nid, bary = item
            bary_val = bary if bary is not None else float("inf")
            return (bary_val, stable_compare_key(nid))

        scored.sort(key=sort_key)
        layer.clear()
        layer.extend(nid for nid, _ in scored)
        for idx, nid in enumerate(layer):
            rank_in_layer[nid] = idx

    positions: dict[str, dict[str, int]] = {}
    max_column_size = 0
    for layer_index, layer in enumerate(layers):
        max_column_size = max(max_column_size, len(layer))
        for index, node_id in enumerate(layer):
            if direction == "horizontal":
                positions[node_id] = {
                    "x": layer_index * layer_gap,
                    "y": index * (node_height + node_gap),
                }
            else:
                positions[node_id] = {
                    "x": index * (node_width + node_gap),
                    "y": layer_index * layer_gap,
                }

    width = (
        max(1, layer_count) * layer_gap
        if direction == "horizontal"
        else max_column_size * (node_width + node_gap)
    )
    height = (
        max_column_size * (node_height + node_gap)
        if direction == "horizontal"
        else max(1, layer_count) * layer_gap
    )

    return {
        "positions": positions,
        "layers": layers,
        "layerOf": layer_of,
        "cycleIds": cycle_ids,
        "width": width,
        "height": height,
    }
