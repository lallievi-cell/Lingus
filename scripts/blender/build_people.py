"""Prototype humanoid with articulated limb pivots for runtime locomotion."""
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
    obj = oval(name, (Vector(start) + Vector(end)) / 2, (width, width, delta.length / 2 + width * 0.62), mat)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return obj


# Tailored tunic with a continuous tapered cross section.
def garment():
    rings = [(0.69, 0.24, 0.17), (0.84, 0.23, 0.16), (0.96, 0.19, 0.14),
             (1.14, 0.24, 0.16), (1.32, 0.27, 0.15), (1.42, 0.12, 0.10)]
    import math
    vertices = []
    faces = []
    n = 24
    for z, rx, ry in rings:
        for i in range(n):
            angle = i * 2 * math.pi / n
            fold = 1 + 0.045 * math.cos(angle * 5)
            vertices.append((rx * math.cos(angle) * fold, ry * math.sin(angle) * fold, z))
    for j in range(len(rings) - 1):
        for i in range(n):
            a = j * n + i
            b = j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    mesh = bpy.data.meshes.new("Tailored hide topology")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Tailored hide tunic", mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(hide)
    for face in mesh.polygons:
        face.use_smooth = True
    modifier = obj.modifiers.new("Soft garment folds", "SUBSURF")
    modifier.levels = 2
    modifier.render_levels = 2

garment()

oval("Belt", (0, 0, 0.91), (0.245, 0.16, 0.055), belt)
oval("Neck", (0, 0, 1.47), (0.09, 0.09, 0.12), skin)
head = oval("Head", (0, -0.015, 1.65), (0.155, 0.145, 0.19), skin)
# Sculpt a jaw, cheek plane and brow into the head instead of a perfect ellipsoid.
for vertex in head.data.vertices:
    x, y, z = vertex.co
    jaw = max(0, -z)
    vertex.co.x *= 1 - 0.24 * jaw
    if y < 0:
        vertex.co.y *= 0.88 + 0.12 * abs(z)
        vertex.co.y -= 0.055 * max(0, 1 - abs(z - 0.12) * 4) * abs(x)
oval("Chin", (0, -0.092, 1.53), (0.083, 0.066, 0.047), skin)
oval("Brow ridge", (0, -0.117, 1.705), (0.105, 0.038, 0.027), skin)
oval("Hair cap", (0, 0.035, 1.73), (0.164, 0.14, 0.13), hair)
for i in range(5):
    x = (i - 2) * 0.048
    oval("Swept hair lock", (x, -0.035, 1.79 - abs(x) * 0.25), (0.05, 0.10, 0.065), hair)
oval("Back hair", (0, 0.105, 1.63), (0.135, 0.065, 0.16), hair)
oval("Nose", (0, -0.145, 1.64), (0.028, 0.035, 0.038), skin)
eye = material("Eyes", (0.035, 0.023, 0.017))
lip = material("Mouth", (0.23, 0.095, 0.065))
for side in (-1, 1):
    oval("Eye socket", (side * 0.057, -0.133, 1.683), (0.033, 0.022, 0.022), skin)
    oval("Eye", (side * 0.057, -0.151, 1.685), (0.018, 0.009, 0.011), eye)
    limb("Eyebrow", (side * 0.035, -0.151, 1.714), (side * 0.082, -0.145, 1.708), 0.008, hair)
    oval("Ear", (side * 0.15, 0, 1.65), (0.032, 0.04, 0.065), skin)
oval("Mouth", (0, -0.143, 1.58), (0.047, 0.012, 0.009), lip)

oval("Belt clasp", (0, -0.164, 0.91), (0.05, 0.022, 0.035), belt)
thread = material("Hide stitching", (0.55, 0.39, 0.22))
for i in range(7):
    oval("Tunic stitch", (0.12, -0.135, 0.99 + i * 0.045), (0.012, 0.012, 0.016), thread)
