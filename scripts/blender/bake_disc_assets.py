"""blender -b --factory-startup -P scripts/blender/bake_disc_assets.py
Run python scripts/blender/bake_disc_assets.py afterwards for indexed PNGs.
"""
from pathlib import Path
import math
import random
import sys

out = Path(__file__).resolve().parents[2] / 'src/assets/disc'
names = ['jewel_tray_dark', 'jewel_tray_light', 'jewel_hub',
         'jewel_lid_overlay', 'jewel_lid_inner_open', 'disc_unarchived_ring']

if 'bpy' not in sys.modules:
    from PIL import Image, ImageDraw, ImageFilter
    import numpy as np
    total = 0
    for i, name in enumerate(names):
        path = out / (name + '.png')
        im = Image.open(path).convert('RGBA')
        if i in (3, 4):
            random.seed(i)
            film = Image.new('RGBA', im.size)
            draw = ImageDraw.Draw(film)
            for _ in range(90 if i == 3 else 380):
                x,y = random.randrange(45,720),random.randrange(48,628)
                draw.line((x,y,x+random.randrange(-9,10),y+random.randrange(-8,9)),
                          fill=(224,231,240,random.randrange(3,21)))
            im = Image.alpha_composite(im,film)
            band = Image.new('L', im.size)
            ImageDraw.Draw(band).polygon([(42,320),(315,42),(435,42),(42,440)],26 if i==3 else 10)
            sheen = Image.new('RGBA',im.size,'white')
            sheen.putalpha(band.filter(ImageFilter.GaussianBlur(6)))
            im = Image.alpha_composite(im,sheen)
        a = np.array(im)
        if i == 1:
            flat = (a[:,:,3]>0) & (a[:,:,3]<165)
            a[flat,:3] = [248,247,244]
            a[flat,3] = 80
        if i in (0,4):
            y,x = np.ogrid[:676,:768]
            field = (abs(x-384)<342) & (abs(y-338)<298)
            if i == 0:
                field &= (x>115) & (abs(np.hypot(x-423,y-338)-302)>6)
                field &= abs(np.hypot(abs(x-423)-221,abs(y-338)-221)-48)>7
            a[field,:3] = np.minimum(a[field,:3],60 if i==0 else 37)
        a[a[:,:,3]<3] = 0
        im = Image.fromarray(a).quantize(256,method=Image.Quantize.FASTOCTREE)
        im.save(path,optimize=True)
        alpha = np.array(Image.open(path).convert('RGBA'))[:,:,3]
        assert not (alpha[[0,-1]].any() or alpha[:,[0,-1]].any())
        total += path.stat().st_size
        print(name, path.stat().st_size, alpha.max(), alpha[338,423])
    print(total)
    sys.exit()

import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == 'OPTIX'
    print(device.name,device.use)
scene.cycles.device = 'GPU'
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = 768,676
scene.render.resolution_percentage = 100
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.world = bpy.data.worlds.new('Softbox')
scene.world.color = (.24,.25,.27)
bpy.ops.object.camera_add(location=(0,0,900))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 768
scene.camera.data.clip_end = 2000
for x,y,z,w,h,p in [(-460,200,320,62,830,8500000),(405,180,190,35,720,6500000),
                    (40,-460,400,740,80,4800000)]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    lamp = bpy.context.object
    lamp.rotation_euler = (-lamp.location).to_track_quat('-Z','Y').to_euler()
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size, lamp.data.size_y, lamp.data.energy = w,h,p

def resin(name, color, alpha, metal=0, transmission=.32):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    s = m.node_tree.nodes.get('Principled BSDF').inputs
    s['Base Color'].default_value = (*color,1)
    s['IOR'].default_value = 1.59
    s['Transmission Weight'].default_value = transmission
    s['Roughness'].default_value = .14
    s['Metallic'].default_value = metal
    s['Coat Weight'].default_value = .52
    s['Alpha'].default_value = alpha
    return m

edge = resin('Crystal',(.71,.76,.8),.72)
silver = resin('Aluminium',(.82,.84,.86),1, .91,0)
smoke = resin('Graphite',(.012,.014,.018),.86,.14,.08)
ice = resin('Ice',(.94,.94,.92),.34,0,.05)
lining = resin('Tint',(.006,.007,.009),.47,0,.06)

