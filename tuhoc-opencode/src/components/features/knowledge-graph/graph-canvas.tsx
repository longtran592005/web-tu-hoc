'use client';

import React, { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { AlertCircle, CheckCircle2, Clock, FastForward, Loader, ShieldCheck } from 'lucide-react';
import '@xyflow/react/dist/style.css';

import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { EnrollmentGraphEdge, EnrollmentGraphNode } from '@/types/curriculum';

export const MASTERY_LABELS: Record<string, string> = {
  'not-started': 'Chưa học',
  learning: 'Đang học',
  strong: 'Vững',
  weak: 'Yếu',
};

interface ModuleNodeData extends Record<string, unknown> {
  node: EnrollmentGraphNode;
  selected: boolean;
}

function ModuleNodeComponent({ data }: NodeProps) {
  const nodeData = data as ModuleNodeData;
  const n = nodeData.node;
  const isSelected = nodeData.selected;

  const getStatusBadge = () => {
    switch (n.status) {
      case 'completed':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px] gap-1 px-1.5 py-0.5">
            <CheckCircle2 className="h-3 w-3" /> Hoàn thành
          </Badge>
        );
      case 'in_progress':
        return (
          <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/30 text-[10px] gap-1 px-1.5 py-0.5 animate-pulse">
            <Loader className="h-3 w-3 animate-spin" /> Đang học ({n.progressPercent}%)
          </Badge>
        );
      case 'skipped':
        return (
          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px] gap-1 px-1.5 py-0.5">
            <FastForward className="h-3 w-3" /> Miễn giảm
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground text-[10px] px-1.5 py-0.5">
            Chưa học
          </Badge>
        );
    }
  };

  const getBorderColor = () => {
    if (isSelected) return 'border-blue-500 ring-2 ring-blue-500/30 shadow-md';
    if (n.status === 'completed') return 'border-emerald-500/40 bg-emerald-500/[0.03]';
    if (n.status === 'in_progress') return 'border-blue-500/50 bg-blue-500/[0.04]';
    if (n.status === 'skipped') return 'border-amber-500/40 bg-amber-500/[0.02]';
    return 'border-border bg-card';
  };

  return (
    <div
      className={cn(
        'w-64 rounded-xl border-2 p-3 shadow-sm transition-all hover:shadow-md cursor-pointer select-none',
        getBorderColor()
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !bg-blue-500 !border-2 !border-background"
      />

      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <Badge
          variant="secondary"
          className="font-bold text-[11px] px-2 py-0.5 tracking-wide bg-primary/10 text-primary"
        >
          {n.code}
        </Badge>
        {getStatusBadge()}
      </div>

      <h4 className="text-xs font-bold text-foreground leading-snug line-clamp-2 min-h-[2rem]">
        {n.title}
      </h4>

      <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-2 pt-2 border-t border-border/50">
        <span className="flex items-center gap-1 font-medium">
          <Clock className="h-3 w-3" /> {n.totalWeeks} tuần · {n.estimatedHours}h
        </span>
        {n.totalItems > 0 && (
          <span>
            {n.completedItems}/{n.totalItems} mục
          </span>
        )}
      </div>

      {n.totalItems > 0 && (
        <div className="mt-1.5">
          <Progress value={n.progressPercent} className="h-1.5 bg-muted" />
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!size-2 !bg-blue-500 !border-2 !border-background"
      />
    </div>
  );
}

export function GraphCanvas({
  nodes: rawNodes,
  edges: rawEdges,
  onSelectNode,
  selectedNodeId,
}: {
  nodes: EnrollmentGraphNode[];
  edges: EnrollmentGraphEdge[];
  onSelectNode: (node: EnrollmentGraphNode) => void;
  selectedNodeId?: string | null;
}) {
  // Tính toán bố cục Left-to-Right (DAG Rank Layout)
  const { flowNodes, flowEdges } = useMemo(() => {
    if (!rawNodes.length) return { flowNodes: [], flowEdges: [] };

    // 1. Xây dựng đồ thị phụ thuộc
    const inDegrees: Record<string, number> = {};
    const inEdges: Record<string, string[]> = {};
    rawNodes.forEach((n) => {
      inDegrees[n.id] = 0;
      inEdges[n.id] = [];
    });

    rawEdges.forEach((e) => {
      if (inDegrees[e.target] !== undefined) {
        inDegrees[e.target] += 1;
        inEdges[e.target].push(e.source);
      }
    });

    // 2. Tính rank (cột) cho từng node
    const rank: Record<string, number> = {};
    const calculateRank = (nodeId: string, visited: Set<string>): number => {
      if (rank[nodeId] !== undefined) return rank[nodeId];
      if (visited.has(nodeId)) return 0; // tránh cycle
      visited.add(nodeId);

      const parents = inEdges[nodeId] || [];
      if (parents.length === 0) {
        rank[nodeId] = 0;
      } else {
        const parentRanks = parents.map((p) => calculateRank(p, new Set(visited)));
        rank[nodeId] = Math.max(...parentRanks, 0) + 1;
      }
      return rank[nodeId];
    };

    rawNodes.forEach((n) => calculateRank(n.id, new Set()));

    // 3. Gom node theo rank
    const nodesByRank: Record<number, EnrollmentGraphNode[]> = {};
    rawNodes.forEach((n) => {
      const r = rank[n.id] || 0;
      if (!nodesByRank[r]) nodesByRank[r] = [];
      nodesByRank[r].push(n);
    });

    // 4. Sinh tọa độ Left-to-Right
    const maxRank = Math.max(...Object.keys(nodesByRank).map(Number), 0);
    const flowNodesResult: Node[] = [];

    for (let r = 0; r <= maxRank; r++) {
      const columnNodes = nodesByRank[r] || [];
      columnNodes.sort((a, b) => a.orderIndex - b.orderIndex);

      columnNodes.forEach((n, idx) => {
        flowNodesResult.push({
          id: n.id,
          type: 'moduleNode',
          position: {
            x: 50 + r * 330,
            y: 50 + idx * 165,
          },
          data: {
            node: n,
            selected: n.id === selectedNodeId || n.code === selectedNodeId,
          } satisfies ModuleNodeData,
        });
      });
    }

    // 5. Sinh edges với style rõ ràng (solid = requires, dashed = recommended)
    const flowEdgesResult: Edge[] = rawEdges.map((e) => {
      const isRequires = e.kind === 'requires';
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: !isRequires,
        style: {
          stroke: isRequires ? '#2563eb' : '#8b5cf6',
          strokeWidth: isRequires ? 2 : 1.5,
          strokeDasharray: isRequires ? undefined : '5,5',
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isRequires ? '#2563eb' : '#8b5cf6',
          width: 14,
          height: 14,
        },
        label: isRequires ? 'Bắt buộc' : 'Khuyên học',
        labelStyle: {
          fontSize: 10,
          fill: isRequires ? '#1d4ed8' : '#7c3aed',
          fontWeight: 600,
        },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        labelBgStyle: { fill: '#ffffff', fillOpacity: 0.85 },
      };
    });

    return { flowNodes: flowNodesResult, flowEdges: flowEdgesResult };
  }, [rawNodes, rawEdges, selectedNodeId]);

  const nodeTypes = useMemo(() => ({ moduleNode: ModuleNodeComponent }), []);

  return (
    <div className="h-[36rem] w-full overflow-hidden rounded-2xl border bg-slate-50/50 dark:bg-slate-950/20 shadow-inner">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => {
          const nData = (node.data as ModuleNodeData)?.node;
          if (nData) onSelectNode(nData);
        }}
        fitView
        minZoom={0.3}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        aria-label="Sơ đồ mạng lộ trình học tập DAG"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls showInteractive={false} className="bg-background border rounded-lg shadow-sm" />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const status = (node.data as ModuleNodeData)?.node?.status;
            if (status === 'completed') return '#10b981';
            if (status === 'in_progress') return '#3b82f6';
            if (status === 'skipped') return '#f59e0b';
            return '#94a3b8';
          }}
          className="!bg-card !border !rounded-lg"
        />
      </ReactFlow>
    </div>
  );
}
