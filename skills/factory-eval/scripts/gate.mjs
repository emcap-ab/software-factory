import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

process.umask(0o077)
const [command, ...args] = process.argv.slice(2)
requireValid(!['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES'].some(name => process.env[name]),
  'Run in a checkout without Git directory overrides')
const git = (...params) => execFileSync('git', ['--no-replace-objects', '-c', 'core.hooksPath=/dev/null', ...params], {
  encoding: 'utf8', env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GIT_NO_LAZY_FETCH: '1' }
}).trim()
const read = file => readFileSync(file, 'utf8')
const lines = file => existsSync(file) ? read(file).split(/\r?\n/) : []
const digest = text => createHash('sha256').update(text).digest('hex')
const common = git('rev-parse', '--path-format=absolute', '--git-common-dir')
const marker = join(common, 'factory-eval-id')
if (command === 'init' && !existsSync(marker)) writeFileSync(marker, randomBytes(16).toString('hex'), { flag: 'wx' })
if (!existsSync(marker)) process.exit(0)
const repo = read(marker).trim()
requireValid(/^[a-f0-9]{32}$/.test(repo), 'Invalid local repository marker')
const logId = execFileSync('git', ['hash-object', '--stdin'], { input: common + '\n', encoding: 'utf8' }).trim()
const config = join(homedir(), '.config/factory')
const data = join(homedir(), '.local/share/factory')
const root = join(data, 'evals', repo)
const log = join(data, 'observations', logId + '.md')
const ledger = join(root, 'ledger.json')
const store = join(root, 'snapshots.git')
const rules = lines(join(config, 'eval.md')).filter(line => line.startsWith('- ' + repo + ' '))
const policy = rules.length === 1 && rules[0].slice(repo.length + 3)
const auto = /^auto (10|[1-9]) (low|medium|high|xhigh|max) ([^|]+) \| ([^|]+) \| ([^\s|]+)(?: \| (\S+ \S+))?$/.exec(policy)
const signals = ['test-gap', 'repeat', 'false-block']
const sha = new RegExp('^[0-9a-f]{' + logId.length + '}$')

function requireValid(condition, message) {
  if (!condition) throw new Error(message)
}

function runs() {
  const distinct = new Map()
  for (const line of lines(log).reverse()) {
    if (!/^- \d{4}-\d\d-\d\d base=/.test(line)) continue
    const row = Object.fromEntries(line.split(' ').slice(2).map(field => field.split('=')))
    if (sha.test(row.first) && !distinct.has(row.first)) distinct.set(row.first, row)
  }
  return [...distinct.values()]
}

function contents(directory, name) {
  const file = join(directory, name)
  const text = lstatSync(file).isFile() && read(file)
  requireValid(text && text.trim(), 'Missing private document')
  return text
}

function fingerprint(id) {
  const directory = join(root, id)
  requireValid(lstatSync(directory).isDirectory(), 'Invalid case directory')
  return digest(JSON.stringify(['cases.md', 'answers.md'].map(name => contents(directory, name))))
}

