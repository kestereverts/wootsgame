import type { Rider } from './footprints.ts'
import { standingPost } from './rider-steps.ts'

export type Luggage = 'apron' | 'satchel' | 'coffee' | 'bag' | 'book' | 'none'
type Cut = 'mac' | 'work' | 'jumper' | 'hood' | 'jacket' | 'cardigan'
type Hair = 'crop' | 'curls' | 'bob' | 'bun' | 'waves' | 'beanie' | 'flat' | 'toque' | 'braid'
type Outfit = [
  Cut,
  Hair,
  Luggage,
  coat: number,
  trim: number,
  trousers: number,
  complexion: number,
  hair: number,
]

const navy = 0x293d54,
  kaolin = 0xf5dfbe,
  moss = 0x456456,
  claret = 0x893640,
  umber = 0x794634,
  petrol = 0x215359,
  ochre = 0xd29044,
  tweed = 0x564f55,
  olive = 0x767242,
  indigo = 0x324561,
  ash = 0x423e42,
  linen = 0xd2c3ab,
  slate = 0x455360

const outfits: Outfit[] = [
  ['work', 'toque', 'apron', kaolin, claret, navy, 0xb76f4c, 0x34241f],
  ['jacket', 'bun', 'satchel', 0xc56943, 0xf1bb66, navy, 0xc6875b, 0x472f26],
  ['mac', 'waves', 'book', 0x31495d, ochre, 0x563440, 0xe7b18c, 0x311f25],
  ['work', 'toque', 'apron', claret, linen, navy, 0x8e573d, 0x39211d],
  ['jumper', 'crop', 'none', moss, kaolin, slate, 0xb17f58, 0x46342d],
  ['cardigan', 'bob', 'coffee', 0xd39b57, petrol, ash, 0xe2a684, 0x724326],
  ['work', 'toque', 'none', kaolin, claret, navy, 0xca8660, 0x302625],
  ['hood', 'curls', 'satchel', 0x838991, 0xd18c52, indigo, 0x83533c, 0x281e1b],
  ['mac', 'braid', 'bag', petrol, 0xb84a32, umber, 0xcf9467, 0x3c2a23],
  ['jacket', 'beanie', 'coffee', 0x82464f, 0xda8058, ash, 0xeac09c, 0x693e2f],
  ['cardigan', 'bun', 'book', 0xc6aa8a, 0x6a3e48, navy, 0xad6c48, 0x50342b],
  ['hood', 'flat', 'none', indigo, linen, slate, 0xc58157, 0x39221d],
  ['jacket', 'crop', 'satchel', 0x6a513b, 0x91a496, moss, 0xdeac86, 0x95928a],
  ['jumper', 'curls', 'none', 0x497475, ochre, navy, 0x8f5239, 0x30221c],
  ['mac', 'bob', 'coffee', 0x9a4935, 0xe1b178, ash, 0xe9b596, 0x8d573b],
  ['jumper', 'beanie', 'book', moss, 0xd2af79, indigo, 0xbb815c, 0x322622],
  ['jacket', 'waves', 'bag', olive, kaolin, ash, 0xcf9369, 0x33211b],
  ['cardigan', 'bun', 'none', 0x916155, 0xdca75f, slate, 0xebbc95, 0x59372a],
  ['hood', 'crop', 'none', 0x556378, 0xb75f44, navy, 0x884e32, 0x2d201d],
  ['jacket', 'braid', 'satchel', 0xb07c45, petrol, umber, 0xc5865b, 0x64452e],
  ['jumper', 'flat', 'none', 0x96433c, kaolin, navy, 0xc88059, 0x463021],
  ['mac', 'bun', 'book', slate, 0xbfb790, tweed, 0xe5b18c, 0xb99362],
  ['jacket', 'curls', 'satchel', 0x7f6856, 0xc2a077, indigo, 0x986047, 0x2f211e],
  ['jumper', 'beanie', 'none', 0x3c5860, claret, slate, 0xd89364, 0x763825],
  ['cardigan', 'waves', 'bag', 0x854555, ochre, navy, 0xbf7753, 0x352322],
  ['mac', 'crop', 'book', 0x405e60, 0xe8a04f, umber, 0x965c42, 0x3d2924],
  ['jacket', 'flat', 'coffee', 0xd19c56, navy, tweed, 0xe2ad83, 0x784735],
  ['jumper', 'braid', 'satchel', 0x485d4a, linen, navy, 0xc5855c, 0x2f221c],
  ['hood', 'bob', 'none', 0x59607c, 0xbb7549, ash, 0xedbe9f, 0x792f25],
  ['mac', 'curls', 'bag', 0xaa583d, petrol, slate, 0x965336, 0x321f19],
]

export function dress(r: Rider) {
  const id = (r.board === 0 ? 0 : r.board === 1 ? 8 : 24) + r.rank
  const outfit = outfits[id]
  if (!outfit) throw new Error('Unassigned passenger clothes')
  const [cut, hair, item, coat, trim, legs, skin, top] = outfit
  const post = standingPost(r)
  return {
    id,
    cut,
    hair,
    item,
    coat,
    trim,
    legs,
    skin,
    top,
    post,
    glasses: id % 6 === 0 || id === 3 || id === 9 || id === 19,
    beard: id === 4 || id === 12 || id === 15 || id === 22 || id === 26,
    height: id === 0 ? 1 : 0.91 + ((id * 7) % 13) * 0.011,
    build: id === 0 ? 1 : 0.851 + ((id * 5) % 11) * 0.017,
    balance: id === 0 ? 1 : 0.79 + ((id * 11) % 17) * 0.027,
    lead: id === 0 ? 0 : ((id * 7) % 9) - 4,
    phase: id * 2.347,
  }
}
export type Look = ReturnType<typeof dress>
