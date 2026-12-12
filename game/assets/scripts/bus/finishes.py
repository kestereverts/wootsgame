"""Close-range Cycles finishes. Keep the GLB's paint attribute as the base colour."""

from parts import paint, pane, screen, rubber, seat, metal, trim, cloth


class Finish:
    def __init__(self, mat):
        self.nodes = mat.node_tree.nodes
        self.links = mat.node_tree.links
        self.surface = self.nodes.get("Principled BSDF")
        self.rows = {}
        self.xyz = self.node("TexCoord", -6).outputs["Object"]

    def node(self, kind, column):
        n = self.nodes.new("ShaderNode" + kind)
        n.location = (column * 245 - 150, self.rows.get(column, -620))
        self.rows[column] = n.location.y - 385
        return n

    def link(self, value, socket):
        if hasattr(value, "node"):
            self.links.new(value, socket)
        else:
            socket.default_value = value

    def noise(self, scale, detail=2, coord=None):
        n = self.node("TexNoise", -5)
        self.link(self.xyz if coord is None else coord, n.inputs[0])
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        return n.outputs[0]

    def channel(self, axis):
        sep = self.node("SeparateXYZ", -5)
        self.link(self.xyz, sep.inputs[0])
        return sep.outputs[axis]

    def math(self, kind, a, b, column=-3):
        n = self.node("Math", column)
        n.operation = kind
        self.link(a, n.inputs[0])
        self.link(b, n.inputs[1])
        return n.outputs[0]

    def ramp(self, a, low, high, column=-4, levels=(0, 1)):
        n = self.node("MapRange", column)
        self.link(a, n.inputs[0])
        for i, v in enumerate((*levels, low, high)):
            n.inputs[1 + i].default_value = v
        return n.outputs[0]

    def socket(self, key, value):
        self.link(value, self.surface.inputs[key])

    def bump(self, height, strength, distance):
        n = self.node("Bump", -1)
        n.inputs["Strength"].default_value = strength
        n.inputs["Distance"].default_value = distance
        self.link(height, n.inputs["Height"])
        self.socket("Normal", n.outputs[0])

    def tint(self, fac, a, b):
        n = self.node("MixRGB", -1)
        self.link(fac, n.inputs[0])
        self.link(a, n.inputs[1])
        self.link(b, n.inputs[2])
        self.socket("Base Color", n.outputs[0])


def finish():
    f = Finish(paint)
    dirt = f.noise(34, 5)
    patch = f.noise(4.5, 4)
    grime = f.math("ADD", f.ramp(f.channel("Z"), 0.76, 0, levels=(0.21, 0.646)), f.ramp(patch, -0.38, 0.22))
    grime = f.math("MULTIPLY", grime, f.ramp(dirt, 0, 0.51, levels=(0.397, 0.646)), -2)
    f.tint(grime, f.nodes.get("Color Attribute").outputs[0], (0.069, 0.048, 0.029, 1))
    f.socket("Roughness", f.math("ADD", f.ramp(patch, 0.115, 0.248), grime, -1))
    f.bump(f.noise(2.37, 2), 0.15, 0.0032)
    for mat, base in ((pane, 0.055), (screen, 0.041)):
        f = Finish(mat)
        f.socket("Roughness", f.ramp(f.noise(6.7, 3), base - 0.026, base + 0.048))
        f.bump(f.noise(1.7, 2), 0.17, 0.003)
    for mat, a, b in (
        (metal, 0.21, 0.4),
        (seat, 0.60, 0.94),
        (trim, 0.318, 0.53),
        (rubber, 0.52, 0.71),
        (cloth, 0.35, 0.64),
    ):
        f = Finish(mat)
        f.socket("Roughness", f.ramp(f.noise(31, 4), a, b))
