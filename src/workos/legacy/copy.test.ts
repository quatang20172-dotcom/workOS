import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const root = dirname(fileURLToPath(import.meta.url))
// Unicode boundaries also match Vietnamese words ending in accented letters.
const forbidden = [
  /(?<![\p{L}\p{N}_])(?:Chị|chị|Anh có thể|anh\/chị)(?![\p{L}\p{N}_])/u,
  /Lovable/i,
  /Settings →/,
  /D\d+ ·/,
  /Nghị định 13\/2023/,
  /Brief đang ghi/,
]
function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? files(path) : path.endsWith('.tsx') && !/\.(test|spec)\.tsx$/.test(path) ? [path] : []
  })
}
function violations(source: string, path = 'copy.tsx') {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: string[] = []
  const visit = (node: ts.Node) => {
    // Include labels in props, ternaries, arrays and template fragments; ignore identifiers/comments.
    if (ts.isJsxText(node) || ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      for (const pattern of forbidden) if (pattern.test(node.text)) {
        const { line } = file.getLineAndCharacterOfPosition(node.getStart(file))
        found.push(`${path}:${line + 1}: ${node.text.trim()}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

describe('Vietnamese customer copy', () => {
  const paths = [
    ...files(join(root, 'screens/client')), ...files(join(root, 'components')),
    ...['Resources', 'Login', 'ModuleSales', 'ModuleWidget'].map(name => join(root, `screens/${name}.tsx`)),
    ...['Landing', 'Legal', 'Profile', 'ModuleShopStaff', 'admin/Settings', 'admin/Team'].map(name => join(root, `screens/${name}.tsx`)),
    join(root, 'App.tsx'), join(root, 'lib/catalog.ts'), join(root, 'lib/intake.ts'),
  ]
  it.each(paths)('does not expose banned copy in %s', path => {
    expect(violations(readFileSync(path, 'utf8'), relative(root, path))).toEqual([])
  })
  it.each(['Chị có thể', 'chị.', 'Anh có thể', 'anh/chị', 'Lovable', 'Settings →', 'D10 ·', 'Nghị định 13/2023'])('detects %s in JSX and props', text => {
    expect(violations(`<p title="${text}">${text}</p>`)).toHaveLength(2)
  })
  it('checks conditional and template copy without flagging code or comments', () => {
    expect(violations("const Lovable = JSON.stringify({}); // Chị\nconst view = <p>{ok ? 'Chị đã duyệt' : `chị ${name}`}</p>")).toHaveLength(2)
    expect(violations('<p>Bạn có thể yêu cầu Studio hỗ trợ.</p>')).toEqual([])
  })
})
