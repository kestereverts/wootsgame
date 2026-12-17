// Pinned offline shader compilers. The pins follow the browsers that ship the game:
// Naga at the wgpu revision vendored by Firefox 162.0.1, Tint at Chrome 159's Dawn branch.
//   bun tests/shaders/toolchain.ts status
//   bun tests/shaders/toolchain.ts install [naga] [tint] [spirv-val] [dxc]
// Tools build into SHADER_TOOLS_DIR (default ~/.cache/wootsgame/shader-tools) without
// changing system compilers. Naga needs Rust 1.95, which is installed into the same
// directory through rustup when the default toolchain is older.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'

export const pins = {
  naga: {
    repository: 'https://github.com/gfx-rs/wgpu',
    revision: '4fe54b0207a2ec7e0d65af900b1218b3c1529699',
    version: '30.0.0',
    rust: '1.95.0',
    browser: 'Firefox 162.0.1 (gfx/wgpu_bindings)',
  },
  tint: {
    repository: 'https://dawn.googlesource.com/dawn',
    branch: 'chromium/8154',
    revision: '0538bada48babf48af3401c0a34706536fd46a3d',
    browser: 'Chrome 159.0.8154',
  },
  dxc: {
    repository: 'https://github.com/microsoft/DirectXShaderCompiler',
    tag: 'v1.9.2609',
    revision: '01b62ad47db7dee3dd33f90e7339cf9e860b3f93',
    linux: {
      url: 'https://github.com/microsoft/DirectXShaderCompiler/releases/download/v1.9.2609/linux_dxc_2026_09_28.x86_x64.tar.gz',
      sha256: '96faadc7f5c282d2ffda49804beb4c3ee38127bc252b723234e3c5cdf7aa39a1',
    },
    windows: {
      url: 'https://github.com/microsoft/DirectXShaderCompiler/releases/download/v1.9.2609/dxc_2026_09_29.zip',
      sha256: 'ad31b1fc8443175d204f77a611fdb3ef2ec42759bdc2f1167368de24a4a7e7f1',
    },
  },
} as const

export type ToolName = 'naga' | 'tint' | 'dxc' | 'spirv-val' | 'metal'
export const toolNames: ToolName[] = ['naga', 'tint', 'dxc', 'spirv-val', 'metal']

export interface Tool {
  name: ToolName
  command: string[]
  version: string
}

export interface Unavailable {
  name: ToolName
  reason: string
}

export const toolsDir = process.env.SHADER_TOOLS_DIR ?? join(homedir(), '.cache/wootsgame/shader-tools')
const exe = platform() === 'win32' ? '.exe' : ''
const short = (revision: string) => revision.slice(0, 8)

const installed = {
  naga: join(toolsDir, `naga-${short(pins.naga.revision)}`, 'bin', `naga${exe}`),
  tint: join(toolsDir, `tint-${short(pins.tint.revision)}`, `tint${exe}`),
  'spirv-val': join(toolsDir, `tint-${short(pins.tint.revision)}`, `spirv-val${exe}`),
  dxc: join(toolsDir, `dxc-${pins.dxc.tag}`, 'bin', `dxc${exe}`),
}
const overrides: Record<Exclude<ToolName, 'metal'>, string | undefined> = {
  naga: process.env.NAGA,
  tint: process.env.TINT,
  dxc: process.env.DXC,
  'spirv-val': process.env.SPIRV_VAL,
}

function stamp(path: string) {
  const file = join(path, '..', 'PIN')
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
}

function run(command: string[]) {
  const [file, ...args] = command
  if (!file) throw new Error('Empty command')
  const result = spawnSync(file, args, { encoding: 'utf8' })
  return { ok: result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() }
}

