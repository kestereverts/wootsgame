// Run the hardware matrix on a Windows desktop over SSH, inside the signed-in session.
//   MATRIX_WINDOWS=user@host [MATRIX_SSH_KEY=~/.ssh/id_ed25519] [MATRIX_SSH_ARGS="-4"] \
//     bun tests/shaders/matrix-windows.ts [--cells firefox:intel,firefox:nvidia,chrome:intel,chrome:nvidia]
//     [--suites capture,numerics,library] [--presets low,medium,high] [--keep]
// Build first. A non-interactive SSH session has no hardware WebGPU, so each run goes through
// a one-off limited scheduled task in the desktop session. Each cell gets its own browser copy
// with a per-path GPU preference. The script removes the task, those preferences, the isolated
// processes and the work directory afterwards. Host details stay in the environment.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    cells: { type: 'string', default: 'firefox:intel,firefox:nvidia,chrome:intel,chrome:nvidia' },
    suites: { type: 'string', default: 'capture,numerics,library' },
    presets: { type: 'string', default: 'low,medium,high' },
    sessions: { type: 'string', default: 'speedrun,practice' },
    keep: { type: 'boolean', default: false },
    timeout: { type: 'string', default: '240' },
  },
})
const target = process.env.MATRIX_WINDOWS
if (!target) throw new Error('Set MATRIX_WINDOWS=user@host')
const key = process.env.MATRIX_SSH_KEY ?? join(homedir(), '.ssh/id_ed25519')
const options = [
  ...(process.env.MATRIX_SSH_ARGS?.split(' ').filter(Boolean) ?? []),
  '-o',
  'BatchMode=yes',
  '-o',
  'StrictHostKeyChecking=yes',
  '-o',
  'IdentitiesOnly=yes',
  '-o',
  'ConnectTimeout=10',
  '-i',
  key,
]
const cells = (values.cells ?? '').split(',').map((cell) => {
  const [browser = '', gpu = ''] = cell.split(':')
  if (!['firefox', 'chrome'].includes(browser) || !['intel', 'nvidia'].includes(gpu)) throw new Error(cell)
  return { browser, gpu }
})
const bun = {
  version: '1.4.5',
  url: 'https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-windows-x64.zip',
  sha256: '815ab45ec7f549abf87e6869584b506eab088e24225683957b7e150b47d6de30',
}
const game = resolve(import.meta.dirname, '../..')
if (!existsSync(join(game, 'dist', 'index.html'))) throw new Error('Run bun run build first')
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
const task = `woots-matrix-${stamp}`

function ssh(command: string, input?: string) {
  return execFileSync('ssh', [...options, target ?? '', command], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...(input === undefined ? {} : { input }),
    stdio: ['pipe', 'pipe', 'pipe'],
  })
}

function powershell(script: string) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  return ssh(`powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`)
    .split('\n')
    .filter((line) => !line.startsWith('#< CLIXML') && !line.startsWith('<Objs'))
    .join('\n')
    .trim()
}

function scp(from: string, to: string, recursive = false) {
  execFileSync('scp', [...options, '-q', ...(recursive ? ['-r'] : []), from, to], { stdio: 'inherit' })
}

const work = powershell(
  `$w = Join-Path $env:TEMP '${task}'; New-Item -ItemType Directory -Path $w | Out-Null; $w`,
)
if (!work.endsWith(task)) throw new Error(`Unexpected work directory ${work}`)
console.log(`Remote work directory ${work}`)
const remote = (path: string) =>
  `${target}:${work.replace(/^[A-Z]:\\Users\\[^\\]+\\/i, '').replaceAll('\\', '/')}/${path}`

