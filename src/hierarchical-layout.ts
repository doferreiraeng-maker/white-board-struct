import type { MindMapNode, MindMapTopic, BranchLayout } from './model.ts';

type Size = Pick<MindMapNode, 'w' | 'h' | 'lines'>;
type Subtree = {
  topic: MindMapTopic;
  size: Size;
  mode: BranchLayout;
  width: number;
  height: number;
  rootX: number;
  listIndent: number;
  children: Subtree[];
};

const columnGap = 56;
const tierGap = 52;
const indent = 46;
const rowGap = 22;

// Measure complete subtrees before assigning coordinates, including local layout changes.
export function hierarchicalLayout(root: MindMapTopic, mode: BranchLayout,
  children: Map<string, MindMapTopic[]>, sizes: Map<string, Size>) {
  function measure(topic: MindMapTopic, inherited: BranchLayout): Subtree {
    const mode = topic === root ? inherited : topic.layoutMode ?? inherited;
    const size = sizes.get(topic.id)!;
    const branches = (children.get(topic.id) ?? []).map(child => measure(child, mode));
    let width = size.w, height = size.h, rootX = 0, listIndent = indent;
    if (branches.length && mode === 'org') {
      const row = branches.reduce((w, b) => w + b.width, (branches.length - 1) * columnGap);
      width = Math.max(width, row);
      height += tierGap + Math.max(...branches.map(b => b.height));
      rootX = (width - size.w) / 2;
    } else if (branches.length) {
      listIndent += Math.max(...branches.map(b => b.rootX));
      width = Math.max(width, listIndent + Math.max(...branches.map(b => b.width - b.rootX)));
      height += branches.reduce((h, b) => h + rowGap + b.height, 0);
    }
    return { topic, size, mode, width, height, rootX, listIndent, children: branches };
  }
  const tree = measure(root, mode);
  const nodes: MindMapNode[] = [];
  const links: { id: string; path: string }[] = [];
  function place(tree: Subtree, left: number, top: number, level: number) {
    const x = left + tree.rootX;
    const node = { ...tree.size, topic: tree.topic, x, y: top, level };
    nodes.push(node);
    const bottom = top + node.h;
    const rowWidth = tree.children.reduce((w, child) => w + child.width + columnGap, -columnGap);
    let column = left + (tree.width - rowWidth) / 2;
    let row = bottom + rowGap;
    for (const child of tree.children) {
      let childLeft: number, childTop: number, path: string;
      if (tree.mode === 'org') {
        childLeft = column;
        childTop = bottom + tierGap;
        path = `M${x + node.w / 2} ${bottom}V${bottom + tierGap / 2}H${column + child.rootX + child.size.w / 2}V${childTop}`;
        column += child.width + columnGap;
      } else {
        childLeft = left + tree.listIndent - child.rootX;
        childTop = row;
        path = `M${x + indent / 2} ${bottom}V${row + child.size.h / 2}H${childLeft + child.rootX}`;
        row += child.height + rowGap;
      }
      links.push({ id: child.topic.id, path });
      place(child, childLeft, childTop, level + 1);
    }
  }
  const x = -tree.rootX - tree.size.w / 2, y = -tree.size.h / 2;
  place(tree, x, y, 1);
  return { nodes, links, box: { x, y, w: tree.width, h: tree.height } };
}