export function resolveTool(name: ToolName): Tool | Unavailable {
  if (name === 'metal') {
    if (platform() !== 'darwin') return { name, reason: 'Metal compiles only on macOS' }
    const probe = run(['xcrun', '-sdk', 'macosx', 'metal', '--version'])
    if (!probe.ok) return { name, reason: probe.output.split('\n')[0] ?? 'xcrun metal failed' }
    return { name, command: ['xcrun', '-sdk', 'macosx', 'metal'], version: probe.output.split('\n')[0] ?? '' }
  }
  const override = overrides[name]
  const path = override ?? installed[name]
  if (!existsSync(path))
    return { name, reason: `${path} missing. Run bun tests/shaders/toolchain.ts install ${name}` }
  const expected =
    name === 'naga' ? pins.naga.revision : name === 'dxc' ? pins.dxc.revision : pins.tint.revision
  const pin = stamp(path)
  if (!override && pin !== expected) return { name, reason: `${path} was not built from ${expected}` }
  const version =
    name === 'naga'
      ? run([path, '--version']).output
      : name === 'dxc'
        ? run([path, '--version']).output
        : name === 'spirv-val'
          ? (run([path, '--version']).output.split('\n')[0] ?? '')
          : ''
  return {
    name,
    command: [path],
    version: `${version} ${override ? '(override)' : `@ ${short(pin)}`}`.trim(),
  }
}

export function isTool(tool: Tool | Unavailable): tool is Tool {
  return 'command' in tool
}

function sh(command: string, cwd = toolsDir, env: Record<string, string> = {}) {
  console.log(`$ ${command}`)
  execFileSync('sh', ['-c', command], { cwd, stdio: 'inherit', env: { ...process.env, ...env } })
}