limb("Shoulder strap", (-0.19, -0.12, 1.36), (0.15, -0.16, 0.96), 0.045, belt)
def pivot(name, location, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    if parent:
        attach(obj, parent)
    return obj


def attach(obj, parent):
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = world


for side in (-1, 1):
    label = "L" if side < 0 else "R"
    x = side * 0.13
    hip = pivot("Hip_" + label, (x, 0, 0.83))
    knee = pivot("Knee_" + label, (x, 0.015, 0.47), hip)
    attach(limb("Thigh", (x, 0, 0.83), (x, 0.015, 0.47), 0.105, skin), hip)
    attach(limb("Calf", (x, 0.015, 0.47), (x, 0, 0.12), 0.075, skin), knee)
    attach(oval("Knee transition", (x, 0.015, 0.47), (0.084, 0.084, 0.088), skin), knee)
    attach(oval("Hide moccasin", (x, -0.06, 0.075), (0.082, 0.135, 0.064), hide), knee)
    attach(oval("Ankle binding", (x, 0, 0.15), (0.079, 0.083, 0.035), belt), knee)
    shoulder = (side * 0.24, 0, 1.35)
    elbow = (side * 0.34, 0, 1.07)
    wrist = (side * 0.35, -0.03, 0.83)
    arm = pivot("Shoulder_" + label, shoulder)
    forearm = pivot("Elbow_" + label, elbow, arm)
    attach(limb("Upper arm", shoulder, elbow, 0.075, skin), arm)
    attach(limb("Forearm", elbow, wrist, 0.06, skin), forearm)
    attach(oval("Elbow transition", elbow, (0.066, 0.066, 0.071), skin), forearm)
    attach(oval("Shoulder transition", shoulder, (0.087, 0.082, 0.09), skin), arm)
    attach(oval("Hand", wrist, (0.044, 0.031, 0.06), skin), forearm)
    attach(oval("Thumb", (wrist[0] - side * 0.035, wrist[1] - 0.014, wrist[2] + 0.015), (0.018, 0.021, 0.035), skin), forearm)
    attach(oval("Wrist binding", (wrist[0], wrist[1], wrist[2] + 0.065), (0.059, 0.057, 0.026), belt), forearm)

# Join the overlapping upper and lower limb surfaces into continuous rest-pose
# geometry, then weight each vertex to the two existing articulation pivots.
# Export a separate experimental rig; the live pivot asset remains unchanged.
def build_experimental_rig():
    import math
    armature = bpy.data.armatures.new("Lingus Skeleton")
    rig = bpy.data.objects.new("Lingus Rig", armature)
    bpy.context.collection.objects.link(rig)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    def bone(name, head, tail, parent=None):
        b = armature.edit_bones.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = parent
        return b
    root = bone("Root", (0,0,0), (0,0,0.2))
    pelvis = bone("Pelvis", (0,0,0.78), (0,0,0.96), root)
    spine = bone("Spine", (0,0,0.96), (0,0,1.18), pelvis)
    chest = bone("Chest", (0,0,1.18), (0,0,1.40), spine)
    neck = bone("Neck", (0,0,1.40), (0,0,1.53), chest)
    bone("Head", (0,0,1.53), (0,0,1.82), neck)
    for side in (-1, 1):
        label = "L" if side < 0 else "R"
        x = side * 0.13
        chains = [
            ("Hip", "Knee", (x, 0, 0.83), (x, 0.015, 0.47), (x, 0, 0.12)),
            ("Shoulder", "Elbow", (side*0.24,0,1.35), (side*0.34,0,1.07), (side*0.35,-0.03,0.83)),
        ]
        for upper, lower, start, middle, end in chains:
            a = armature.edit_bones.new(upper + "_" + label)
            a.head, a.tail = start, middle
            a.parent = pelvis if upper == 'Hip' else chest
            b = armature.edit_bones.new(lower + "_" + label)
            b.head, b.tail = middle, end
            b.parent = a
            b.use_connect = True
            if lower == 'Knee':
                bone('Foot_' + label, end, (x,-0.13,0.07), b)
            else:
                bone('Hand_' + label, end, (side*0.35,-0.03,0.74), b)
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig

# Fuse overlapping skin parts into one continuous sculpt surface.
skin_parts = [
    obj for obj in bpy.context.scene.objects
    if obj.type == "MESH" and obj.data.materials and obj.data.materials[0] == skin
    and obj.parent is None
    and not obj.name.startswith(("Nose", "Ear"))
]
bpy.ops.object.select_all(action="DESELECT")
for obj in skin_parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = skin_parts[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.ops.object.join()
body = bpy.context.object
body.name = "Continuous skin sculpt"
remesh = body.modifiers.new("Continuous anatomy", "REMESH")
remesh.mode = "VOXEL"
remesh.voxel_size = 0.018
bpy.ops.object.modifier_apply(modifier=remesh.name)
smooth = body.modifiers.new("Surface smoothing", "SMOOTH")
smooth.factor = 0.65
smooth.iterations = 4
bpy.ops.object.modifier_apply(modifier=smooth.name)
decimate = body.modifiers.new("Mobile mesh budget", "DECIMATE")
decimate.ratio = 0.55
bpy.ops.object.modifier_apply(modifier=decimate.name)
for face in body.data.polygons:
    face.use_smooth = True

bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-prototype.glb").resolve()), export_format="GLB")

# Distinct adult female asset; retain joint positions and runtime animation names.
for obj in list(bpy.context.scene.objects):
    if obj.type != "MESH":
        continue
    if obj.name.startswith("Tailored hide tunic"):
        for vertex in obj.data.vertices:
            z = vertex.co.z
            factor = 1.12 if z < 0.88 else 0.91 if z > 1.25 else 0.94
            vertex.co.x *= factor
    elif obj.name.startswith(("Hair cap", "Swept hair lock", "Back hair")):
        bpy.data.objects.remove(obj, do_unlink=True)
oval("Hair crown", (0, 0.035, 1.73), (0.166, 0.145, 0.13), hair)
oval("Hair gathered back", (0, 0.13, 1.66), (0.13, 0.09, 0.15), hair)
for i in range(6):
    oval("Braided hair", (0.035 * (-1 if i % 2 else 1), 0.14, 1.55 - i * 0.065),
         (0.047, 0.045, 0.052), hair)
oval("Braid binding", (0, 0.14, 1.20), (0.043, 0.042, 0.018), belt)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-female.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-female.glb").resolve()), export_format="GLB")


# Child proportions derived from the adult base, with articulated pivots retained.
bpy.ops.wm.open_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
for obj in list(bpy.context.scene.objects):
    if obj.type != "MESH":
        continue
    if obj.name.startswith(("Continuous skin sculpt", "Hair cap", "Swept hair lock", "Back hair", "Nose", "Ear", "Eye", "Mouth", "Eyebrow")):
        # Apply the same head-centered affine transformation to each facial part.
        world = obj.matrix_world.copy()
        inv = world.inverted()
        for vertex in obj.data.vertices:
            p = world @ vertex.co
            if p.z > 1.49:
                p.x *= 1.16
                p.y *= 1.12
                p.z = 1.49 + (p.z - 1.49) * 1.12
                vertex.co = inv @ p
    elif obj.name.startswith("Tailored hide tunic"):
        for vertex in obj.data.vertices:
            vertex.co.x *= 0.88
            vertex.co.y *= 0.91
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-child.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-child.glb").resolve()), export_format="GLB")

# Elder variant: greying hair, sculpted cheek volume and layered hide shawl.
bpy.ops.wm.open_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
skin = bpy.data.materials["Skin"]
hide = bpy.data.materials["Tanned hide"]
hair = bpy.data.materials["Dark hair"]
hair.diffuse_color = (0.32, 0.30, 0.26, 1)
hair.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = hair.diffuse_color
for obj in bpy.context.scene.objects:
    if obj.type == "MESH" and obj.name.startswith("Continuous skin sculpt"):
        world = obj.matrix_world.copy()
        inv = world.inverted()
        for vertex in obj.data.vertices:
            p = world @ vertex.co
            if 1.55 < p.z < 1.68:
                p.x *= 0.94
                vertex.co = inv @ p
oval("Elder shoulder mantle", (0, 0.035, 1.29), (0.275, 0.165, 0.115), hide)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-elder.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-elder.glb").resolve()), export_format="GLB")

# Optional adult facial-hair and hairstyle meshes; runtime selects by stable identity.
bpy.ops.wm.open_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
hair = bpy.data.materials["Dark hair"]
oval("VariantBeard_Chin", (0, -0.105, 1.53), (0.105, 0.067, 0.075), hair)
for side in (-1, 1):
    limb("VariantBeard_Jaw", (side * 0.115, -0.065, 1.62),
         (side * 0.055, -0.12, 1.53), 0.037, hair)
    oval("VariantBeard_Moustache", (side * 0.032, -0.151, 1.605), (0.037, 0.016, 0.013), hair)
oval("VariantKnot_Back", (0, 0.155, 1.75), (0.085, 0.08, 0.085), hair)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-prototype.glb").resolve()), export_format="GLB")

# Elder female retains the braided silhouette and articulated joint hierarchy.
bpy.ops.wm.open_mainfile(filepath=str((out / "person-female.blend").resolve()))
hair = bpy.data.materials["Dark hair"]
hide = bpy.data.materials["Tanned hide"]
hair.diffuse_color = (0.32, 0.30, 0.26, 1)
hair.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = hair.diffuse_color
for obj in bpy.context.scene.objects:
    if obj.type == "MESH" and obj.name.startswith("Continuous skin sculpt"):
        world = obj.matrix_world.copy()
        inv = world.inverted()
        for vertex in obj.data.vertices:
            p = world @ vertex.co
            if 1.55 < p.z < 1.68:
                p.x *= 0.94
                vertex.co = inv @ p
oval("Elder shoulder mantle", (0, 0.035, 1.29), (0.25, 0.165, 0.105), hide)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-elder-female.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-elder-female.glb").resolve()), export_format="GLB")

# Separate rig inspection artifact, not yet used by live animation.
bpy.ops.wm.open_mainfile(filepath=str((out / "person-prototype.blend").resolve()))
rig = build_experimental_rig()
# Fuse each limb independently, avoiding accidental welding across the torso.
for side in ("L", "R"):
    for upper, lower in (("Hip", "Knee"), ("Shoulder", "Elbow")):
        upper_pivot = bpy.data.objects.get(upper + "_" + side)
        lower_pivot = bpy.data.objects.get(lower + "_" + side)
        parts = [obj for obj in bpy.context.scene.objects
                 if obj.type == "MESH" and obj.parent in (upper_pivot, lower_pivot)
                 and obj.data.materials and obj.data.materials[0].name == "Skin"]
        if not parts:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in parts:
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.matrix_world = world
            obj.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bpy.ops.object.join()
        mesh = bpy.context.object
        mesh.name = "Continuous_" + upper + "_" + side
        remesh = mesh.modifiers.new("Fuse limb", "REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = 0.012
        bpy.ops.object.modifier_apply(modifier=remesh.name)
        smooth = mesh.modifiers.new("Smooth anatomy", "SMOOTH")
        smooth.factor = 0.5
        smooth.iterations = 3
        bpy.ops.object.modifier_apply(modifier=smooth.name)
        for face in mesh.data.polygons:
            face.use_smooth = True
        upper_group = mesh.vertex_groups.new(name=upper + "_" + side)
        lower_group = mesh.vertex_groups.new(name=lower + "_" + side)
        joint_z = 0.47 if lower == "Knee" else 1.07
        for vertex in mesh.data.vertices:
            t = max(0.0, min(1.0, (vertex.co.z - joint_z + 0.085) / 0.17))
            t = t * t * (3 - 2 * t)
            upper_group.add([vertex.index], t, "REPLACE")
            lower_group.add([vertex.index], 1 - t, "REPLACE")
        modifier = mesh.modifiers.new("Skeletal deformation", "ARMATURE")
        modifier.object = rig
        modifier.use_deform_preserve_volume = True
# Bind remaining rigid clothing and facial pieces to the corresponding bones.
for obj in list(bpy.context.scene.objects):
    if obj.type != "MESH" or any(m.type == "ARMATURE" for m in obj.modifiers):
        continue
    parent_name = obj.parent.name if obj.parent else ""
    if parent_name in rig.data.bones:
        bone_name = parent_name
        if obj.name.startswith(("Foot", "Hide moccasin", "Ankle binding")):
            bone_name = "Foot_" + parent_name[-1]
        elif obj.name.startswith(("Hand", "Thumb")):
            bone_name = "Hand_" + parent_name[-1]
    elif obj.name.startswith(("Hair", "Swept", "Back hair", "Nose", "Ear", "Eye", "Mouth", "Variant", "Eyebrow")):
        bone_name = "Head"
    else:
        bone_name = "Chest"
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
    group = obj.vertex_groups.new(name=bone_name)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    modifier = obj.modifiers.new("Rig binding", "ARMATURE")
    modifier.object = rig
# Remove obsolete empty pivot objects from the experimental export only.
for obj in list(bpy.context.scene.objects):
    if obj.type == "EMPTY" and obj.name in rig.data.bones:
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-rig-study.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out / "person-rig-study.glb").resolve()), export_format="GLB")

