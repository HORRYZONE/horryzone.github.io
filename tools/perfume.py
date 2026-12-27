"""Render the perfume turntable in clear glass with Blender's Python module.

    python3 perfume.py <bottle-2.blend> <out folder> [first] [last]

The blend file is only read. Frames come out see-through, so the hall shows in the glass.
"""
import math
import sys

import bpy
from mathutils import Vector

FRAMES, STEP = 81, 1.5  # 60 degrees each way
source, out = sys.argv[1:3]
first, last = (int(v) for v in (sys.argv[3:5] or (0, FRAMES - 1)))

bpy.ops.wm.open_mainfile(filepath=source, use_scripts=False)
scene = bpy.context.scene
link = scene.collection.objects.link
depsgraph = bpy.context.evaluated_depsgraph_get()


def glass(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    g, o = t.nodes.new('ShaderNodeBsdfGlass'), t.nodes.new('ShaderNodeOutputMaterial')
    g.inputs['Color'].default_value = (*color, 1)
    g.inputs['Roughness'].default_value = 0
    g.inputs['IOR'].default_value = 1.45
    t.links.new(g.outputs[0], o.inputs[0])
    return m


def light_card(name, loc, size, color, power):
    """A glowing sheet that lights the bottle but never shows itself."""
    w, h = size[0] / 2, size[1] / 2
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = .9
    p.inputs['Emission Color'].default_value = (*color, 1)
    p.inputs['Emission Strength'].default_value = power
    mesh.materials.append(m)
    o = bpy.data.objects.new(name, mesh)
    link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 1.6)) - Vector(loc)).to_track_quat('Z', 'Y').to_euler()
    o.visible_camera = False
    return o, p


# Copy the bottle onto a turntable and hide the original stage.
table = bpy.data.objects.new('turntable', None)
link(table)
parts = {}
for name in ('Bottle', 'Perfume', 'Cap', 'Sticker'):
    o = bpy.data.objects[name]
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph)
    parts[name] = copy = bpy.data.objects.new(f'{name} copy', mesh)
    link(copy)
    copy.matrix_world = o.matrix_world.copy()
    copy.parent = table
    o.hide_render = True
for o in scene.objects:
    if o.name.startswith('Back') or o.type == 'LIGHT':
        o.hide_render = True
parts['Bottle'].data.materials[0] = glass('clear', (1, 1, 1))
parts['Perfume'].data.materials[0] = glass('juice', (1, .64, .36))

light_card('left', (-4.2, -2.4, 2.2), (1, 5), (1, .96, .9), 7)
light_card('right', (4.4, -1.6, 2), (.7, 5), (.86, .8, 1), 7)
light_card('top', (0, -1, 6), (4, 2.5), (1, 1, 1), 3)
light_card('front', (-1.6, -7, 3.2), (1.6, 2.2), (1, .97, .92), 3)
light_card('edge left', (-2, 3, 1.5), (.35, 4), (.95, .9, 1), 3)
light_card('edge right', (2, 3, 1.5), (.35, 4), (.95, .9, 1), 3)
light_card('violet right', (3.6, 4.2, 1.8), (1.4, 5), (.55, .35, 1), 2.2)
light_card('violet left', (-3.6, 4.2, 1.8), (1.4, 5), (.55, .35, 1), 1.6)

# A soft glow the size of the liquid, turning with the bottle, so the liquid stays bright and the glass stays clear.
span = lambda name, axis: [f((parts[name].matrix_world @ v.co)[axis] for v in parts[name].data.vertices) for f in (min, max)]
x, z, back = span('Perfume', 0), span('Perfume', 2), span('Bottle', 1)[1]
glow, shade = light_card('glow', (sum(x) / 2, back + .03, sum(z) / 2), (x[1] - x[0], z[1] - z[0]), (1, .86, .74), 1.5)
glow.rotation_euler = (math.pi / 2, 0, 0)
glow.parent = table
shade.inputs['Base Color'].default_value = (0, 0, 0, 1)
uv = glow.data.uv_layers.new(name='UVMap')
for i, corner in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
    uv.data[i].uv = corner
tree = glow.data.materials[0].node_tree
coord, place, ball, fall = (tree.nodes.new(f'ShaderNode{n}') for n in ('TexCoord', 'Mapping', 'TexGradient', 'MapRange'))
place.inputs['Location'].default_value = (-.8, -.8, 0)
place.inputs['Scale'].default_value = (1.6, 1.6, 1)
ball.gradient_type = 'SPHERICAL'
fall.interpolation_type = 'SMOOTHSTEP'
for key, value in (('From Max', .8), ('To Min', .3), ('To Max', 1.2)):
    fall.inputs[key].default_value = value
tree.links.new(coord.outputs['UV'], place.inputs['Vector'])
tree.links.new(place.outputs[0], ball.inputs[0])
tree.links.new(ball.outputs[1], fall.inputs['Value'])
tree.links.new(fall.outputs['Result'], shade.inputs['Emission Strength'])

world = scene.world.node_tree
sky = world.nodes['Background'].inputs
for l in list(sky['Color'].links):
    world.links.remove(l)
sky['Color'].default_value = (.42, .33, .62, 1)
sky['Strength'].default_value = .26

lens = bpy.data.cameras.new('turntable camera')
camera = bpy.data.objects.new('turntable camera', lens)
link(camera)
scene.camera = camera
lens.lens, lens.sensor_fit, lens.sensor_height = 85, 'VERTICAL', 36
camera.location = (0, -8.2, 2.11)
camera.rotation_euler = (Vector((0, 0, 1.76)) - camera.location).to_track_quat('-Z', 'Y').to_euler()

r, c = scene.render, scene.cycles
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y, r.resolution_percentage = 448, 616, 100
r.film_transparent = c.film_transparent_glass = True
r.use_compositing = r.use_sequencer = False
r.use_persistent_data = True
r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = 'CPU', 48, True, .03
c.max_bounces, c.transmission_bounces, c.transparent_max_bounces = 14, 12, 12
c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'

for i in range(first, last + 1):
    table.rotation_euler.z = math.radians((i - (FRAMES - 1) / 2) * STEP)
    r.filepath = f'{out}/{i:03d}.png'
    bpy.ops.render.render(write_still=True)
