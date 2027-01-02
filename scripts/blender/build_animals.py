"""Generate the first editable fauna asset. Blender Z-up, deer faces -Y."""
from pathlib import Path
import bpy
from mathutils import Vector

out = Path("public/art/3d")
out.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def material(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = .91
    return m

# Packed coat textures remain available in the exported GLB.
def coat_texture(mat, seed):
    import math
    import random
    rng=random.Random(seed)
    size=128
    img=bpy.data.images.new(mat.name+" grain",width=size,height=size,alpha=True)
    base=mat.diffuse_color[:3]
    pixels=[]
    for y in range(size):
        for x in range(size):
            strand=math.sin(x*.77+math.sin(y*.11)*1.6)
            grain=.88+.09*strand+.12*rng.random()
            pixels.extend([min(1,c*grain) for c in base]+[1])
    img.pixels.foreach_set(pixels)
    img.pack()
    nodes=mat.node_tree.nodes
    tex=nodes.new("ShaderNodeTexImage")
    tex.image=img
    mat.node_tree.links.new(tex.outputs["Color"],nodes.get("Principled BSDF").inputs["Base Color"])

coat = material("Russet coat", (.34,.18,.085))
dark = material("Dorsal coat", (.23,.115,.052))
cream = material("Pale throat and rump", (.64,.48,.29))
hoof = material("Hooves and nose", (.065,.045,.033))
horn = material("Antler bone", (.49,.38,.24))
eye = material("Eyes", (.018,.012,.008))
coat_texture(coat,21)
coat_texture(dark,22)
coat_texture(cream,23)

def oval(name, loc, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=loc)
    o=bpy.context.object
    o.name=name
    o.scale=scale
    o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def limb(name,a,b,r1,r2,mat):
    a,b=Vector(a),Vector(b)
    d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=r1,radius2=r2,depth=d.length,location=(a+b)/2)
    o=bpy.context.object
    o.name=name
    o.rotation_mode="QUATERNION"
    o.rotation_quaternion=d.to_track_quat("Z","Y")
    o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def pivot(name,loc,parent=None):
    o=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(o)
    o.location=loc
    if parent: attach(o,parent)
    return o

def attach(o,parent):
    bpy.context.view_layer.update()
    world=o.matrix_world.copy()
    o.parent=parent
    o.matrix_world=world

# Fuse only stationary torso masses. Keep articulated neck and limbs separate.
def fur_sprays(name, centers, mat, parent=None):
    # One mesh per coat region, with tapered folded cards rather than hair particles.
    import math
    verts=[];faces=[]
    for i,(x,y,z,length,width) in enumerate(centers):
        sign=1 if x>=0 else -1
        k=len(verts)
        verts.extend([(x,y-width,z),(x,y+width,z),(x+sign*width*.6,y,z-length*.42),(x+sign*width*.25,y+.035*math.sin(i),z-length)])
        faces.extend([(k,k+1,k+2),(k,k+2,k+3),(k+2,k+1,k+3)])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);mesh.materials.append(mat)
    if parent:attach(obj,parent)
    return obj

def fuse_body(names, mat, voxel):
    parts=[o for o in bpy.context.scene.objects if o.type=="MESH" and o.name in names and o.parent is None]
    if len(parts)<2:return
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    bpy.ops.object.join()
    o=bpy.context.object
    o.name="Continuous torso"
    mod=o.modifiers.new("Anatomical union","REMESH")
    mod.mode="VOXEL";mod.voxel_size=voxel
    bpy.ops.object.modifier_apply(modifier=mod.name)
    smooth=o.modifiers.new("Contour smoothing","SMOOTH")
    smooth.factor=.7;smooth.iterations=4
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    o.data.materials.clear();o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode="OBJECT")

