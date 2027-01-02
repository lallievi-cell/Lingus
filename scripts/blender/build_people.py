"""Build the five skinned villagers used both in the studio and in the valley."""
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

bpy.context.preferences.filepaths.save_version = 0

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
    rings = [(0.635, 0.294, 0.208), (0.655,0.293,0.21), (0.84, 0.252, 0.18), (0.96, 0.19, 0.14),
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

oval("Belt", (0, 0, 0.91), (0.252, 0.177, 0.059), belt)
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
sclera = material("Warm ivory", (.92,.83,.69))
eye = material("Eyes", (0.035, 0.023, 0.017))
lip = material("Mouth", (0.23, 0.095, 0.065))
for side in (-1, 1):
    oval("Eye socket", (side * 0.057, -0.133, 1.683), (0.033, 0.022, 0.022), skin)
    oval("Eye white", (side*.057,-.146,1.677), (.028,.013,.019), sclera)
    oval("Eye", (side * 0.055, -0.156, 1.677), (0.016, 0.008, 0.018), eye)
    limb("Eyebrow", (side * 0.035, -0.151, 1.714), (side * 0.082, -0.145, 1.708), 0.008, hair)
    oval("Ear", (side * 0.15, 0, 1.65), (0.027, 0.034, 0.049), skin)
for side in (-1,1):
    limb("Mouth", (0,-.146,1.574), (side*.035,-.14,1.58),.0058,lip)

oval("Belt clasp", (0, -0.179, 0.91), (0.048, 0.022, 0.035), belt)
thread = material("Hide stitching", (0.55, 0.39, 0.22))
for i in range(7):
    oval("Tunic stitch", (0.119, -0.137, 0.99 + i * 0.045), (0.012, 0.012, 0.016), thread)
limb("Shoulder strap", (-0.176, -0.097, 1.36), (0.15, -0.134, 0.96), 0.048, belt)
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



def contour(name, side, profile, mat, parent):
    # Each row specifies the surface height, axis and two radii. Continuous
    # longitudinal loops keep the elbow and knee intact throughout the stroke.
    import math
    n = 16
    verts, faces = [], []
    for z, cx, cy, rx, ry in profile:
        for k in range(n):
            angle = k*math.tau/n
            verts.append((side*cx + rx*math.cos(angle), cy + ry*math.sin(angle), z))
    for j in range(len(profile)-1):
        for i in range(n):
            a,b=j*n+i, j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth = True
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    attach(obj,parent)


boots=material("Buckskin", (.15,.066,.028))
for side in (-1, 1):
    label = "L" if side < 0 else "R"
    x = side * 0.13
    hip = pivot("Hip_" + label, (x, 0, 0.83))
    knee = pivot("Knee_" + label, (x, 0.015, 0.47), hip)
    leg=[(.09,.13,0,.052,.052),(.17,.13,0,.061,.06),(.26,.13,.012,.068,.073),
         (.33,.13,.019,.078,.081),(.40,.13,.018,.067,.067),(.44,.13,.014,.071,.077),
         (.47,.13,.013,.076,.082),(.50,.13,.012,.081,.084),(.55,.13,0,.085,.088),
         (.622,.128,0,.087,.094),(.663,.124,0,.084,.087),(.72,.116,0,.073,.072),
         (.785,.10,0,.048,.053),(.85,.10,0,.025,.026)]
    contour("Leg",side,leg,skin,hip)
    contour("Breeches",side,[
        (.571,.13,0,.091,.098),(.588,.13,0,.093,.1),
        (.646,.125,0,.095,.102),(.73,.114,0,.082,.087),
        (.79,.10,0,.06,.063)],hide,hip)
    contour("Hide moccasin",side,[
        (.008,.13,-.054,.084,.135),(.034,.13,-.058,.089,.148),
        (.072,.13,-.062,.09,.143),(.102,.13,-.041,.083,.116),
        (.133,.13,-.009,.077,.086),(.196,.13,0,.082,.082),
        (.21,.13,0,.074,.073)],boots,knee)
    for z in (.162,.194):
        contour("Ankle binding",side,[(z-.008,.13,0,.084,.083),
            (z,.13,0,.087,.085),(z+.008,.13,0,.084,.083)],thread,knee)
    shoulder = (side * 0.24, 0, 1.35)
    elbow = (side * 0.34, 0, 1.07)
    wrist = (side * 0.35, -0.03, 0.83)
    arm = pivot("Shoulder_" + label, shoulder)
    forearm = pivot("Elbow_" + label, elbow, arm)
    contour("Arm",side,[
        (.809,.35,-.03,.036,.037),(.867,.35,-.025,.044,.044),
        (.93,.347,-.017,.056,.052),(.995,.343,-.009,.061,.062),
        (1.038,.34,-.005,.052,.052),(1.069,.34,0,.056,.06),
        (1.103,.331,0,.06,.061),(1.164,.306,0,.07,.071),
        (1.241,.276,0,.076,.077),(1.335,.24,0,.073,.073),
        (1.39,.23,0,.052,.058)],skin,arm)
    contour("Tunic sleeve",side,[(1.194,.296,0,.087,.089),(1.216,.288,0,.09,.094),
       (1.305,.253,0,.106,.106),(1.364,.225,0,.104,.09),
       (1.397,.212,0,.078,.064),(1.404,.20,0,.046,.041)], hide,arm)
    contour("Woven edging",side,[(1.208,.291,0,.091,.095),
        (1.218,.288,0,.093,.097),(1.231,.283,0,.094,.099)],thread,arm)
    attach(oval("Hand", wrist, (0.044, 0.031, 0.06), skin), forearm)
    attach(oval("Thumb", (wrist[0] - side * 0.035, wrist[1] - 0.014, wrist[2] + 0.015), (0.018, 0.021, 0.035), skin), forearm)
    attach(oval("Wrist binding", (wrist[0], wrist[1], wrist[2] + 0.065), (0.059, 0.057, 0.026), belt), forearm)

# All ages share the same rest coordinates. The runtime scales the complete actor.
def build_person_rig(eye_height):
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
    head_joint = bone("Head", (0,0,1.53), (0,0,1.82), neck)
    bone("Blink", (0,0,eye_height), (0,0,eye_height + 0.05), head_joint)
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
oval("Hair crown", (0, 0.026, 1.74), (0.17, 0.154, 0.134), hair)
oval("Swept fringe", (-.039,-.062,1.804), (.095,.073,.052),hair)
for side in (-1,1):
    limb("Sidelock", (side*.134,-.059,1.746), (side*.128,-.068,1.645), .026, hair)
    limb("Forelock", (-.044,-.094,1.802), (side*.116,-.083,1.746), .041, hair)
oval("Hair gathered back", (0, 0.13, 1.66), (0.13, 0.09, 0.15), hair)
for i in range(6):
    oval("Braided hair", (0.035 * (-1 if i % 2 else 1), 0.14, 1.55 - i * 0.065),
         (0.047, 0.045, 0.052), hair)
oval("Braid binding", (0, 0.14, 1.20), (0.043, 0.042, 0.018), belt)
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-female.blend").resolve()))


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
            if vertex.co.z > .87:
                vertex.co.x *= 0.88
                vertex.co.y *= 0.91
bpy.ops.wm.save_as_mainfile(filepath=str((out / "person-child.blend").resolve()))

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


def smooth(z, center, radius):
    t = max(0., min(1., .5 + (z - center) / (2 * radius)))
    return t*t*(3-2*t)


def influences(name, pivot, xyz):
    x, y, z = xyz
    if pivot:
        side = pivot[-1]
        if name.startswith(("Hide moccasin", "Ankle binding")):
            return {"Foot_"+side: 1}
        if name.startswith(("Hand", "Thumb")):
            return {"Hand_"+side: 1}
        if name.startswith("Leg") and z < .21:
            t = smooth(z,.144,.059)
            return {"Knee_"+side:t,"Foot_"+side:1-t}
        if pivot.startswith(("Hip", "Knee")):
            t = smooth(z, .47, .084)
            return {"Hip_"+side: t, "Knee_"+side: 1-t}
        t = smooth(z, 1.07, .072)
        return {"Shoulder_"+side: t, "Elbow_"+side: 1-t}
    if name.split('.')[0] in ("Eye", "Eye white", "Catchlight"):
        return {"Blink": 1}
    if name.startswith(("Continuous skin", "Braid")):
        t = smooth(z, 1.468, .059)
        u = smooth(z, 1.398, .046)
        return {"Head": t, "Neck": (1-t)*u, "Chest": (1-t)*(1-u)}
    if name.startswith(("Tailored", "Belt", "Shoulder strap", "Tunic", "Elder", "Brooch")):
        chest = smooth(z, 1.157, .135)
        pelvis = 1-smooth(z, .951, .115)
        hem = .79 * (1-smooth(z, .756, .086)) * smooth(abs(x), .057, .055)
        return {"Chest": chest, "Spine": 1-pelvis-chest, "Pelvis": pelvis-hem,
                "Hip_"+("L" if x < 0 else "R"): hem}
    return {"Head": 1}


def bind_villager(stem):
    import json
    import struct
    bpy.ops.wm.open_mainfile(filepath=str((out / (stem+".blend")).resolve()))
    child = stem == "person-child"
    eye_z = 1.49 + (1.677 - 1.49)*1.12 if child else 1.677
    detail = material("Polished ivory", (.95, .77, .45))
    for side in (-1,1):
        oval("Catchlight", (side*.055*(1.16 if child else 1)-.005,
                            -.163*(1.12 if child else 1), eye_z+.006),
             (.0046,.003,.0046), detail)
    oval("Belt stud",(0,-.199,.91),(.022,.008,.021),detail)
    oval("Brooch", (-.123,-.171,1.29), (.033,.013,.033), detail)
    if stem == 'person-prototype':
        for variant in ("VariantBeard","VariantKnot"):
            mat = bpy.data.materials["Dark hair"].copy()
            mat.name = variant
            for obj in bpy.context.scene.objects:
                if obj.name.startswith(variant):
                    obj.data.materials[0] = mat

    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for obj in meshes:
        bpy.context.view_layer.objects.active = obj
        for modifier in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        parent = obj.parent.name if obj.parent else ""
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(world)
        groups = {}
        for v in obj.data.vertices:
            for key, weight in influences(obj.name, parent, v.co).items():
                if weight <= 1e-7:
                    continue
                if key not in groups:
                    groups[key] = obj.vertex_groups.new(name=key)
                groups[key].add([v.index], weight, "REPLACE")

    for obj in list(bpy.context.scene.objects):
        if obj.type == "EMPTY":
            bpy.data.objects.remove(obj, do_unlink=True)
    rig = build_person_rig(eye_z)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects["Tailored hide tunic"]
    bpy.ops.object.join()
    surface = bpy.context.object
    surface.name = "Villager"
    surface.parent = rig
    surface.modifiers.new("Skin", "ARMATURE").object = rig
    assert set(g.name for g in surface.vertex_groups) <= set(rig.data.bones.keys())
    assert all(0 < len(v.groups) <= 4 and abs(sum(g.weight for g in v.groups)-1) < .0001
               for v in surface.data.vertices)
    bpy.ops.wm.save_as_mainfile(filepath=str((out / (stem+".blend")).resolve()))
    path = (out / (stem+".glb")).resolve()
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_animations=False)
    raw = path.read_bytes()
    data = json.loads(raw[20:20+struct.unpack_from("<I",raw,12)[0]])
    assert len(data["skins"]) == 1 and len(data["skins"][0]["joints"]) == 19
    assert all({"JOINTS_0", "WEIGHTS_0"} <= set(p["attributes"])
               for m in data["meshes"] for p in m["primitives"])
    print("Bound", stem, len(surface.data.vertices), "vertices", len(raw), "bytes")


for variant in ("prototype", "female", "child", "elder", "elder-female"):
    bind_villager("person-"+variant)
