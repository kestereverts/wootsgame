// Run the hardware matrix on a Windows desktop over SSH, inside the signed-in session.
//   MATRIX_WINDOWS=user@host [MATRIX_SSH_KEY=~/.ssh/id_ed25519] [MATRIX_SSH_ARGS="-4"] \
//     bun tests/shaders/matrix-windows.ts [--cells firefox:intel,firefox:nvidia,chrome:intel,chrome:nvidia]
//     [--suites capture,numerics,library,webgl,webgl-start] [--presets low,medium,high] [--keep] [--timeout minutes]
// Build first. A non-interactive SSH session has no hardware WebGPU, so each run goes through
// a one-off limited scheduled task in the desktop session. Each cell gets its own browser copy
// with a per-path GPU preference. The script removes the task, those preferences, the isolated
// processes and the work directory afterwards. Host details stay in the environment.
// Exit 0 only if bun install and every cell exited 0 and every cell's matrix.json passed for
// the requested browser, GPU and suites. A timeout, a missing status or report, or a failed
// cleanup exits 1.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  type CellOutcome,
  type MatrixBrowser,
  matrixBrowsers,
  matrixPresets,
  matrixSessions,
  matrixSuites,
  pickList,
  pickOne,
  type Suite,
  windowsRunProblems,
} from './matrix-evidence.ts'

const windowsGpus = ['intel', 'nvidia'] as const

export interface Selection {
  cells: { browser: MatrixBrowser; gpu: (typeof windowsGpus)[number]; label: string }[]
  suites: Suite[]
  presets: string[]
  sessions: string[]
  timeoutMinutes: number
}

/** Validate every user choice that ends up in the batch file. Throws on anything unexpected. */
export function parseSelection(values: {
  cells?: string
  suites?: string
  presets?: string
  sessions?: string
  timeout?: string
}): Selection {
  const cells = (values.cells ?? '')
    .split(',')
    .filter(Boolean)
    .map((cell) => {
      const [browser, gpu, ...rest] = cell.split(':')
      if (rest.length) throw new Error(`Bad cell ${JSON.stringify(cell)}`)
      const b = pickOne(browser, matrixBrowsers, 'cell browser')
      const g = pickOne(gpu, windowsGpus, 'cell GPU')
      return { browser: b, gpu: g, label: `windows-${b}-${g}` }
    })
  if (!cells.length) throw new Error('No cells selected')
  if (new Set(cells.map((c) => c.label)).size !== cells.length) throw new Error('Repeated cell')
  const timeoutMinutes = Number(values.timeout)
  if (!Number.isInteger(timeoutMinutes) || timeoutMinutes < 1 || timeoutMinutes > 24 * 60)
    throw new Error(`--timeout must be whole minutes from 1 to 1440, not ${JSON.stringify(values.timeout)}`)
  return {
    cells,
    suites: pickList(values.suites, matrixSuites, 'suite'),
    presets: pickList(values.presets, matrixPresets, 'preset'),
    sessions: pickList(values.sessions, matrixSessions, 'session'),
    timeoutMinutes,
  }
}

// Characters cmd.exe treats specially inside or around quoted arguments.
const unsafe = /["%^&|<>!\r\n]/

/** A Windows path from the remote side, checked before it is written into the batch file. */
export function batchPath(path: string, what: string) {
  if (!/^[A-Za-z]:\\/.test(path) || unsafe.test(path))
    throw new Error(`Unsafe ${what} path ${JSON.stringify(path)}`)
  return path
}

/**
 * The batch file the scheduled task runs. Each step records its own exit code in a .status file
 * before the next starts. finished.txt is written last, after every status, so the local side
 * can tell a finished run from a timeout and a failure from a missing result.
 */
export function batchScript(options: {
  work: string
  bunExe: string
  commit: string
  dirty: boolean
  selection: Selection
  executables: string[]
}) {
  const { selection } = options
  const work = batchPath(options.work, 'work')
  const bunExe = batchPath(options.bunExe, 'Bun')
  // SHA-1 or SHA-256 object names: this repository uses SHA-256.
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(options.commit)) throw new Error(`Bad commit ${options.commit}`)
  if (options.executables.length !== selection.cells.length) throw new Error('One executable per cell')
  const status = (name: string) => `>"${work}\\${name}.status" echo %ERRORLEVEL%`
  const lines = [
    '@echo off',
    'setlocal',
    `cd /d "${work}\\game"`,
    'if errorlevel 1 goto finish',
    `set SHADER_BUILD_COMMIT=${options.commit}`,
    `set SHADER_BUILD_DIRTY=${options.dirty ? 1 : 0}`,
    // The preview server keeps shared replays in the home directory by default.
    `set WOOT_DB=${work}\\runs.sqlite`,
    `"${bunExe}" install --frozen-lockfile >"${work}\\install.log" 2>&1`,
    status('install'),
    'if errorlevel 1 goto finish',
  ]
  selection.cells.forEach((cell, i) => {
    const exe = batchPath(options.executables[i] ?? '', `${cell.label} browser`)
    if (!exe.toLowerCase().startsWith(`${work.toLowerCase()}\\`) || !/\\(chrome|firefox)\.exe$/i.test(exe))
      throw new Error(`${cell.label}: browser copy ${exe} is not inside ${work}`)
    lines.push(
      `"${bunExe}" tests\\shaders\\matrix.ts --browser ${cell.browser} --exe "${exe}" --expect ${cell.gpu} ` +
        `--label ${cell.label} --suites ${selection.suites.join(',')} --presets ${selection.presets.join(',')} ` +
        `--sessions ${selection.sessions.join(',')} --out "${work}\\reports\\${cell.label}" >"${work}\\${cell.label}.log" 2>&1`,
      status(cell.label),
    )
  })
  lines.push(':finish', `>"${work}\\finished.txt" echo finished`)
  return `${lines.join('\r\n')}\r\n`
}