try {
  // A pre-built bundle: the production build, the tests and the sources they import.
  const local = mkdtempSync(join(tmpdir(), 'woots-matrix-'))
  const bundle = join(local, 'game.tar')
  execFileSync(
    'tar',
    [
      '-cf',
      bundle,
      '--exclude=node_modules',
      '--exclude=.shader-*',
      '-C',
      game,
      'dist',
      'src',
      'tests',
      'patches',
      'package.json',
      'bun.lock',
      'bunfig.toml',
      'tsconfig.json',
      'tsconfig.tools.json',
      'vite.config.ts',
      'compact-wgsl.ts',
    ],
    { stdio: 'inherit' },
  )
  scp(bundle, remote('game.tar'))
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: game, encoding: 'utf8' }).trim()
  const dirty = execFileSync('git', ['status', '--porcelain', '--', '.'], {
    cwd: game,
    encoding: 'utf8',
  }).trim()
  console.log(
    powershell(`$ErrorActionPreference = 'Stop'
Set-Location '${work}'
New-Item -ItemType Directory -Path game | Out-Null
tar -xf game.tar -C game
Invoke-WebRequest -UseBasicParsing -Uri '${bun.url}' -OutFile bun.zip
$hash = (Get-FileHash bun.zip -Algorithm SHA256).Hash.ToLower()
if ($hash -ne '${bun.sha256}') { throw "Bun archive digest $hash" }
Expand-Archive bun.zip -DestinationPath bun
"bun ready"`),
  )
  const exes: string[] = []
  for (const cell of cells) {
    const exe = powershell(
      `& '${work}\\game\\tests\\shaders\\windows\\setup.ps1' -Work '${work}' -Browser ${cell.browser} -Gpu ${cell.gpu}`,
    )
    exes.push(exe.split('\n').pop() ?? '')
  }
  const bunExe = `${work}\\bun\\bun-windows-x64\\bun.exe`
  const lines = [
    '@echo off',
    `cd /d "${work}\\game"`,
    `set SHADER_BUILD_COMMIT=${commit}`,
    `set SHADER_BUILD_DIRTY=${dirty ? 1 : 0}`,
    `"${bunExe}" install --frozen-lockfile > "${work}\\install.log" 2>&1`,
    ...cells.map((cell, i) => {
      const label = `windows-${cell.browser}-${cell.gpu}`
      return `"${bunExe}" tests\\shaders\\matrix.ts --browser ${cell.browser} --exe "${exes[i]}" --expect ${cell.gpu} --label ${label} --suites ${values.suites} --presets ${values.presets} --sessions ${values.sessions} --out "${work}\\reports\\${label}" > "${work}\\${label}.log" 2>&1`
    }),
    `echo finished > "${work}\\finished.txt"`,
  ]
  writeFileSync(join(local, 'run.cmd'), `${lines.join('\r\n')}\r\n`)
  scp(join(local, 'run.cmd'), remote('run.cmd'))
  console.log(
    powershell(`$ErrorActionPreference = 'Stop'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c "${work}\\run.cmd"'
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName '${task}' -Action $action -Principal $principal | Out-Null
Start-ScheduledTask -TaskName '${task}'
"task started"`),
  )
  const deadline = Date.now() + Number(values.timeout) * 60000
  let finished = false
  while (Date.now() < deadline) {
    await new Promise((done) => setTimeout(done, 30000))
    const state = powershell(
      `if (Test-Path '${work}\\finished.txt') { 'finished' } else { Get-ChildItem '${work}' -Filter '*.log' | ForEach-Object { $_.Name + ' ' + $_.Length } }`,
    )
    console.log(new Date().toISOString().slice(11, 19), state.replaceAll('\n', ' | '))
    if (state.includes('finished')) {
      finished = true
      break
    }
  }
  const results = join(game, '.shader-reports', `windows-${stamp}`)
  mkdirSync(results, { recursive: true })
  scp(remote('reports'), results, true)
  for (const cell of cells) scp(remote(`windows-${cell.browser}-${cell.gpu}.log`), results)
  scp(remote('install.log'), results)
  console.log(`Reports in ${results}${finished ? '' : ' (timed out before every cell finished)'}`)
} finally {
  if (!values.keep) {
    const cleanup = readFileSync(join(import.meta.dirname, 'windows', 'cleanup.ps1'), 'utf8')
    console.log('Cleanup', powershell(`& {\n${cleanup}\n} -Work '${work}' -Task '${task}'`))
  }
}
