"""Generate a branching tree prototype and retain its editable Blender source."""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

random.seed(6842)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
out = Path("public/art/3d")
out.mkdir(parents=True, exist_ok=True)


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.9
    return mat


bark = material("Warm bark", (0.24, 0.15, 0.085))
leaves = [
    material("Canopy shade", (0.095, 0.19, 0.075)),
    material("Canopy mid", (0.18, 0.32, 0.11)),
    material("Canopy light", (0.29, 0.43, 0.16)),
]


def branch(start, end, radius, tip):
    delta = Vector(end) - Vector(start)
    bpy.ops.mesh.primitive_cone_add(
        vertices=10, radius1=radius, radius2=tip, depth=delta.length,
        location=(Vector(start) + Vector(end)) / 2,
    )
    obj = bpy.context.object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    obj.data.materials.append(bark)
    for face in obj.data.polygons:
        face.use_smooth = True


branch((0, 0, 0), (0.15, 0.1, 4.7), 0.42, 0.15)
for i in range(7):
    angle = i * 2.39996
    start = (0.08, 0.05, 2.1 + i * 0.25)
    end = (math.cos(angle) * 1.65, math.sin(angle) * 1.65, 4.2 + i * 0.2)
    branch(start, end, 0.15, 0.035)
    for j in range(3):
        center = Vector(end) + Vector((random.uniform(-0.7, 0.7), random.uniform(-0.7, 0.7), random.uniform(0.0, 0.8)))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=center)
        obj = bpy.context.object
        obj.scale = (random.uniform(0.9, 1.4), random.uniform(0.9, 1.4), random.uniform(0.8, 1.2))
        obj.data.materials.append(leaves[(i + j) % len(leaves)])
        for face in obj.data.polygons:
            face.use_smooth = True

bpy.ops.wm.save_as_mainfile(filepath=str((out / "tree-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "tree-prototype.glb").resolve()), export_format="GLB")