body=oval("Torso",(0,.03,1.13),(.29,.65,.33),coat)
oval("Chest",(0,-.38,1.13),(.27,.32,.35),coat)
oval("Haunches",(0,.43,1.15),(.29,.30,.33),coat)
oval("Dorsal coat",(0,.04,1.34),(.23,.55,.14),dark)
oval("Rump patch",(0,.64,1.13),(.19,.10,.20),cream)
tail=oval("Tail",(0,.72,1.23),(.07,.17,.08),dark)
neck=pivot("Neck",(0,-.43,1.24))
attach(limb("Neck coat",(0,-.39,1.18),(0,-.72,1.67),.23,.115,coat),neck)
attach(oval("Throat",(0,-.57,1.37),(.15,.17,.26),cream),neck)
head=pivot("Head",(0,-.72,1.67),neck)
for name,loc,scale,mat in [
    ("Skull",(0,-.76,1.72),(.15,.24,.17),coat),
    ("Muzzle",(0,-.98,1.63),(.105,.19,.10),cream),
    ("Nose",(0,-1.13,1.64),(.085,.055,.06),hoof)]:
    attach(oval(name,loc,scale,mat),head)
for sign,side in [(-1,"L"),(1,"R")]:
    attach(oval("Eye_"+side,(sign*.139,-.83,1.75),(.025,.035,.025),eye),head)
    ear=oval("Ear_"+side,(sign*.20,-.68,1.87),(.075,.045,.17),coat)
    ear.rotation_euler.y=sign*.65
    attach(ear,head)
    a=(sign*.09,-.66,1.82);b=(sign*.16,-.56,2.08);c=(sign*.24,-.40,2.30)
    for j,(start,end,r1,r2) in enumerate([(a,b,.034,.025),(b,c,.025,.009),(b,(sign*.20,-.78,2.20),.021,.007),(c,(sign*.30,-.32,2.40),.012,.004)]):
        attach(limb("Antler_"+side+str(j),start,end,r1,r2,horn),head)
    for rear,label in [(False,"Front"),(True,"Hind")]:
        y=.43 if rear else -.40
        hip=(sign*.19,y,1.13)
        knee=(sign*.19,y+(-.15 if rear else .035),.65)
        ankle=(sign*.19,y+(.07 if rear else .015),.20)
        upper=pivot(label+"Hip_"+side,hip)
        lower=pivot(label+"Knee_"+side,knee,upper)
        foot=pivot(label+"Hock_"+side,ankle,lower)
        attach(limb("Upper leg",hip,knee,.115 if rear else .085,.047,coat),upper)
        attach(limb("Shin",knee,ankle,.047,.026,dark),lower)
        attach(oval("Knee transition",knee,(.052,.055,.067),coat),lower)
        attach(oval("Hock transition",ankle,(.031,.035,.044),dark),foot)
        attach(limb("Pastern",ankle,(sign*.19,ankle[1]-.045,.08),.026,.035,dark),foot)
        attach(oval("Hoof",(sign*.19,ankle[1]-.065,.065),(.047,.083,.065),hoof),foot)

# Facial landmarks, parented to the existing head articulation.
for sign in [-1,1]:
    attach(oval("Nostril",(sign*.048,-1.173,1.655),(.022,.012,.014),eye),head)
    attach(oval("Inner ear",(sign*.205,-.715,1.88),(.045,.018,.105),cream),head)
    attach(oval("Upper eyelid",(sign*.145,-.83,1.768),(.024,.039,.012),dark),head)
