declare module 'playcanvas/scripts/esm/planar-renderer.mjs' {
  import { type Entity, type Mat4, Script, type Texture, type Vec3 } from 'playcanvas'
  export class PlanarRenderer extends Script {
    sceneCameraEntity: Entity
    planePoint: Vec3
    planeNormal: Vec3
    scale: number
    hdr: boolean
    readonly viewProjectionMatrix: Mat4
    frameUpdate(): Texture | null
  }
}
