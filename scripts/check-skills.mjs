import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'

const entries = readdirSync('skills', { recursive: true, withFileTypes: true })
const files = new Set(entries
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name)))

function fail(file, reason) {
  console.error(file + ': ' + reason)
  process.exitCode = 1
}

function hasSection(file, anchor) {
  const markdown = readFileSync(file, 'utf8').replace(/^ *```[^\n]*\n[\s\S]*?^ *```[ \t]*$/gm, '')
  for (const [, heading] of markdown.matchAll(/^#{1,6} +(.+)$/gm)) {
    const slug = heading.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
    if (slug === anchor) return true
  }
  return false
}

for (const entry of entries) {
  if (!entry.isDirectory() || entry.parentPath !== 'skills') continue
  const file = join('skills', entry.name, 'SKILL.md')
  if (!files.has(file)) {
    fail(file, 'Missing skill entry point')
    continue
  }
  const text = readFileSync(file, 'utf8')
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]
  if (!header) {
    fail(file, 'Expected frontmatter between two --- lines')
    continue
  }
  if (!header.split(/\r?\n/).includes('name: ' + entry.name)) fail(file, 'Name must match directory')
  if (!/^description: .{20,}$/m.test(header)) fail(file, 'Expected a description of at least 20 characters')
}

for (const file of ['README.md', ...files]) {
  if (!file.endsWith('.md')) continue
  const skill = file.split(sep).slice(0, 2).join(sep)
  const text = readFileSync(file, 'utf8')
  const commands = text.replace(/\\\r?\n\s*/g, ' ').match(/\b(?:claude -p|codex exec|opencode run)\b[^\n`]*/g)
  const modelFlag = /\s(?:-m[= \t]*|--(?:fallback-)?model[= \t]+)(\S+)/g
  const modelConfig = /\s(?:-c[= \t]*|--config[= \t]+)["']?model=(\S+)/g
  for (const command of commands ?? []) {
    for (const [, model] of [...command.matchAll(modelFlag), ...command.matchAll(modelConfig)]) {
      if (!/[<$]/.test(model)) fail(file, 'Use the selected run model, not ' + model)
    }
  }
  const references = /\]\(([^()\s]+)(?:[ \t]+["'][^)\n]*["'])?\)|\b((?:roles|templates)\/[\w.-]+)/g
  for (const [, link, local] of text.matchAll(references)) {
    if (link && /^(?:[a-z][\w+.-]*:|\/\/)/i.test(link)) continue
    const [href, anchor] = link ? link.split('#') : [local.replace(/\.$/, '')]
    const path = href.split('?')[0]
    if (path.endsWith('/')) continue
    const base = link ? dirname(file) : skill
    const target = path ? join(path.startsWith('/') ? '.' : base, path) : file
    if (file === 'README.md' && !target.startsWith('skills' + sep)) {
      if (!existsSync(target)) fail(file, 'Missing document ' + target)
      continue
    }
    if (!files.has(target)) fail(file, 'Missing skill file ' + target)
    else if (anchor && !hasSection(target, anchor)) fail(file, 'Missing section ' + target + '#' + anchor)
  }
}