/** Read a .status file written by batchScript: the exit code, or null if absent or garbled. */
export function readStatus(text: string | null) {
  const value = text?.trim()
  return value && /^-?\d+$/.test(value) ? Number(value) : null
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      cells: { type: 'string', default: 'firefox:intel,firefox:nvidia,chrome:intel,chrome:nvidia' },
      suites: { type: 'string', default: matrixSuites.join(',') },
      presets: { type: 'string', default: matrixPresets.join(',') },
      sessions: { type: 'string', default: matrixSessions.join(',') },
      keep: { type: 'boolean', default: false },
      timeout: { type: 'string', default: '240' },
    },
  })
  const selection = parseSelection(values)
  const target = process.env.MATRIX_WINDOWS
  if (!target || !/^[\w.-]+@[\w.-]+$/.test(target)) throw new Error('Set MATRIX_WINDOWS=user@host')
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
  const bun = {
    url: 'https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-windows-x64.zip',
    sha256: '815ab45ec7f549abf87e6869584b506eab088e24225683957b7e150b47d6de30',
  }
  const game = resolve(import.meta.dirname, '../..')
  if (!existsSync(join(game, 'dist', 'index.html'))) throw new Error('Run bun run build first')
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
  const task = `woots-matrix-${stamp}`

  const ssh = (command: string) =>
    execFileSync('ssh', [...options, target, command], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
  const powershell = (script: string) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    return ssh(`powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${encoded}`)
      .split('\n')
      .filter((line) => !line.startsWith('#< CLIXML') && !line.startsWith('<Objs'))
      .join('\n')
      .trim()
  }
  const scp = (from: string, to: string, recursive = false) =>
    execFileSync('scp', [...options, '-q', ...(recursive ? ['-r'] : []), from, to], { stdio: 'inherit' })
  /** A remote text file, or null if it cannot be read. */
  const remoteText = (path: string) => {
    try {
      return powershell(
        `if (Test-Path -LiteralPath '${path}') { Get-Content -Raw -LiteralPath '${path}' } else { '<absent>' }`,
      )
        .replace(/^<absent>$/, '')
        .trim()
    } catch {
      return ''
    }
  }

  const work = batchPath(
    powershell(`$w = Join-Path $env:TEMP '${task}'; New-Item -ItemType Directory -Path $w | Out-Null; $w`),
    'work',
  )
  if (!work.endsWith(`\\${task}`)) throw new Error(`Unexpected work directory ${work}`)
  console.log(`Remote work directory ${work}`)
  const remote = (path: string) =>
    `${target}:${work.replace(/^[A-Z]:\\Users\\[^\\]+\\/i, '').replaceAll('\\', '/')}/${path}`
  const local = mkdtempSync(join(tmpdir(), 'woots-matrix-'))
  const problems: string[] = []
  try {
    // A pre-built bundle: the production build, the tests and the sources they import.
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
        'server',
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
    // The field imports its sunrise from the shared atmosphere, next to the game.
    const shared = join(local, 'prototypes.tar')
    execFileSync('tar', ['-cf', shared, '-C', resolve(game, '..'), 'prototypes/atmosphere'], {
      stdio: 'inherit',
    })
    scp(shared, remote('prototypes.tar'))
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
if ($LASTEXITCODE -ne 0) { throw "tar exited $LASTEXITCODE" }
tar -xf prototypes.tar
if ($LASTEXITCODE -ne 0) { throw "tar exited $LASTEXITCODE" }
Invoke-WebRequest -UseBasicParsing -Uri '${bun.url}' -OutFile bun.zip
$hash = (Get-FileHash bun.zip -Algorithm SHA256).Hash.ToLower()
if ($hash -ne '${bun.sha256}') { throw "Bun archive digest $hash" }
Expand-Archive bun.zip -DestinationPath bun
"bun ready"`),
    )
    const executables = selection.cells.map((cell) =>
      (
        powershell(
          `& '${work}\\game\\tests\\shaders\\windows\\setup.ps1' -Work '${work}' -Browser ${cell.browser} -Gpu ${cell.gpu}`,
        )
          .split('\n')
          .pop() ?? ''
      ).trim(),
    )
    writeFileSync(
      join(local, 'run.cmd'),
      batchScript({
        work,
        bunExe: `${work}\\bun\\bun-windows-x64\\bun.exe`,
        commit,
        dirty: !!dirty,
        selection,
        executables,
      }),
    )
    scp(join(local, 'run.cmd'), remote('run.cmd'))
    console.log(
      powershell(`$ErrorActionPreference = 'Stop'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c "${work}\\run.cmd"'
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName '${task}' -Action $action -Principal $principal | Out-Null
Start-ScheduledTask -TaskName '${task}'
"task started"`),
    )
    const deadline = Date.now() + selection.timeoutMinutes * 60000
    let finished = false
    while (Date.now() < deadline) {
      await new Promise((done) => setTimeout(done, 30000))
      const state = powershell(
        `if (Test-Path '${work}\\finished.txt') { 'finished' } else { Get-ChildItem '${work}' -Filter '*.log' | ForEach-Object { $_.Name + ' ' + $_.Length } }`,
      )
      console.log(new Date().toISOString().slice(11, 19), state.replaceAll('\n', ' | '))
      if (state.trim() === 'finished') {
        finished = true
        break
      }
    }
    const results = join(game, '.shader-reports', `windows-${stamp}`)
    mkdirSync(results, { recursive: true })
    // Retrieve what exists; anything missing is reported below rather than aborting cleanup.
    const fetch = (path: string, recursive = false) => {
      try {
        scp(remote(path), results, recursive)
      } catch {
        console.error(`Could not retrieve ${path}`)
      }
    }
    fetch('reports', true)
    fetch('install.log')
    for (const cell of selection.cells) fetch(`${cell.label}.log`)
    const cells: CellOutcome[] = selection.cells.map((cell) => {
      const report = join(results, 'reports', cell.label, 'matrix.json')
      return {
        label: cell.label,
        browser: cell.browser,
        gpu: cell.gpu,
        status: readStatus(remoteText(`${work}\\${cell.label}.status`)),
        report: existsSync(report) ? readFileSync(report, 'utf8') : null,
      }
    })
    problems.push(
      ...windowsRunProblems({
        finished,
        install: readStatus(remoteText(`${work}\\install.status`)),
        suites: selection.suites,
        presets: selection.presets,
        sessions: selection.sessions,
        cells,
      }),
    )
    console.log(`Reports in ${results}`)
  } catch (error) {
    problems.push(`run aborted: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    rmSync(local, { recursive: true, force: true })
    if (!values.keep) {
      try {
        const cleanup = readFileSync(join(import.meta.dirname, 'windows', 'cleanup.ps1'), 'utf8')
        const text = powershell(`& {\n${cleanup}\n} -Work '${work}' -Task '${task}'`)
        console.log('Cleanup', text)
        const line = text.split('\n').find((l) => l.trim().startsWith('{')) ?? ''
        const state: unknown = line ? JSON.parse(line) : null
        const field = (name: string): unknown =>
          state && typeof state === 'object' ? Reflect.get(state, name) : undefined
        if (field('removed') !== true || field('taskRemoved') !== true || field('preferencesLeft') !== 0)
          problems.push(`cleanup incomplete: ${line || text}`)
      } catch (error) {
        problems.push(`cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  if (problems.length) {
    console.error(`Windows matrix FAILED:\n  ${problems.join('\n  ')}`)
    process.exitCode = 1
  } else console.log('Windows matrix passed')
}