function sha256(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function writePin(binary: string, revision: string) {
  writeFileSync(join(binary, '..', 'PIN'), `${revision}\n`)
}

function cmakeTools() {
  // CMake and Ninja come from a private virtual environment, not the system.
  const venv = join(toolsDir, 'py')
  const bin = join(venv, platform() === 'win32' ? 'Scripts' : 'bin')
  if (!existsSync(join(bin, `cmake${exe}`))) {
    sh(`python3 -m venv "${venv}"`)
    sh(`"${join(bin, 'pip')}" install -q cmake==4.5.1 ninja==1.13.2`)
  }
  return { PATH: `${bin}${platform() === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}` }
}

function installNaga() {
  const rustupHome = join(toolsDir, 'rustup')
  const env = { RUSTUP_HOME: rustupHome }
  sh(`rustup toolchain install ${pins.naga.rust} --profile minimal`, toolsDir, env)
  const toolchain = execFileSync('rustup', ['which', '--toolchain', pins.naga.rust, 'cargo'], {
    env: { ...process.env, ...env },
  })
    .toString()
    .trim()
  sh(
    `"${toolchain}" install --locked --git ${pins.naga.repository} --rev ${pins.naga.revision} naga-cli --root "${join(installed.naga, '../..')}"`,
    toolsDir,
    { ...env, PATH: `${join(toolchain, '..')}:${process.env.PATH ?? ''}` },
  )
  writePin(installed.naga, pins.naga.revision)
}

function installTint() {
  const env = cmakeTools()
  const src = join(toolsDir, `dawn-${short(pins.tint.revision)}`)
  const build = `${src}-build`
  if (!existsSync(src)) {
    sh(`git clone --depth 1 --branch ${pins.tint.branch} ${pins.tint.repository} "${src}"`)
    const head = execFileSync('git', ['-C', src, 'rev-parse', 'HEAD']).toString().trim()
    if (head !== pins.tint.revision) throw new Error(`${pins.tint.branch} moved to ${head}`)
    sh('python3 tools/fetch_dawn_dependencies.py', src)
  }
  sh(
    `cmake -S . -B "${build}" -G Ninja -DCMAKE_BUILD_TYPE=Release -DTINT_BUILD_CMD_TOOLS=ON -DTINT_BUILD_TESTS=OFF ` +
      '-DDAWN_BUILD_SAMPLES=OFF -DDAWN_BUILD_TESTS=OFF -DTINT_BUILD_SPV_READER=ON -DTINT_BUILD_SPV_WRITER=ON ' +
      '-DTINT_BUILD_HLSL_WRITER=ON -DTINT_BUILD_MSL_WRITER=ON -DTINT_BUILD_GLSL_WRITER=OFF -DDAWN_USE_GLFW=OFF ' +
      '-DDAWN_ENABLE_OPENGLES=OFF -DDAWN_ENABLE_DESKTOP_GL=OFF -DDAWN_ENABLE_VULKAN=OFF -DDAWN_ENABLE_METAL=OFF ' +
      '-DDAWN_ENABLE_D3D11=OFF -DDAWN_ENABLE_D3D12=OFF -DDAWN_ENABLE_NULL=OFF -DTINT_BUILD_IR_BINARY=OFF',
    src,
    env,
  )
  sh(`cmake --build "${build}" --target tint`, src, env)
  const spirv = `${src}-spirv-tools`
  sh(
    `cmake -S third_party/spirv-tools/src -B "${spirv}" -G Ninja -DCMAKE_BUILD_TYPE=Release ` +
      '-DSPIRV-Headers_SOURCE_DIR="$PWD/third_party/spirv-headers/src" -DSPIRV_SKIP_TESTS=ON -DSPIRV_WERROR=OFF',
    src,
    env,
  )
  sh(`cmake --build "${spirv}" --target spirv-val`, src, env)
  mkdirSync(join(installed.tint, '..'), { recursive: true })
  copyFileSync(join(build, `tint${exe}`), installed.tint)
  copyFileSync(join(spirv, 'tools', `spirv-val${exe}`), installed['spirv-val'])
  writePin(installed.tint, pins.tint.revision)
}

function installDxc() {
  const root = join(installed.dxc, '../..')
  if (platform() === 'linux' || platform() === 'win32') {
    const release = platform() === 'linux' ? pins.dxc.linux : pins.dxc.windows
    const archive = join(toolsDir, release.url.split('/').pop() ?? 'dxc-archive')
    if (!existsSync(archive)) sh(`curl -fsSL -o "${archive}" "${release.url}"`)
    const digest = sha256(archive)
    if (digest !== release.sha256)
      throw new Error(`DXC archive digest ${digest} does not match ${release.sha256}`)
    console.log(`DXC archive sha256 ${digest}`)
    mkdirSync(root, { recursive: true })
    if (platform() === 'linux') sh(`tar -xzf "${archive}" -C "${root}"`)
    else sh(`tar -xf "${archive}" -C "${root}"`)
    if (platform() === 'win32' && !existsSync(installed.dxc))
      copyFileSync(join(root, 'bin', 'x64', 'dxc.exe'), installed.dxc)
  } else {
    // No macOS release exists. Build the same tag from source.
    const env = cmakeTools()
    const src = join(toolsDir, `dxc-${pins.dxc.tag}-src`)
    const build = `${src}-build`
    if (!existsSync(src))
      sh(
        `git clone --depth 1 --branch ${pins.dxc.tag} --recurse-submodules --shallow-submodules ${pins.dxc.repository} "${src}"`,
      )
    sh(
      `cmake -S . -B "${build}" -G Ninja -C cmake/caches/PredefinedParams.cmake -DCMAKE_BUILD_TYPE=Release ` +
        '-DHLSL_INCLUDE_TESTS=OFF -DLLVM_INCLUDE_TESTS=OFF -DCLANG_INCLUDE_TESTS=OFF -DSPIRV_BUILD_TESTS=OFF ' +
        '-DENABLE_SPIRV_CODEGEN=OFF',
      src,
      env,
    )
    sh(`cmake --build "${build}" --target dxc`, src, env)
    mkdirSync(join(root, 'bin'), { recursive: true })
    mkdirSync(join(root, 'lib'), { recursive: true })
    copyFileSync(join(build, 'bin', 'dxc'), installed.dxc)
    copyFileSync(join(build, 'lib', 'libdxcompiler.dylib'), join(root, 'lib', 'libdxcompiler.dylib'))
  }
  writePin(installed.dxc, pins.dxc.revision)
}

if (import.meta.main) {
  const [command = 'status', ...names] = process.argv.slice(2)
  mkdirSync(toolsDir, { recursive: true })
  if (command === 'install') {
    const wanted = names.length ? names : ['naga', 'tint', 'dxc']
    for (const name of wanted) {
      if (name === 'naga') installNaga()
      else if (name === 'tint' || name === 'spirv-val') installTint()
      else if (name === 'dxc') installDxc()
      else throw new Error(`Unknown tool ${name}`)
    }
  } else if (command !== 'status') throw new Error(`Unknown command ${command}`)
  let missing = 0
  for (const name of toolNames) {
    const tool = resolveTool(name)
    if (isTool(tool)) console.log(`${name.padEnd(10)} ${tool.version}  ${tool.command.join(' ')}`)
    else {
      missing++
      console.log(`${name.padEnd(10)} UNAVAILABLE  ${tool.reason}`)
    }
  }
  console.log(`Tools directory ${toolsDir}`)
  if (command === 'install' && missing) process.exitCode = 1
}
