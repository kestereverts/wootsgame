import { createServer } from 'node:http'
import { runService } from './api.ts'

const runs = runService()
const server = createServer(runs.request)
server.requestTimeout = 20000
server.on('close', runs.close)
server.listen(Number(process.env.PORT ?? 5185), process.env.HOST ?? '127.0.0.1')
