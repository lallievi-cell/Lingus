"""Static humanoid study; rigging and animation are separate production tasks."""
from pathlib import Path
import bpy
from mathutils import Vector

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
    shader.inputs["Roughness"].default_value = 0.88
    return mat


skin = material("Skin", (0.48, 0.28, 0.17))
hide = material("Tanned hide", (0.31, 0.19, 0.09))
hair = material("Dark hair", (0.065, 0.038, 0.025))
belt = material("Leather binding", (0.13, 0.075, 0.035))


def oval(name, center, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def limb(name, start, end, width, mat):
    delta = Vector(end) - Vector(start)
    obj = oval(name, (Vector(start) + Vector(end)) / 2, (width, width, delta.length / 2 + width * 0.35), mat)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")


oval("Torso hide tunic", (0, 0, 1.12), (0.26, 0.15, 0.35), hide)
oval("Pelvis", (0, 0, 0.83), (0.23, 0.15, 0.16), hide)
oval("Belt", (0, 0, 0.91), (0.245, 0.16, 0.055), belt)
oval("Neck", (0, 0, 1.47), (0.09, 0.09, 0.12), skin)
oval("Head", (0, -0.015, 1.65), (0.155, 0.145, 0.19), skin)
oval("Hair cap", (0, 0.035, 1.73), (0.164, 0.14, 0.13), hair)
oval("Nose", (0, -0.145, 1.64), (0.035, 0.045, 0.045), skin)
for side in (-1, 1):
    x = side * 0.13
    limb("Thigh", (x, 0, 0.83), (x, 0.015, 0.47), 0.105, skin)
    limb("Calf", (x, 0.015, 0.47), (x, 0, 0.12), 0.075, skin)
    oval("Foot", (x, -0.06, 0.075), (0.085, 0.15, 0.075), skin)
    shoulder = (side * 0.24, 0, 1.35)
    elbow = (side * 0.34, 0, 1.07)
    wrist = (side * 0.35, -0.03, 0.83)
    limb("Upper arm", shoulder, elbow, 0.075, skin)
    limb("Forearm", elbow, wrist, 0.06, skin)
    oval("Hand", wrist, (0.065, 0.045, 0.085), skin)

bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-prototype.glb").resolve()), export_format="GLB")
