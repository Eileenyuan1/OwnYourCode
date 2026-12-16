export type TreeFile = { path: string; size: number }

export type FileTreeNode =
  | { kind: 'folder'; name: string; path: string; children: FileTreeNode[] }
  | { kind: 'file'; name: string; path: string; size: number }

type FolderNode = Extract<FileTreeNode, { kind: 'folder' }>

function byName(a: FileTreeNode, b: FileTreeNode): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

function sortTree(nodes: FileTreeNode[]): FileTreeNode[] {
  const folders = nodes.filter((node): node is FolderNode => node.kind === 'folder')
  const files = nodes.filter((node) => node.kind === 'file')
  return [
    ...folders.sort(byName).map((folder) => ({ ...folder, children: sortTree(folder.children) })),
    ...files.sort(byName),
  ]
}

/**
 * Turns repo relative paths (forward slashes) into a folder tree. Folders come before files,
 * each sorted by name. Only paths and sizes are used; file content is never needed.
 */
export function buildFileTree(files: TreeFile[]): FileTreeNode[] {
  const root: FileTreeNode[] = []
  const folders = new Map<string, FolderNode>()

  for (const { path, size } of files) {
    const parts = path.split('/').filter((part) => part !== '')
    if (parts.length === 0) continue
    let level = root
    for (let i = 0; i < parts.length - 1; i++) {
      const folderPath = parts.slice(0, i + 1).join('/')
      let folder = folders.get(folderPath)
      if (!folder) {
        folder = { kind: 'folder', name: parts[i], path: folderPath, children: [] }
        folders.set(folderPath, folder)
        level.push(folder)
      }
      level = folder.children
    }
    level.push({ kind: 'file', name: parts[parts.length - 1], path: parts.join('/'), size })
  }

  return sortTree(root)
}
