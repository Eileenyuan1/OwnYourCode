import { describe, expect, it } from 'vitest'
import { buildFileTree } from './file-tree'

describe('buildFileTree', () => {
  it('returns an empty tree for no files', () => {
    expect(buildFileTree([])).toEqual([])
  })

  it('keeps root files at the root with their sizes', () => {
    expect(buildFileTree([{ path: 'README.md', size: 10 }])).toEqual([
      { kind: 'file', name: 'README.md', path: 'README.md', size: 10 },
    ])
  })

  it('groups nested paths into folders, folders before files, each sorted by name', () => {
    const tree = buildFileTree([
      { path: 'src/z.ts', size: 3 },
      { path: 'README.md', size: 1 },
      { path: 'src/lib/auth.ts', size: 2 },
      { path: 'src/a.ts', size: 4 },
      { path: 'app/page.tsx', size: 5 },
    ])

    expect(tree).toEqual([
      {
        kind: 'folder',
        name: 'app',
        path: 'app',
        children: [{ kind: 'file', name: 'page.tsx', path: 'app/page.tsx', size: 5 }],
      },
      {
        kind: 'folder',
        name: 'src',
        path: 'src',
        children: [
          {
            kind: 'folder',
            name: 'lib',
            path: 'src/lib',
            children: [{ kind: 'file', name: 'auth.ts', path: 'src/lib/auth.ts', size: 2 }],
          },
          { kind: 'file', name: 'a.ts', path: 'src/a.ts', size: 4 },
          { kind: 'file', name: 'z.ts', path: 'src/z.ts', size: 3 },
        ],
      },
      { kind: 'file', name: 'README.md', path: 'README.md', size: 1 },
    ])
  })

  it('reuses one folder node for many files in it', () => {
    const tree = buildFileTree([
      { path: 'a/b/one.ts', size: 1 },
      { path: 'a/b/two.ts', size: 2 },
    ])

    expect(tree).toHaveLength(1)
    const a = tree[0]
    expect(a.kind === 'folder' && a.children).toHaveLength(1)
  })

  it('skips an empty path', () => {
    expect(buildFileTree([{ path: '', size: 0 }])).toEqual([])
  })
})
