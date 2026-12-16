'use client'

import { useMemo, useState } from 'react'
import { buildFileTree, type FileTreeNode, type TreeFile } from '@/lib/rules/file-tree'

export function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`
}

// Root files and first level folders are visible; folders below the first level start closed.
const OPEN_DEPTH = 1

function TreeNodes({ nodes, depth }: { nodes: FileTreeNode[]; depth: number }) {
  return (
    <ul aria-label={depth === 0 ? 'Files' : undefined}>
      {nodes.map((node) =>
        node.kind === 'folder' ? (
          <Folder key={node.path} node={node} depth={depth} />
        ) : (
          <li
            key={node.path}
            className="flex justify-between gap-4 py-1 pr-3"
            style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}
          >
            <span className="truncate">{node.name}</span>
            <span className="shrink-0 text-zinc-500">{formatSize(node.size)}</span>
          </li>
        ),
      )}
    </ul>
  )
}

function Folder({
  node,
  depth,
}: {
  node: Extract<FileTreeNode, { kind: 'folder' }>
  depth: number
}) {
  const [open, setOpen] = useState(depth < OPEN_DEPTH)
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 py-1 pr-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
        style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}
      >
        <span aria-hidden className="w-3 text-zinc-500">
          {open ? '▾' : '▸'}
        </span>
        <span className="truncate">{node.name}/</span>
      </button>
      {open && <TreeNodes nodes={node.children} depth={depth + 1} />}
    </li>
  )
}

/** The kept files of a repo as a folder tree. Takes only paths and sizes, never content. */
export function FileTree({ files }: { files: TreeFile[] }) {
  const tree = useMemo(() => buildFileTree(files), [files])
  return (
    <div className="rounded-md border border-zinc-200 py-1 font-mono text-sm dark:border-zinc-800">
      <TreeNodes nodes={tree} depth={0} />
    </div>
  )
}