function seal(state) {
  const [id, family, signal, kind, base, head, other, red, green, original] = args
  requireValid(/^case-[a-zA-Z0-9]{6}$/.test(id) && /^[\w-]{1,48}$/.test(family), 'Invalid case or family ID')
  requireValid(signals.includes(signal) && ['defect', 'control', 'escape'].includes(kind), 'Invalid review case')
  const superseded = state.cases.filter(item => kind === 'escape' && item.kind === 'control' && [head, original].includes(item.head))
  requireValid(!state.cases.some(item => item.id === id || (!superseded.includes(item) &&
    (item.head === head || item.original === head || (original && item.original === original)))), 'Already recorded')
  const confirmed = other === 'confirmed' && args.length === 7 && kind !== 'escape'
  const commits = confirmed ? [base, head] : [base, head, other]
  requireValid(commits.every(value => sha.test(value)) && new Set(commits).size === commits.length, 'Expected distinct full commit IDs')
  if (!confirmed) {
    requireValid(args.length === (kind === 'escape' ? 10 : 9), 'Unexpected case arguments')
    requireValid(/^[1-9]\d?$/.test(red) && green === '0', 'Expected a failing test and a passing fix')
  }
  if (kind !== 'defect') {
    const approvals = runs().filter(row => row.scope === repo && row.final === (original ?? head) && row.verdict === 'APPROVE')
    requireValid(approvals.length === 1 && approvals[0].base === base &&
      approvals[0].tree === git('rev-parse', head + '^{tree}'), 'No matching approval')
    if (kind === 'escape') {
      requireValid(sha.test(original), 'Invalid original revision')
      git('merge-base', '--is-ancestor', base, head)
      git('merge-base', '--is-ancestor', head, other)
    }
  }
  const hash = fingerprint(id)
  requireValid(commits.every(commit => git('cat-file', '-t', commit) === 'commit'), 'Expected commit objects')
  if (!existsSync(store)) git('init', '-q', '--bare', '--template=', '--object-format=' + git('rev-parse', '--show-object-format'), store)
  git('-C', store, 'fetch', '-q', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', '--depth=1',
    git('rev-parse', '--show-toplevel'), ...commits.map(commit => commit + ':refs/cases/' + id + '/' + commit))
  const families = new Set(state.cases.map(item => item.family))
  families.add(family)
  const hidden = [...families].indexOf(family) % 2 === 1
  for (const control of superseded) control.retired = true
  state.cases.push({ id, family, hidden, signal, kind, base, head, original, hash })
  if (kind === 'escape') {
    appendFileSync(log, '- ' + new Date().toISOString().slice(0, 10) + ' escape run=' + original + ' fix=' + other + ' case=' + id + '\n')
  }
}

function comparison(state) {
  const recent = runs().slice(0, 10).filter(row => row.scope === repo)
  for (const signal of signals) {
    const count = recent.filter(row => row.review?.split(',').includes(signal)).length
    if (count < 3) continue
    const pool = state.cases.filter(item => item.signal === signal && !item.retired && !state.exposed.includes(item.family)).reverse()
    const hidden = pool.find(item => item.hidden && item.kind !== 'control')
    const required = [
      hidden, pool.find(item => item.hidden && item !== hidden),
      pool.find(item => !item.hidden && item.kind !== 'control'),
      pool.find(item => item.kind === 'control'),
      pool.find(item => state.cases.indexOf(item) >= (state.compared[signal] ?? 0))
    ]
    if (!required.includes(undefined) && pool.length >= 5) return [...new Set([...required, ...pool])].slice(0, 5)
  }
}

function plan(state) {
  if (state.active || state.blocked || !state.cases.length) return
  const [, limit, effort, lead, runtime, model, allowedPrevious] = auto
  const spent = state.charges.reduce((total, entry) => total + entry.cost, 0)
  if (spent >= Number(limit)) return
  const escape = state.cases.find(item => item.kind === 'escape' && !item.replayed)
  const sample = !escape && comparison(state)
  const previous = state.baseline
  if (!escape && !previous && !sample) return
  const choices = lines(join(config, 'setup.md')).map(line => line.split('|').map(value => value.trim()))
    .filter(row => row[1] === 'Reviewer' && row[2] === lead && row[3] && row[4])
  if (choices.length !== 1 || choices[0][3] !== runtime || choices[0][4] !== model) {
    return { error: 'The configured reviewer does not match the authorized pair.' }
  }
  const instructions = read(new URL('../../factory/roles/reviewer.md', import.meta.url))
  const current = { runtime, model, effort, file: digest(instructions) }
  const changes = previous ? Object.keys(current).filter(field => current[field] !== previous[field]) : []
  const action = escape ? 'replay' : changes.length ? 'drift' : 'compare'
  let selected = escape ? [escape] : sample
  if (action === 'drift') {
    if (changes.length !== 1 || changes[0] === 'runtime') return { error: 'Cannot isolate one reviewer change.' }
    if (changes[0] !== 'file' && allowedPrevious !== previous.effort + ' ' + previous.model) {
      return { error: 'Previous model and effort are not authorized for comparison.' }
    }
    if (Number(limit) < 2) return
    selected = state.cases.filter(item => !item.hidden && !item.retired).slice(-Math.floor(Number(limit) / 2))
  }
  if (!selected?.length) return
  const cost = selected.length * (escape ? 1 : 2)
  if (spent + cost > Number(limit)) return
  for (const item of selected) {
    if (fingerprint(item.id) !== item.hash) return { error: 'A frozen case changed.' }
    for (const commit of [item.base, item.head]) git('-C', store, 'cat-file', '-e', commit + '^{commit}')
  }
  if (action === 'drift' && digest(read(join(root, previous.file + '.md'))) !== previous.file) return { error: 'Previous reviewer changed.' }
  if (command === 'check') return { ready: true }
  const directory = mkdtempSync(join(root, 'run-'))
  writeFileSync(join(root, current.file + '.md'), instructions)
  const cases = selected.map(({ id, hidden, family }) => {
    if (hidden && !state.exposed.includes(family)) state.exposed.push(family)
    return { id, hidden }
  })
  return { directory, action, cost, cases, current, previous: action === 'drift' ? previous : undefined, through: state.cases.length }
}

