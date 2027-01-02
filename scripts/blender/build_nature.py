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
# Embedded UV bark texture, exported as an ordinary glTF base-color image.
size = 256
bark_image = bpy.data.images.new("Bark grain", width=size, height=size, alpha=True)
pixels = []
for y in range(size):
    v = y / size * math.tau
    for x in range(size):
        u = x / size * math.tau
        ridge = math.sin(u * 23 + math.sin(v * 3 + u * 2) * 0.65)
        fissure = max(0, ridge) ** 9
        grain = 0.5 + 0.5 * math.sin(u * 47 + math.sin(v * 11) * 1.4)
        factor = 0.82 + 0.22 * grain - 0.36 * fissure
        pixels.extend((0.39 * factor, 0.27 * factor, 0.17 * factor, 1))
bark_image.pixels.foreach_set(pixels)
bark_image.pack()
nodes = bark.node_tree.nodes
image_node = nodes.new("ShaderNodeTexImage")
image_node.image = bark_image
image_node.interpolation = "Linear"
bark.node_tree.links.new(image_node.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])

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


# Curved tapered trunk with buttress roots and secondary branching.
trunk = [(0, 0, 0), (0.08, -0.05, 1.1), (-0.12, 0.06, 2.4), (0.16, 0.12, 3.6), (0.32, 0.03, 4.9)]
radii = [0.48, 0.33, 0.25, 0.17, 0.055]
for i in range(len(trunk) - 1):
    branch(trunk[i], trunk[i + 1], radii[i], radii[i + 1])
for i in range(6):
    angle = i * 2.39996
    branch((0, 0, 0.28), (math.cos(angle) * 0.95, math.sin(angle) * 0.95, 0.035), 0.18, 0.025)

# Asymmetric crown, composed of irregular lobes rather than identical spheres.
for i in range(9):
    angle = i * 2.39996 + random.uniform(-0.2, 0.2)
    reach = random.uniform(1.25, 2.3)
    start = Vector(trunk[2 if i < 5 else 3])
    elbow = start + Vector((math.cos(angle) * reach * 0.52, math.sin(angle) * reach * 0.52, 0.7))
    end = Vector((math.cos(angle) * reach, math.sin(angle) * reach, 4.1 + i * 0.16))
    branch(start, elbow, 0.13, 0.085)
    branch(elbow, end, 0.085, 0.025)
    for j in range(3):
        twig_angle = angle + (j - 1) * 0.85
        tip = end + Vector((math.cos(twig_angle) * 0.65, math.sin(twig_angle) * 0.65, random.uniform(0.25, 0.8)))
        branch(end, tip, 0.035, 0.008)
        # A porous crown of folded leaf sprays, grouped into seasonal mesh chunks.
        verts, faces, indices = [], [], []
        for spray in range(95):
            az = random.uniform(0, math.tau)
            u = random.uniform(-1, 1)
            r = random.random() ** (1 / 3)
            radial = math.sqrt(1 - u * u)
            center = tip + Vector((math.cos(az) * radial * r * 1.05,
                                   math.sin(az) * radial * r * 0.9,
                                   u * r * 0.62))
            direction = Vector((math.cos(az), math.sin(az), random.uniform(-0.4, 0.65))).normalized()
            across = direction.cross(Vector((0, 0, 1))).normalized()
            normal = across.cross(direction).normalized()
            length = random.uniform(0.13, 0.26)
            width = length * random.uniform(0.35, 0.65)
            k = len(verts)
            verts.extend([center - direction * length, center + across * width,
                          center + direction * length, center - across * width,
                          center + normal * length * 0.24])
            faces.extend([(k, k+1, k+4), (k+1, k+2, k+4),
                          (k+2, k+3, k+4), (k+3, k, k+4)])
            indices.extend([random.randrange(3)] * 4)
        mesh = bpy.data.meshes.new("Folded leaf sprays")
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new("Canopy leaf sprays", mesh)
        bpy.context.collection.objects.link(obj)
        for mat in leaves:
            mat.use_backface_culling = False
            mesh.materials.append(mat)
        for face, index in zip(mesh.polygons, indices):
            face.material_index = index

def batch_tree(deciduous):
    """Batch only the web export. Keep seasonal leaf groups independently visible."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    leaf_parts = [o for o in meshes if o.name.startswith("Canopy")]
    buckets = 4 if deciduous else 1
    parts = [[o for o in meshes if o not in leaf_parts]]
    parts.extend(leaf_parts[i::buckets] for i in range(buckets))
    for batch in parts:
        if len(batch) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in batch:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = batch[0]
        bpy.ops.object.join()


# Export the broadleaf before constructing a separate conifer asset.
bpy.ops.wm.save_as_mainfile(filepath=str((out / "tree-prototype.blend").resolve()))
batch_tree(True)
bpy.ops.export_scene.gltf(filepath=str((out / "tree-prototype.glb").resolve()), export_format="GLB")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
branch((0, 0, 0), (0.06, 0.02, 6.8), 0.34, 0.035)
for tier in range(7):
    z = 1.65 + tier * 0.68
    radius = 2.0 * (1 - tier / 8)
    for i in range(5):
        angle = i * math.tau / 5 + tier * 0.63
        end = (math.cos(angle) * radius, math.sin(angle) * radius, z - 0.25)
        branch((0, 0, z), end, 0.075 * (1 - tier / 9), 0.012)
        # Layered needle sprays along the branch, with a drooping outer silhouette.
        verts, faces, indices = [], [], []
        direction = Vector((math.cos(angle), math.sin(angle), 0))
        across = Vector((-math.sin(angle), math.cos(angle), 0))
        for spray in range(72):
            t = random.uniform(0.18, 1.05)
            spread = math.sin(t * math.pi) * radius * 0.28
            center = direction * (radius * t) + across * random.uniform(-spread, spread)
            center.z = z + random.uniform(-0.15, 0.25) - t * 0.25
            az = angle + random.uniform(-1.2, 1.2)
            axis = Vector((math.cos(az), math.sin(az), random.uniform(-0.4, 0.4))).normalized()
            side = axis.cross(Vector((0, 0, 1))).normalized()
            length = random.uniform(0.12, 0.28) * (0.7 + radius * 0.25)
            width = length * random.uniform(0.2, 0.42)
            k = len(verts)
            verts.extend([center - axis * length, center + side * width,
                          center + axis * length, center - side * width,
                          center + Vector((0, 0, width * 0.65))])
            faces.extend([(k, k+1, k+4), (k+1, k+2, k+4),
                          (k+2, k+3, k+4), (k+3, k, k+4)])
            indices.extend([random.randrange(3)] * 4)
        mesh = bpy.data.meshes.new("Evergreen needle sprays")
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new("Canopy evergreen needles", mesh)
        bpy.context.collection.objects.link(obj)
        for mat in leaves:
            mesh.materials.append(mat)
        for face, index in zip(mesh.polygons, indices):
            face.material_index = index
bpy.ops.wm.save_as_mainfile(filepath=str((out / "tree-conifer.blend").resolve()))
batch_tree(False)
bpy.ops.export_scene.gltf(filepath=str((out / "tree-conifer.glb").resolve()), export_format="GLB")