attach(oval("Lower jaw",(0,-.94,1.565),(.091,.16,.046),coat),head)
fuse_body({"Torso","Chest","Haunches"},coat,.028)
bpy.ops.wm.save_as_mainfile(filepath=str((out/"deer-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out/"deer-prototype.glb").resolve()),export_format="GLB")


# FAUNA.02 — wolf, same coordinate convention and articulated naming.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
fur=material("Wolf ash coat",(.24,.235,.21))
saddle=material("Wolf dark saddle",(.115,.12,.115))
light=material("Wolf pale underside",(.45,.42,.34))
coat_texture(fur,31)
coat_texture(saddle,32)
coat_texture(light,33)
oval("Torso",(0,.04,.69),(.22,.53,.25),fur)
oval("Chest",(0,-.32,.72),(.23,.27,.29),fur)
oval("Haunch",(0,.38,.65),(.20,.26,.23),fur)
oval("Saddle",(0,.05,.84),(.18,.48,.12),saddle)
oval("Belly",(0,.04,.54),(.16,.38,.12),light)
neck=pivot("Neck",(0,-.35,.78))
attach(limb("Ruff",(0,-.29,.72),(0,-.55,.96),.23,.15,fur),neck)
head=pivot("Head",(0,-.55,.96),neck)
attach(oval("Skull",(0,-.59,.99),(.15,.19,.15),fur),head)
attach(oval("Muzzle",(0,-.78,.92),(.09,.19,.085),light),head)
attach(oval("Nose",(0,-.94,.94),(.073,.045,.045),hoof),head)
for sign,side in [(-1,"L"),(1,"R")]:
    attach(oval("Eye_"+side,(sign*.139,-.68,1.02),(.022,.029,.019),eye),head)
    attach(limb("Ear_"+side,(sign*.10,-.55,1.08),(sign*.14,-.52,1.30),.077,.009,fur),head)
    for rear,label in [(False,"Front"),(True,"Hind")]:
        y=.37 if rear else -.31
        hip=(sign*.15,y,.68)
        knee=(sign*.15,y+(-.13 if rear else .015),.39)
        ankle=(sign*.15,y+(.06 if rear else .01),.13)
        upper=pivot(label+"Hip_"+side,hip)
        lower=pivot(label+"Knee_"+side,knee,upper)
        foot=pivot(label+"Hock_"+side,ankle,lower)
        attach(limb("Upper leg",hip,knee,.095 if rear else .07,.043,fur),upper)
        attach(limb("Shin",knee,ankle,.043,.027,fur),lower)
        attach(oval("Knee transition",knee,(.049,.055,.065),fur),lower)
        attach(oval("Hock transition",ankle,(.034,.037,.046),fur),foot)
        attach(oval("Paw",(sign*.15,ankle[1]-.045,.06),(.057,.095,.06),saddle),foot)
tail=pivot("Tail",(0,.50,.72))
attach(limb("Tail base",(0,.50,.72),(0,.78,.56),.095,.105,fur),tail)
attach(limb("Tail plume",(0,.78,.56),(0,1.07,.37),.105,.022,saddle),tail)
for sign in [-1,1]:
    attach(oval("Nostril",(sign*.038,-.974,.947),(.017,.009,.012),eye),head)
    attach(oval("Inner ear",(sign*.119,-.575,1.17),(.036,.018,.073),light),head)
    attach(oval("Brow",(sign*.133,-.675,1.045),(.035,.060,.022),saddle),head)
attach(oval("Lower jaw",(0,-.775,.865),(.082,.16,.042),fur),head)
fur_sprays("Ruff silhouette",[(s*(.15+.018*r),-.46+i*.047,.87-r*.07,.11+.025*r,.035) for s in [-1,1] for r in range(3) for i in range(7)],fur,neck)
# Preserve the unfused anatomy for the alpha variant.
bpy.ops.wm.save_as_mainfile(filepath=str((out/"wolf-anatomy-source.blend").resolve()))
fuse_body({"Torso","Chest","Haunch"},fur,.023)
bpy.ops.wm.save_as_mainfile(filepath=str((out/"wolf-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out/"wolf-prototype.glb").resolve()),export_format="GLB")
bpy.ops.wm.open_mainfile(filepath=str((out/"wolf-anatomy-source.blend").resolve()))
fur=bpy.data.materials["Wolf ash coat"]
light=bpy.data.materials["Wolf pale underside"]
neck=bpy.data.objects["Neck"]



# FAUNA.03 — alpha variant, derived from the wolf with a broader ruff,
# darker saddle, heavier shoulders and independent editable source.
alpha_coat=material("Alpha charcoal coat",(.13,.14,.13))
alpha_ruff=material("Alpha silver ruff",(.31,.32,.29))
coat_texture(alpha_coat,41)
coat_texture(alpha_ruff,42)
for obj in list(bpy.context.scene.objects):
    if obj.type!="MESH": continue
    for i,mat in enumerate(obj.data.materials):
        if mat==fur: obj.data.materials[i]=alpha_coat
        elif mat==light: obj.data.materials[i]=alpha_ruff
    if obj.name in ("Torso","Chest","Haunch"):
        obj.scale.x*=1.16
    if obj.name=="Chest": obj.scale.z*=1.12
    if obj.name=="Ruff": obj.scale.x*=1.24;obj.scale.y*=1.24
    if obj.name=="Skull": obj.scale.x*=1.09
# Layered neck tufts are fixed silhouette details, not a separate gameplay state.
for sign in [-1,1]:
    for i in range(3):
        tuft=limb("Ruff tuft",(sign*.12,-.43+i*.065,.91-i*.05),(sign*(.26-i*.018),-.32+i*.09,.78-i*.07),.075,.008,alpha_ruff)
        attach(tuft,neck)
fuse_body({"Torso","Chest","Haunch"},alpha_coat,.023)
root=pivot("AlphaRoot",(0,0,0))
for obj in list(bpy.context.scene.objects):
    if obj!=root and obj.parent is None: attach(obj,root)
root.scale=(1.12,1.12,1.12)
bpy.ops.wm.save_as_mainfile(filepath=str((out/"wolf-alpha.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out/"wolf-alpha.glb").resolve()),export_format="GLB")

# Reacquire shared materials after opening the variant source.
hoof=bpy.data.materials["Hooves and nose"]
eye=bpy.data.materials["Eyes"]

# FAUNA.04 — woolly mammoth, ground-contact feet and segmented trunk.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
wool=material("Mammoth umber wool",(.22,.115,.055))
wool_dark=material("Mammoth dark wool",(.12,.065,.035))
wool_light=material("Mammoth warm wool",(.33,.18,.085))
ivory=material("Weathered ivory",(.74,.65,.46))
coat_texture(wool,51)
coat_texture(wool_dark,52)
coat_texture(wool_light,53)
oval("Barrel torso",(0,.15,2.05),(.86,1.55,1.05),wool)
oval("Shoulder hump",(0,-.65,2.55),(.79,.80,.93),wool_dark)
oval("Rump",(0,1.02,1.94),(.74,.65,.83),wool)
neck=pivot("Neck",(0,-.88,2.35))
attach(oval("Neck",(0,-1.02,2.42),(.67,.65,.74),wool),neck)
head=pivot("Head",(0,-1.32,2.50),neck)
attach(oval("Domed skull",(0,-1.45,2.62),(.62,.68,.79),wool_dark),head)
attach(oval("Face",(0,-1.83,2.23),(.49,.47,.48),wool_light),head)
for sign,side in [(-1,"L"),(1,"R")]:
    attach(oval("Ear_"+side,(sign*.59,-1.30,2.49),(.12,.31,.43),wool),head)
    attach(oval("Eye_"+side,(sign*.51,-1.72,2.55),(.047,.053,.046),eye),head)
    # Continuous curved tusk via tapered tube mesh.
    points=[Vector((sign*x,y,z)) for x,y,z in [( .36,-1.96,2.02),(.48,-2.25,1.74),(.64,-2.63,1.62),(.79,-2.99,1.79),(.83,-3.18,2.12),(.79,-3.22,2.38)]]
    verts=[];faces=[]
    for i,p in enumerate(points):
        tangent=(points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
        u=tangent.cross(Vector((1,0,0))).normalized();v=tangent.cross(u).normalized()
        radius=.16*(1-i/(len(points)-.7))+.008
        for j in range(12):
            import math
            a=j*math.tau/12
            verts.append(p+radius*(math.cos(a)*u+math.sin(a)*v))
        if i:
            for j in range(12):faces.append(((i-1)*12+j,(i-1)*12+(j+1)%12,i*12+(j+1)%12,i*12+j))
    faces.append(tuple(range(11,-1,-1)));faces.append(tuple((len(points)-1)*12+j for j in range(12)))
    mesh=bpy.data.meshes.new("Curved tusk");mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new("Tusk_"+side,mesh);bpy.context.collection.objects.link(obj);mesh.materials.append(ivory)
    for p in mesh.polygons:p.use_smooth=True
    attach(obj,head)
    for rear,label in [(False,"Front"),(True,"Hind")]:
        y=.95 if rear else -.75
        hip=(sign*.53,y,1.88)
        knee=(sign*.55,y+(.12 if rear else 0),.96)
        ankle=(sign*.55,y,.27)
        upper=pivot(label+"Hip_"+side,hip)
        lower=pivot(label+"Knee_"+side,knee,upper)
        foot=pivot(label+"Hock_"+side,ankle,lower)
        attach(limb("Upper woolly leg",hip,knee,.37,.25,wool),upper)
        attach(limb("Lower woolly leg",knee,ankle,.25,.21,wool_dark),lower)
        attach(oval("Knee transition",knee,(.27,.28,.31),wool),lower)
        attach(oval("Ankle transition",ankle,(.23,.25,.24),wool_dark),foot)
        attach(oval("Foot",(sign*.55,y-.04,.18),(.25,.31,.18),wool_dark),foot)
        for j in [-1,0,1]:attach(oval("Toenail",(sign*.55+j*.12,y-.29,.12),(.055,.04,.07),hoof),foot)
trunk_points=[(0,-1.97,2.28),(0,-2.15,1.91),(0,-2.19,1.46),(0,-2.13,1.01),(0,-2.26,.66),(0,-2.49,.62)]
parent=head
for i in range(len(trunk_points)-1):
    a,b=trunk_points[i:i+2]
    joint=pivot("Trunk_"+str(i),a,parent)
    attach(limb("Trunk segment",a,b,.22-i*.026,.20-i*.026,wool_light),joint)
    attach(oval("Trunk joint",b,(.20-i*.026,)*3,wool_light),joint)
    parent=joint
tail=pivot("Tail",(0,1.42,2.0))
attach(limb("Tail",(0,1.42,2.0),(0,1.82,1.38),.09,.045,wool),tail)
attach(oval("Tail tuft",(0,1.82,1.35),(.09,.09,.18),wool_dark),tail)
# Layered tapered wool locks on the flank, shoulder and belly silhouette.
for sign in [-1,1]:
    for row in range(3):
        for i in range(9):
            y=-.93+i*.27
            x=sign*(.67+.07*(row==0))
            z=2.22-row*.29
            limb("Wool lock",(x,y,z),(x*1.06,y+.06,z-.42),.14,.015,wool_dark if (i+row)%3==0 else wool)
for sign in [-1,1]:
    attach(oval("Brow",(sign*.49,-1.72,2.61),(.075,.105,.045),wool_dark),head)
    attach(oval("Inner ear",(sign*.655,-1.35,2.48),(.055,.20,.29),wool_light),head)
attach(oval("Lower jaw",(0,-1.76,1.98),(.38,.38,.18),wool),head)
fur_sprays("Flank wool fringe",[(s*(.70+.035*r),-.95+i*.13,2.18-r*.25,.30+.07*r,.095) for s in [-1,1] for r in range(4) for i in range(17)],wool_dark)
fuse_body({"Barrel torso","Shoulder hump","Rump"},wool,.065)
bpy.ops.wm.save_as_mainfile(filepath=str((out/"mammoth-prototype.blend").resolve()))
bpy.ops.export_scene.gltf(filepath=str((out/"mammoth-prototype.glb").resolve()),export_format="GLB")
