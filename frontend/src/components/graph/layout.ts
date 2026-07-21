import dagre from "dagre";
import { Position, type Edge, type Node } from "reactflow";
import type { GraphNodeData } from "./node";

const NODE_W = 190;
const NODE_H = 48;

/** Run a left-to-right dagre layout and stamp x/y onto each node. */
export function layoutGraph(
  nodes: Node<GraphNodeData>[],
  edges: Edge[],
): Node<GraphNodeData>[] {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", nodesep: 24, ranksep: 96, marginx: 16, marginy: 16 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H });
  for (const e of edges) g.setEdge(e.source, e.target);

  dagre.layout(g);

  return nodes.map((n) => {
    const { x, y } = g.node(n.id);
    return {
      ...n,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      // dagre centers nodes; React Flow positions by top-left corner.
      position: { x: x - NODE_W / 2, y: y - NODE_H / 2 },
    };
  });
}