def finish(mat,bevel=0):
    obj = bpy.context.object
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Polished','BEVEL')
        mod.width,mod.segments = bevel,5
        obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    return obj

def box(x,y,z,w,h,d,m,b=1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    bpy.context.object.dimensions = w,h,d
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(m,b)

def ring(r,t,z,m,x=39,y=0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,
        major_segments=192 if r>90 else 72,minor_segments=12,location=(x,y,z))
    finish(m)
    bpy.ops.object.shade_smooth()

def frame(inset,t,m):
    a,b = 357-inset,314-inset
    for sign in [-1,1]:
        box(sign*a,0,9,t,2*b-8,10,m,t*.45)
        box(0,sign*b,9,2*a-8,t,10,m,t*.45)
        for side in [-1,1]:
            box(sign*(a-3),side*(b-3),9,t,10,10,m,t*.45).rotation_euler.z = sign*side*math.pi/4

# 独立侧壁烘焙不改已有六张素材，几何厚度由客户端 142:125:10.4 的实体网格承担。
scene.render.resolution_y = 96
box(0, 0, 0, 714, 52, 10, edge, 3)
for y in (-22, 22):
    box(0, y, 7, 710, 2, 4, silver, .8)
for x in range(-342, 343, 9):
    box(x, 0, 6, 1.2, 42, 3, edge, .4)
scene.render.filepath = str(out / 'jewel_sidewall.png')
bpy.ops.render.render(write_still=True)
for o in list(scene.objects):
    if o.type == 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)
scene.render.resolution_y = 676
if '--sidewall-only' in sys.argv:
    sys.exit()

for i,name in enumerate(names):
    if i < 2:
        base = smoke if i==0 else ice
        slab = box(0,0,0,714,628,16,base,7)
        bpy.ops.mesh.primitive_cylinder_add(vertices=256,radius=301,depth=14,location=(39,0,10))
        tool = bpy.context.object
        tool.hide_render = True
        cut = slab.modifiers.new('120 mm','BOOLEAN')
        cut.object,cut.operation = tool,'DIFFERENCE'
        frame(2,5,edge)
        frame(8,2,silver)
        for r,t in [(299,2),(303,1),(306,.65)]:
            ring(r,t,8,edge)
        for side in [-1,1]:
            for end in [-1,1]:
                x,y = 39+side*221,end*221
                for r,t,m in [(52,4,base),(48,2,edge),(44,1,silver)]:
                    ring(r,t,9,m,x,y)
                box(39+side*197,end*309,13,42,8,7,edge,3)
            box(-316,side*284,13,72,28,11,edge,4)
        for y in range(-266,267,5):
            box(-316,y,10,68,2,4,edge)
        box(-278,0,10,4,622,9,silver)
    elif i==2:
        for r,t,m in [(88,3,silver),(84,2,edge),(71,10,lining),(59,4,edge),
                      (47,5,smoke),(39,2,silver),(24,2,edge)]:
            ring(r,t,9,m)
        for k in range(12):
            a = math.tau*k/12
            for radius,w,h,z,m in [(31,22,10,12,edge),(23,9,9,18,silver)]:
                box(39+radius*math.cos(a),radius*math.sin(a),z,w,h,10,m,3).rotation_euler.z=a
    elif i<5:
        if i==4:
            box(0,0,0,710,624,9,lining,4)
        frame(2,4,edge)
        frame(8,2,edge if i==3 else smoke)
        for sign in [-1,1]:
            for x in [-210,210]:
                box(x,sign*300,9,39,18,7,edge,3)
                box(x,sign*292,12,34,3,6,silver)
            box(-350,sign*249,10,15,63,12,edge,5)
    else:
        for r,t,m in [(296,2,edge),(292,2,silver),(287,3,edge),(282,1,silver),(279,.7,edge),
                      (88,2,silver),(83,3,edge),(40,3,edge)]:
            ring(r,t,8,m)
    scene.render.filepath = str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    for o in list(scene.objects):
        if o.type=='MESH':
            bpy.data.objects.remove(o,do_unlink=True)

