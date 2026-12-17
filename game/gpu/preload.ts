// Bun preload for the GPU generator only. The game build never loads TypeGPU.
import { plugin } from 'bun'
import typegpu from 'unplugin-typegpu/bun'

await plugin(typegpu({ include: /[\\/]gpu[\\/][\w-]+\.ts$/ }))