function update(state) {
  if (command === 'seal') return seal(state)
  if (command === 'resume') {
    if (args[0] === '--forget-baseline') {
      requireValid(state.blocked && !state.active, 'Expected a blocked comparison')
      delete state.baseline
    }
    delete state.blocked
    return
  }
  if (command === 'check' || command === 'start') {
    state.charges = state.charges.filter(entry => Date.now() - entry.at < 7 * 86400000)
    let job
    try {
      job = plan(state)
    } catch {
      job = { error: 'Cannot verify private cases or reviewer files.' }
    }
    if (!job) return
    if (job.error) {
      state.blocked = job.error
      console.error(job.error)
    } else if (command === 'check') return 'ready'
    else {
      state.active = job
      return JSON.stringify(job)
    }
    return
  }
  const job = state.active
  requireValid(job && args[0] === basename(job.directory), 'Expected the active run ID')
  let recommend = false
  if (command === 'block') state.blocked = true
  else {
    requireValid(command === 'finish', 'Unknown action')
    contents(job.directory, 'report.md')
    if (!state.baseline || job.action === 'drift') state.baseline = job.current
    state.last = { at: Date.now(), action: job.action }
    const selected = job.cases.map(entry => state.cases.find(item => item.id === entry.id))
    requireValid(selected.every(item => !item.retired && fingerprint(item.id) === item.hash), 'Case changed; block this run')
    if (job.action === 'replay') selected[0].replayed = true
    if (job.action === 'compare') {
      state.compared[selected[0].signal] = job.through
      const [, before, after] = args
      recommend = [before, after].every(score => /^[01]{5}$/.test(score)) &&
        selected.every((item, index) => after[index] === '1' || (item.kind !== 'control' && before[index] === '0')) &&
        selected.some((item, index) => item.hidden && item.kind !== 'control' && before[index] === '0' && after[index] === '1')
    }
  }
  state.charges.push({ at: Date.now(), cost: job.cost })
  delete state.active
  if (recommend) return 'propose'
}

function main() {
  if (command === 'id' || command === 'init') return repo
  if (!auto && (policy !== 'capture' || !['draft', 'seal'].includes(command))) return
  if (command === 'draft') {
    mkdirSync(root, { recursive: true })
    return mkdtempSync(join(root, 'case-'))
  }
  if (!existsSync(root)) return
  const lock = join(root, '.lock')
  try {
    mkdirSync(lock)
  } catch (error) {
    if (error.code === 'EEXIST' && ['check', 'start'].includes(command)) return
    throw error
  }
  try {
    const before = existsSync(ledger) ? read(ledger) : '{"cases":[],"charges":[],"exposed":[],"compared":{}}'
    const state = JSON.parse(before)
    const result = update(state)
    const after = JSON.stringify(state)
    if (before !== after) {
      writeFileSync(ledger + '.new', after)
      renameSync(ledger + '.new', ledger)
    }
    return result
  } finally {
    rmdirSync(lock)
  }
}

const output = main()
if (output) console.log(output)
