# Renders one hero object with Blender, headless. A starting point: edit the shape, material and light
# to fit the concept, or import a model (glTF/OBJ) instead of the primitive.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P blender_object.py -- \
#       --shape torus --material clay --color "#d96b40" --out hero.png [--turntable 96] [--gltf object.glb]
#
# --shape     torus | sphere | cube (rounded) | cylinder | text:WORD | import:/path/model.glb
# --material  clay (matte, soft) | glass (clear, refractive) | metal (brushed) | plastic (glossy)
# --color     hex base colour
# --out       PNG path (transparent background), or a folder for --turntable frames
# --turntable N  render N frames of a full turn into --out (then: ffmpeg -framerate 30 -i %04d.png ...)
# --gltf      also export the object for three.js
# --size      WIDTHxHEIGHT, default 1600x1200
import bpy, sys, math, argparse, os

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
p = argparse.ArgumentParser()
p.add_argument("--shape", default="torus"); p.add_argument("--material", default="clay")
p.add_argument("--color", default="#d96b40"); p.add_argument("--out", default="/tmp/hero.png")
p.add_argument("--turntable", type=int, default=0); p.add_argument("--gltf", default="")
p.add_argument("--size", default="1600x1200")
a = p.parse_args(argv)

def hex_rgba(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1,)  # sRGB to linear

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
if a.material == "glass":
    sc.render.engine = "CYCLES"; sc.cycles.samples = 128; sc.cycles.use_denoising = True  # real refraction (Cycles is an add-on, so it is set directly)
    sc.cycles.film_transparent_glass = True  # glass stays see-through in the PNG
w_, h_ = (int(x) for x in a.size.split("x"))
sc.render.resolution_x, sc.render.resolution_y = w_, h_
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
try:
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass

# The object
s = a.shape
if s == "torus":
    bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.42, major_segments=128, minor_segments=64)
elif s == "sphere":
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1.1, segments=96, ring_count=48)
elif s == "cylinder":
    bpy.ops.mesh.primitive_cylinder_add(radius=1.0, depth=0.35, vertices=128)  # a coin or disc
elif s == "cube":
    bpy.ops.mesh.primitive_cube_add(size=1.6); m = bpy.context.active_object.modifiers.new("bevel", "BEVEL")
    m.width = 0.22; m.segments = 12
elif s.startswith("text:"):
    bpy.ops.object.text_add(); t = bpy.context.active_object; t.data.body = s[5:]
    t.data.align_x = "CENTER"; t.data.align_y = "CENTER"; t.data.extrude = 0.18; t.data.bevel_depth = 0.04
    t.data.bevel_resolution = 6; t.rotation_euler = (math.radians(90), 0, 0)
elif s.startswith("import:"):
    path = s[7:]
    if path.endswith((".glb", ".gltf")): bpy.ops.import_scene.gltf(filepath=path)
    else: bpy.ops.wm.obj_import(filepath=path)
obj = bpy.context.active_object
if obj.type == "MESH":
    bpy.ops.object.shade_smooth()
if s in ("torus", "cylinder"):
    obj.rotation_euler = (math.radians(62), 0, math.radians(18))

# The material
mat = bpy.data.materials.new(a.material); mat.use_nodes = True
b = mat.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = hex_rgba(a.color)
if a.material == "clay":
    b.inputs["Roughness"].default_value = 0.7
    noise = mat.node_tree.nodes.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 180
    bump = mat.node_tree.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.08
    mat.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    mat.node_tree.links.new(bump.outputs["Normal"], b.inputs["Normal"])  # fine grain, like a handmade surface
elif a.material == "glass":
    b.inputs["Roughness"].default_value = 0.04; b.inputs["IOR"].default_value = 1.45
    b.inputs["Transmission Weight"].default_value = 1.0
elif a.material == "metal":
    b.inputs["Metallic"].default_value = 1.0; b.inputs["Roughness"].default_value = 0.28
elif a.material == "plastic":
    b.inputs["Roughness"].default_value = 0.18; b.inputs["Coat Weight"].default_value = 0.6
for o in [o for o in bpy.context.scene.objects if o.type in ("MESH", "FONT")]:
    o.data.materials.clear(); o.data.materials.append(mat)

# Camera, framed to the object's size
bpy.context.view_layer.update()
d = max(max(o.dimensions) for o in sc.objects if o.type in ("MESH", "FONT"))
bpy.ops.object.camera_add(location=(0, -(2.4 * d + 0.6), 0.25 * d + 0.3), rotation=(math.radians(80), 0, 0))
sc.camera = bpy.context.active_object; sc.camera.data.lens = 70

# Light: a big soft key, a fill and a rim, plus a dim world so shadows aren't black
for loc, energy, size in [((-3.5, -4, 4.5), 420, 4), ((4.5, -2.5, 1.5), 140, 3), ((0.5, 4.5, 3.5), 380, 2.5)]:
    bpy.ops.object.light_add(type="AREA", location=loc); L = bpy.context.active_object
    L.data.energy = energy; L.data.size = size
    L.rotation_euler = (math.atan2(math.hypot(loc[0], loc[1]), loc[2]), 0, math.atan2(loc[0], -loc[1]))
world = bpy.data.worlds.new("world"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[1].default_value = 0.35

if a.gltf:
    bpy.ops.object.select_all(action="DESELECT"); obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=a.gltf, use_selection=True, export_format="GLB")

if a.turntable:
    os.makedirs(a.out, exist_ok=True)
    base = obj.rotation_euler[2]
    for i in range(a.turntable):
        obj.rotation_euler[2] = base + 2 * math.pi * i / a.turntable
        sc.render.filepath = os.path.join(a.out, f"{i:04d}.png"); bpy.ops.render.render(write_still=True)
    print("RENDERED", a.turntable, "frames to", a.out)
else:
    sc.render.filepath = a.out; bpy.ops.render.render(write_still=True); print("RENDERED", a.out)
