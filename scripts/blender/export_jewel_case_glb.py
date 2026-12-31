"""Blender 5.3: meter-scale, XY face, +Z front, Y-axis left hinge.

Run: blender --background --python scripts/blender/export_jewel_case_glb.py
Geometry is exported directly; OPTIX is only relevant for Cycles rendering,
not glTF mesh export. The acceptance renderer is Chromium WebGL2.
"""
import bpy
import math
from pathlib import Path

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
OUT = Path(__file__).resolve().parents[2] / 'web-stage/src/assets/jewel_case.glb'
OUT.parent.mkdir(parents=True, exist_ok=True)


class Mesh:
    def __init__(self):
        self.v, self.f = [], []

    def face(self, points):
        n = len(self.v)
        self.v.extend(points)
        self.f.append(tuple(range(n, n + len(points))))

    def box(self, x, y, z, w, h, d):
        a, b, c = w / 2, h / 2, d / 2
        p = [(x+sx*a, y+sy*b, z+sz*c) for sx, sy, sz in
             [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
              (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        for indices in [(0,3,2,1),(4,5,6,7),(0,1,5,4),
                        (1,2,6,5),(2,3,7,6),(3,0,4,7)]:
            self.face([p[i] for i in indices])

    def ring(self, x, y, inner, outer, z, d, steps=96, start=0, end=math.tau):
        for i in range(steps):
            a, b = start+(end-start)*i/steps, start+(end-start)*(i+1)/steps
            def p(r, t, depth):
                return (x+r*math.cos(t), y+r*math.sin(t), depth)
            self.face([p(inner,a,z+d), p(outer,a,z+d), p(outer,b,z+d), p(inner,b,z+d)])
            self.face([p(inner,b,z), p(outer,b,z), p(outer,a,z), p(inner,a,z)])
            self.face([p(outer,a,z), p(outer,b,z), p(outer,b,z+d), p(outer,a,z+d)])
            self.face([p(inner,b,z), p(inner,a,z), p(inner,a,z+d), p(inner,b,z+d)])

    def object(self, name, bevel=0):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v, [], self.f)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        uv = mesh.uv_layers.new(name='SurfaceUV')
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                co = mesh.vertices[mesh.loops[li].vertex_index].co
                if name in ('DiscMesh', 'DiscInnerRing'):
                    # +Z 正面：U 沿 +X、V 沿 +Y；glTF 导出器转换 V，CanvasTexture.flipY 必须为 false。
                    u, v = (co.x-.006)/.120+.5, co.y/.120+.5
                elif name == 'SpineInsert':
                    u, v = (co.z+.0052)/.0104, co.y/.125+.5
                    if abs(poly.normal.z) > .5:
                        u = (co.x+.070)/.010
                else:
                    u, v = (co.x+.055)/.124, co.y/.124+.5
                uv.data[li].uv = (u, v)
        if bevel:
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            mod = obj.modifiers.new('Molded edge chamfer', 'BEVEL')
            mod.width, mod.segments = bevel, 1
            bpy.ops.object.modifier_apply(modifier=mod.name)
            obj.select_set(False)
        return obj


tray = Mesh()
tray.box(0, 0, -.0048, .142, .125, .0008)
for y in [-.0615, .0615]:
    tray.box(0, y, -.0009, .142, .002, .0070)
for x in [-.070, .070]:
    tray.box(x, 0, -.0009, .002, .121, .0070)
# Circular recessed pocket: square-to-circle shoulder, with a lowered floor.
for i in range(96):
    a, b = math.tau*i/96, math.tau*(i+1)/96
    def corner(t):
        dx, dy = math.cos(t), math.sin(t)
        r = min((.063 if dx >= 0 else .061)/max(abs(dx), 1e-8), .0605/max(abs(dy), 1e-8))
        return (.006+r*dx, r*dy, -.0024)
    tray.face([(.006+.0607*math.cos(a), .0607*math.sin(a), -.0024),
               corner(a), corner(b),
               (.006+.0607*math.cos(b), .0607*math.sin(b), -.0024)])
tray.ring(.006, 0, .0607, .0613, -.0044, .002, 96)
for i in range(64):
    tray.box(-.064, -.057+i*.0018, -.0005, .010, .00045, .0054)
for x in [-.049, .060]:
    for y in [-.051, .051]:
        for r in [.0060, .0068, .0076]:
            tray.ring(x, y, r, r+.00032, -.0023, .00045, 10, .1, math.pi-.1)
tray.object('CaseTray')

lid = Mesh()
# Optical pane with true thickness and beveled perimeter.
lid.box(.005, 0, .00465, .132, .123, .0011)
for y in [-.0617, .0617]:
    lid.box(.005, y, .0029, .132, .0016, .0046)
lid.box(.0702, 0, .0029, .0016, .121, .0046)
lid.box(-.0606, 0, .0029, .0012, .121, .0046)
for y in [-.040, .040]:
    lid.box(-.065, y, .0025, .012, .006, .003)
for x in [-.048, .052]:
    for y in [-.058, .058]:
        lid.box(x, y, .0028, .009, .004, .0008)
lid_obj = lid.object('CaseLid', .00022)
pivot = bpy.data.objects.new('CaseLidPivot', None)
bpy.context.collection.objects.link(pivot)
pivot.location = (-.070, 0, .0024)
lid_obj.parent = pivot
lid_obj.location = (.070, 0, -.0024)

spine = Mesh()
spine.box(-.0642, 0, .0025, .0100, .120, .00016)
spine.box(-.0701, 0, -.0002, .00015, .120, .0088)
spine.object('SpineInsert')

book = Mesh()
book.box(.005, 0, .00388, .119, .119, .0003)
book_obj = book.object('FrontBooklet')
book_obj.parent = pivot
book_obj.location = (.070, 0, -.0024)

disc = Mesh()
disc.ring(.006, 0, .0205, .060, -.0015, .0012, 128)
disc_obj = disc.object('DiscMesh')
inner = Mesh()
inner.ring(.006, 0, .0075, .0205, -.0015, .0012, 96)
inner.object('DiscInnerRing')
hub = Mesh()
hub.ring(.006, 0, .0049, .0063, -.0044, .0034, 48)
for i in range(12):
    a = math.tau*i/12
    hub.ring(.006, 0, .0060, .0078, -.003, .0039, 2, a+.04, a+.36)
hub.object('CenterHub')

scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
scene['dimensions_m'] = [0.142, 0.125, 0.0104]
scene['disc_diameter_m'] = .120
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB',
    export_yup=False, export_apply=True, export_materials='NONE',
    export_cameras=False, export_lights=False, export_animations=False,
    export_normals=True, export_texcoords=True)
triangles = sum(len(p.vertices)-2 for o in scene.objects if o.type == 'MESH' for p in o.data.polygons)
print(f'JEWEL_CASE {OUT.stat().st_size} bytes, {triangles} triangles')
