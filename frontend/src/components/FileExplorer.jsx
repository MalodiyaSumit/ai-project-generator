import React, { useState } from "react";

function buildTree(files) {
  const root = {};

  files.forEach((file, index) => {
    const parts = file.path.split("/");
    let current = root;
    parts.forEach((part, i) => {
      if (!current[part]) {
        current[part] =
          i === parts.length - 1 ? { __fileIndex: index } : {};
      }
      current = current[part];
    });
  });

  return root;
}

function isLeafFile(node) {
  return (
    node.__fileIndex !== undefined &&
    Object.keys(node).filter((k) => k !== "__fileIndex").length === 0
  );
}

function sortEntries(obj) {
  return Object.keys(obj)
    .filter((k) => k !== "__fileIndex")
    .sort((a, b) => {
      const aFile = isLeafFile(obj[a]);
      const bFile = isLeafFile(obj[b]);
      if (aFile === bFile) return a.localeCompare(b);
      return aFile ? 1 : -1;
    });
}

function TreeNode({ name, node, depth, onSelect, selectedIndex }) {
  const [open, setOpen] = useState(true);
  const leaf = isLeafFile(node);
  const children = sortEntries(node);

  if (leaf) {
    const active = selectedIndex === node.__fileIndex;
    return (
      <div
        className={`tree-file ${active ? "tree-file-active" : ""}`}
        style={{ paddingLeft: depth * 18 + 12 }}
        onClick={() => onSelect(node.__fileIndex)}
      >
        <span className="tree-icon file-icon" />
        {name}
      </div>
    );
  }

  return (
    <div>
      <div
        className="tree-folder"
        style={{ paddingLeft: depth * 18 + 12 }}
        onClick={() => setOpen(!open)}
      >
        <span className={`tree-arrow ${open ? "tree-arrow-open" : ""}`} />
        <span className="tree-icon folder-icon" />
        {name}
      </div>
      {open &&
        children.map((key) => (
          <TreeNode
            key={key}
            name={key}
            node={node[key]}
            depth={depth + 1}
            onSelect={onSelect}
            selectedIndex={selectedIndex}
          />
        ))}
    </div>
  );
}

export default function FileExplorer({
  files,
  selectedIndex,
  onSelect,
  projectName,
}) {
  const tree = buildTree(files);

  return (
    <div className="file-explorer">
      <div className="file-explorer-header">EXPLORER</div>
      <div className="file-explorer-tree">
        <div className="tree-root">
          <span className="tree-icon folder-icon" />
          {projectName || "project"}
        </div>
        {sortEntries(tree).map((key) => (
          <TreeNode
            key={key}
            name={key}
            node={tree[key]}
            depth={1}
            onSelect={onSelect}
            selectedIndex={selectedIndex}
          />
        ))}
      </div>
    </div>
  );
}
