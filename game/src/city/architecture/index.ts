import type { District } from '../district.ts'
import type { Lettering } from '../lettering.ts'
import { courtyards } from './courts.ts'
import { market } from './market.ts'
import { roundhouse } from './rotonde.ts'
import { corner, treeWells } from './terrace.ts'
import { railwayYard } from './yard.ts'

export async function infill(city: District, signs: Lettering, next?: () => Promise<void>) {
  if (next) await next()
  courtyards(city)
  market(city, signs)
  if (next) await next()
  corner(city, signs)
  treeWells(city)
  if (next) await next()
  railwayYard(city, signs)
  roundhouse(city, signs)
}
