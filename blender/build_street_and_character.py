"""
Builds and renders BOTH Stage 4 (City Street forward dolly) and Stage 5 (Character 180-deg Orbit)
in Blender 5.3 EEVEE with all 8 requested cinematic techniques:
  1. Procedural noise
  2. Soft box key light
  3. Bump mapping
  4. Instance scattering (Geometry Nodes drifting autumn leaves)
  5. Roughness variation
  6. Practical lights (warm glowing streetlamps + vehicle taillights)
  7. Volumetric clouds (3D Principled Volume clouds behind the skyline)
  8. Bloom + color grade (Compositor Glare Bloom + Morning Color Balance)

Saves:
  - studio-langit-pagi/blender/city_street.blend
  - studio-langit-pagi/blender/character_orbit.blend
Renders:
  - studio-langit-pagi/public/media/street-seq/frame_001..036.jpg
  - studio-langit-pagi/public/media/character-seq/frame_001..036.jpg
"""

import math
import os
import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
ASSETS_DIR = os.path.join(APP_DIR, "public", "assets")
STREET_SEQ_DIR = os.path.join(APP_DIR, "public", "media", "street-seq")
CHAR_SEQ_DIR = os.path.join(APP_DIR, "public", "media", "character-seq")
FRAME_COUNT = 36


def setup_base_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 88
    scene.frame_start = 1
    scene.frame_end = FRAME_COUNT

    eevee = scene.eevee
    if hasattr(eevee, "taa_render_samples"):
        eevee.taa_render_samples = 24
    if hasattr(eevee, "use_volumetric_shadows"):
        eevee.use_volumetric_shadows = True
    if hasattr(eevee, "volumetric_tile_size"):
        eevee.volumetric_tile_size = "4"
    if hasattr(eevee, "volumetric_samples"):
        eevee.volumetric_samples = 40
    if hasattr(eevee, "use_gtao"):
        eevee.use_gtao = True

    # World sky: rich tropical morning sky gradient
    world = bpy.data.worlds.new("LangitPagiWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.92, 0.72, 0.50, 1.0)
    e1 = ramp.color_ramp.elements.new(0.10)
    e1.color = (0.28, 0.56, 0.84, 1.0)
    ramp.color_ramp.elements[1].position = 0.45
    ramp.color_ramp.elements[1].color = (0.07, 0.22, 0.52, 1.0)
    bg.inputs["Strength"].default_value = 1.05
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    return scene


def upgrade_miku_materials(miku_objs):
    """Converts Miku's imported unlit glTF materials into physically-shaded Principled BSDF
    while preserving all original embedded PNG textures, applying:
    (1) Procedural Noise, (3) Bump Mapping, (5) Roughness Variation, and (6) Subtle Practical Accent Glow."""
    processed = set()
    for obj in miku_objs:
        # Enable smooth shading on all Miku meshes for cinematic lighting rolloff
        if obj.type == "MESH" and obj.data.polygons:
            obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
            obj.data.update()

        for slot in obj.material_slots:
            mat = slot.material
            if not mat or mat.name in processed:
                continue
            processed.add(mat.name)
            mat.use_nodes = True
            nt = mat.node_tree

            # Preserve original image texture & base color before rebuilding node tree
            img = None
            has_alpha_link = False
            for n in nt.nodes:
                if n.type == "TEX_IMAGE" and n.image:
                    img = n.image
                    if n.outputs["Alpha"].is_linked:
                        has_alpha_link = True
                    break

            nl = mat.name.lower()
            is_hair = "hair" in nl
            is_clothes = any(k in nl for k in ("cloth", "jacket", "coat", "body", "boot", "shoe", "ribbon", "tie", "acc"))
            is_face = any(k in nl for k in ("face", "skin", "head", "eye", "brow", "lash", "mouth"))

            nt.nodes.clear()
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
            nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

            tex_node = None
            if img is not None:
                tex_node = nt.nodes.new("ShaderNodeTexImage")
                tex_node.image = img
                nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
                if has_alpha_link or "eye" in nl or "lash" in nl or "brow" in nl:
                    nt.links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])
                    mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "HASHED"

            # (1) Procedural Noise + (3) Bump Mapping + (5) Roughness Variation tailored per part
            tc = nt.nodes.new("ShaderNodeTexCoord")
            mapping = nt.nodes.new("ShaderNodeMapping")
            noise = nt.nodes.new("ShaderNodeTexNoise")
            rr = nt.nodes.new("ShaderNodeValToRGB")
            bump = nt.nodes.new("ShaderNodeBump")

            if is_hair:
                # Silky stretched hair-strand procedural noise + glossy anime highlight coat
                mapping.inputs["Scale"].default_value = (12.0, 12.0, 1.8)
                noise.inputs["Scale"].default_value = 3.2
                noise.inputs["Detail"].default_value = 8.0
                noise.inputs["Roughness"].default_value = 0.55
                r_lo, r_hi, b_str, b_dist = 0.22, 0.48, 0.09, 0.005
                if "Coat Weight" in bsdf.inputs:
                    bsdf.inputs["Coat Weight"].default_value = 0.45
                    bsdf.inputs["Coat Roughness"].default_value = 0.18
                if "Specular IOR Level" in bsdf.inputs:
                    bsdf.inputs["Specular IOR Level"].default_value = 0.62
            elif is_face:
                # Soft luminous skin with gentle subsurface warmth, very delicate micro-roughness (no heavy bump on anime face)
                mapping.inputs["Scale"].default_value = (6.0, 6.0, 6.0)
                noise.inputs["Scale"].default_value = 8.0
                noise.inputs["Detail"].default_value = 4.0
                noise.inputs["Roughness"].default_value = 0.5
                r_lo, r_hi, b_str, b_dist = 0.44, 0.58, 0.012, 0.002
                if "Subsurface Weight" in bsdf.inputs:
                    bsdf.inputs["Subsurface Weight"].default_value = 0.18
                    bsdf.inputs["Subsurface Scale"].default_value = 0.015
                # Slight soft self-illumination keeps anime face luminous and never muddy in shadows
                if tex_node and "Emission Color" in bsdf.inputs and "Emission Strength" in bsdf.inputs:
                    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
                    bsdf.inputs["Emission Strength"].default_value = 0.14
            else:
                # Woven jacket fabric / straps / boots: crisp cloth weave procedural noise, bump, and roughness variation
                mapping.inputs["Scale"].default_value = (24.0, 24.0, 24.0)
                noise.inputs["Scale"].default_value = 2.6
                noise.inputs["Detail"].default_value = 9.0
                noise.inputs["Roughness"].default_value = 0.68
                r_lo, r_hi, b_str, b_dist = 0.36, 0.84, 0.16, 0.006
                if "Sheen Weight" in bsdf.inputs:
                    bsdf.inputs["Sheen Weight"].default_value = 0.35
                    bsdf.inputs["Sheen Roughness"].default_value = 0.55

            rr.color_ramp.elements[0].position = 0.25
            rr.color_ramp.elements[0].color = (r_lo, r_lo, r_lo, 1.0)
            rr.color_ramp.elements[1].position = 0.78
            rr.color_ramp.elements[1].color = (r_hi, r_hi, r_hi, 1.0)

            bump.inputs["Strength"].default_value = b_str
            bump.inputs["Distance"].default_value = b_dist

            nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
            nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], rr.inputs["Fac"])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(rr.outputs["Color"], bsdf.inputs["Roughness"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

            # Subtle color variation from procedural noise multiplied lightly over texture on clothes/hair
            if tex_node and (is_clothes or is_hair):
                mix_col = nt.nodes.new("ShaderNodeMix")
                mix_col.data_type = "RGBA"
                mix_col.blend_type = "SOFT_LIGHT"
                mix_col.inputs["Factor"].default_value = 0.14 if is_clothes else 0.10
                nt.links.new(tex_node.outputs["Color"], mix_col.inputs[6])
                nt.links.new(noise.outputs["Color"], mix_col.inputs[7])
                nt.links.new(mix_col.outputs[2], bsdf.inputs["Base Color"])

            print(f"[BLENDER] Upgraded Miku material '{mat.name}' (hair={is_hair}, face={is_face}, clothes={is_clothes}, tex={bool(img)})")


def enhance_imported_materials():
    """Adds (1) Procedural Noise, (3) Bump Mapping, and (5) Roughness Variation to imported GLB materials
    while preserving vertex colors (COLOR_0) and image textures."""
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        nl = mat.name.lower()

        # Practical emissive materials (lamps & taillights)
        if "emissive" in nl or "lamp" in nl or "tail" in nl:
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = 6.5
            continue

        # Skip Miku face/eye materials from bump so her anime face stays crisp
        if any(k in nl for k in ("eye", "material_0", "material_2", "skin")):
            bsdf.inputs["Roughness"].default_value = 0.45
            continue

        tc = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 14.0 if "road" in nl or "asphalt" in nl else 7.5
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Roughness"].default_value = 0.65

        # (5) Roughness variation
        rr = nt.nodes.new("ShaderNodeValToRGB")
        if "glass" in nl:
            r_lo, r_hi, b_str = 0.05, 0.18, 0.03
        elif "road" in nl or "asphalt" in nl:
            r_lo, r_hi, b_str = 0.35, 0.82, 0.22
        elif "foliage" in nl or "leaf" in nl:
            r_lo, r_hi, b_str = 0.45, 0.78, 0.08
        else:
            r_lo, r_hi, b_str = 0.42, 0.85, 0.14

        rr.color_ramp.elements[0].position = 0.25
        rr.color_ramp.elements[0].color = (r_lo, r_lo, r_lo, 1.0)
        rr.color_ramp.elements[1].position = 0.78
        rr.color_ramp.elements[1].color = (r_hi, r_hi, r_hi, 1.0)

        # (3) Bump mapping
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = b_str
        bump.inputs["Distance"].default_value = 0.02

        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], rr.inputs["Fac"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(rr.outputs["Color"], bsdf.inputs["Roughness"])
        if not bsdf.inputs["Normal"].is_linked:
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def add_volumetric_sky_clouds(scene):
    """(7) Towering 3D Volumetric Clouds behind the city skyline."""
    mat = bpy.data.materials.new("Mat_SkyVolumetricCloud")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (-1.0, -1.0, -1.0)
    mapping.inputs["Scale"].default_value = (2.0, 2.0, 2.0)
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "QUADRATIC_SPHERE"

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.8
    noise.inputs["Detail"].default_value = 7.0
    noise.inputs["Roughness"].default_value = 0.62

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.70
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    m1 = nt.nodes.new("ShaderNodeMath")
    m1.operation = "MULTIPLY"
    m2 = nt.nodes.new("ShaderNodeMath")
    m2.operation = "MULTIPLY"
    m2.inputs[1].default_value = 3.8

    vol.inputs["Color"].default_value = (1.0, 0.96, 0.91, 1.0)
    vol.inputs["Anisotropy"].default_value = 0.58

    nt.links.new(tc.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(grad.outputs["Fac"], m1.inputs[0])
    nt.links.new(ramp.outputs["Color"], m1.inputs[1])
    nt.links.new(m1.outputs["Value"], m2.inputs[0])
    nt.links.new(m2.outputs["Value"], vol.inputs["Density"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])

    # Note: In Blender Z-up, glTF -Z (down the avenue) maps to Blender +Y!
    cloud_specs = [
        ("VolCloud_MainCenter", (0.0, 74.0, 24.0), (36.0, 18.0, 18.0)),
        ("VolCloud_LeftTower", (-18.0, 82.0, 30.0), (32.0, 16.0, 16.0)),
        ("VolCloud_RightTower", (18.0, 80.0, 28.0), (32.0, 16.0, 16.0)),
        ("VolCloud_Peak", (2.0, 88.0, 38.0), (38.0, 18.0, 18.0)),
        ("VolCloud_OppositeA", (-8.0, -48.0, 20.0), (30.0, 15.0, 14.0)),
        ("VolCloud_OppositeB", (12.0, -52.0, 25.0), (34.0, 16.0, 15.0)),
    ]
    for name, loc, sc in cloud_specs:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        c = bpy.context.active_object
        c.name = name
        c.scale = sc
        bpy.ops.object.transform_apply(scale=True)
        c.data.materials.append(mat)


def add_lighting_and_practicals(scene):
    """(2) Soft Box Key Light + (6) Practical Streetlamp & Warm Accent Lights."""
    # Warm morning sun key light
    sun_d = bpy.data.lights.new("MorningSun_Key", type="SUN")
    sun_d.energy = 3.2
    sun_d.angle = math.radians(4.5)  # soft morning shadows
    sun_d.color = (1.0, 0.78, 0.52)
    sun_o = bpy.data.objects.new("MorningSun_Key", sun_d)
    scene.collection.objects.link(sun_o)
    sun_o.rotation_euler = (math.radians(52), math.radians(18), math.radians(-38))

    # Large Soft Box AREA Key Light bathing the street in warm morning light
    sb_d = bpy.data.lights.new("SoftBox_MorningKey", type="AREA")
    sb_d.shape = "RECTANGLE"
    sb_d.size = 18.0
    sb_d.size_y = 12.0
    sb_d.energy = 8500.0
    sb_d.color = (1.0, 0.80, 0.54)
    sb_o = bpy.data.objects.new("SoftBox_MorningKey", sb_d)
    scene.collection.objects.link(sb_o)
    sb_o.location = (10.0, 14.0, 18.0)
    sb_o.rotation_euler = (math.radians(54), 0.0, math.radians(145))

    # (6) Practical warm streetlamp lights along both sides of the boulevard
    for idx, (lx, ly) in enumerate([(-3.2, -4.0), (3.2, -4.0), (-3.2, 8.0), (3.2, 8.0), (-3.2, 22.0), (3.2, 22.0)]):
        pl = bpy.data.lights.new(f"Practical_StreetLamp_{idx}", type="POINT")
        pl.energy = 260.0
        pl.shadow_soft_size = 0.35
        pl.color = (1.0, 0.74, 0.42)
        po = bpy.data.objects.new(f"Practical_StreetLamp_{idx}", pl)
        scene.collection.objects.link(po)
        po.location = (lx, ly, 4.9)


def add_scattered_leaves(scene):
    """(4) Geometry Nodes Instance Scattering of golden-orange autumn leaves in the morning air."""
    mat_leaf = bpy.data.materials.new("Mat_ScatteredLeaf")
    mat_leaf.use_nodes = True
    bsdf = mat_leaf.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.92, 0.38, 0.08, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.55

    bpy.ops.mesh.primitive_plane_add(size=0.11, location=(0, 0, -40))
    leaf_proto = bpy.context.active_object
    leaf_proto.name = "Proto_AutumnLeaf"
    leaf_proto.scale = (1.0, 0.65, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    leaf_proto.data.materials.append(mat_leaf)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 8.0, 3.0))
    emitter = bpy.context.active_object
    emitter.name = "Scatter_MorningLeaves"
    emitter.scale = (9.0, 34.0, 3.8)
    bpy.ops.object.transform_apply(scale=True)

    mod = emitter.modifiers.new(name="LeafScatter", type="NODES")
    ng = bpy.data.node_groups.new("LeafScatterGeoNodes", "GeometryNodeTree")
    mod.node_group = ng
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    n_in = ng.nodes.new("NodeGroupInput")
    n_out = ng.nodes.new("NodeGroupOutput")
    n_dist = ng.nodes.new("GeometryNodeDistributePointsOnFaces")
    n_inst = ng.nodes.new("GeometryNodeInstanceOnPoints")
    n_obj = ng.nodes.new("GeometryNodeObjectInfo")
    n_rot = ng.nodes.new("FunctionNodeRandomValue")

    n_dist.inputs["Density"].default_value = 0.45
    n_dist.inputs["Seed"].default_value = 42
    n_obj.inputs["Object"].default_value = leaf_proto
    n_rot.data_type = "FLOAT_VECTOR"
    n_rot.inputs["Min"].default_value = (-3.14, -3.14, -3.14)
    n_rot.inputs["Max"].default_value = (3.14, 3.14, 3.14)

    ng.links.new(n_in.outputs["Geometry"], n_dist.inputs["Mesh"])
    ng.links.new(n_dist.outputs["Points"], n_inst.inputs["Points"])
    ng.links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    ng.links.new(n_rot.outputs["Value"], n_inst.inputs["Rotation"])
    ng.links.new(n_inst.outputs["Instances"], n_out.inputs["Geometry"])


def setup_compositor(scene):
    """(8) Compositor Bloom + Morning Color Grade."""
    try:
        scene.use_nodes = True
    except Exception:
        pass
    nt = getattr(scene, "compositing_node_group", None) or getattr(scene, "node_tree", None)
    if nt is None:
        nt = bpy.data.node_groups.new("LangitPagiCompositor", "CompositorNodeTree")
        if hasattr(scene, "compositing_node_group"):
            scene.compositing_node_group = nt
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    glare = nt.nodes.new("CompositorNodeGlare")
    if hasattr(glare, "glare_type"):
        try:
            glare.glare_type = "BLOOM"
        except Exception:
            glare.glare_type = "FOG_GLOW"
    if "Threshold" in glare.inputs:
        glare.inputs["Threshold"].default_value = 0.9
    if "Strength" in glare.inputs:
        glare.inputs["Strength"].default_value = 0.38

    cb = nt.nodes.new("CompositorNodeColorBalance")
    if hasattr(cb, "correction_method"):
        cb.correction_method = "LIFT_GAMMA_GAIN"
    if hasattr(cb, "lift"):
        cb.lift = (0.96, 0.98, 1.03)
    if hasattr(cb, "gamma"):
        cb.gamma = (1.02, 1.00, 0.97)
    if hasattr(cb, "gain"):
        cb.gain = (1.06, 1.01, 0.94)

    try:
        out = nt.nodes.new("CompositorNodeComposite")
    except Exception:
        if not any(s.in_out == "OUTPUT" for s in nt.interface.items_tree):
            nt.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        out = nt.nodes.new("NodeGroupOutput")

    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], cb.inputs["Image"])
    nt.links.new(cb.outputs["Image"], out.inputs[0])


def look_at_euler(cam_pos, target_pos):
    direction = Vector(target_pos) - Vector(cam_pos)
    return direction.to_track_quat("-Z", "Y").to_euler()


def build_and_render_street():
    print("[BLENDER] Building Stage 4: City Street...")
    scene = setup_base_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_DIR, "buildings.glb"))
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_DIR, "scene-elements.glb"))
    enhance_imported_materials()
    add_volumetric_sky_clouds(scene)
    add_lighting_and_practicals(scene)
    add_scattered_leaves(scene)
    setup_compositor(scene)

    cam_d = bpy.data.cameras.new("StreetCam")
    cam_d.lens = 28.0
    cam_d.clip_end = 260.0
    cam_o = bpy.data.objects.new("StreetCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    # In Blender Z-up, glTF (x, y, z) imported as (x, -z, y) -> avenue runs along +Y!
    for f in range(1, FRAME_COUNT + 1):
        p = (f - 1) / (FRAME_COUNT - 1)
        pos = (math.sin(p * math.pi) * 0.35, -10.5 + p * 26.0, 3.4 + p * 1.1)
        tgt = (0.0, 28.0 + p * 26.0, 4.6 + p * 2.0)
        scene.frame_set(f)
        cam_o.location = pos
        cam_o.rotation_euler = look_at_euler(pos, tgt)
        cam_o.keyframe_insert(data_path="location", frame=f)
        cam_o.keyframe_insert(data_path="rotation_euler", frame=f)

    blend_path = os.path.join(SCRIPT_DIR, "city_street.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLENDER] Saved {blend_path}")

    os.makedirs(STREET_SEQ_DIR, exist_ok=True)
    for f in range(1, FRAME_COUNT + 1):
        scene.frame_set(f)
        scene.render.filepath = os.path.join(STREET_SEQ_DIR, f"frame_{f:03d}.jpg")
        bpy.ops.render.render(write_still=True)
    print(f"[BLENDER] Rendered {FRAME_COUNT} City Street frames.")


def build_and_render_character():
    print("[BLENDER] Building Stage 5: Character Orbit...")
    scene = setup_base_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_DIR, "buildings.glb"))
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_DIR, "scene-elements.glb"))

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_DIR, "miku.glb"))
    miku_objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]

    # Place Miku on the sunlit avenue at Blender (-1.85, -5.4, 0.14) facing +Y (down avenue)
    mx, my, mz = -1.85, -5.4, 0.14
    miku_root = bpy.data.objects.new("MikuRoot", None)
    scene.collection.objects.link(miku_root)
    miku_root.location = (mx, my, mz)

    # Animated wind empty driving Displace modifier on Miku's Hair & Clothes!
    wind_empty = bpy.data.objects.new("WindDriver", None)
    scene.collection.objects.link(wind_empty)
    wind_empty.location = (0.0, 0.0, 0.0)
    wind_empty.keyframe_insert(data_path="location", frame=1)
    wind_empty.location = (1.6, 1.2, 0.4)
    wind_empty.keyframe_insert(data_path="location", frame=FRAME_COUNT)

    wind_tex = bpy.data.textures.new("BreezeTex", type="CLOUDS")
    wind_tex.noise_scale = 0.45

    for o in miku_objs:
        o.parent = miku_root
        mnames = " ".join((m.name.lower() if m else "") for m in o.data.materials)
        if "hair" in mnames or "clothes" in mnames:
            # Vertex group pinning crown/shoulders & boots so only hanging hair & jacket hem flutter!
            vg = o.vertex_groups.new(name="WindMask")
            is_hair = "hair" in mnames
            for v in o.data.vertices:
                z = v.co.z
                if is_hair:
                    w = max(0.0, min(1.0, (1.46 - z) / 0.72))
                    w = w * w
                else:
                    top_p = max(0.0, min(1.0, (1.28 - z) / 0.34))
                    bot_p = max(0.0, min(1.0, (z - 0.56) / 0.16))
                    w = top_p * top_p * bot_p * 0.65
                if w > 0.01:
                    vg.add([v.index], w, "REPLACE")
            disp = o.modifiers.new(name="MorningBreeze", type="DISPLACE")
            disp.texture = wind_tex
            disp.texture_coords = "OBJECT"
            disp.texture_coords_object = wind_empty
            disp.vertex_group = "WindMask"
            disp.strength = 0.065 if is_hair else 0.035

    enhance_imported_materials()
    upgrade_miku_materials(miku_objs)
    add_volumetric_sky_clouds(scene)
    add_lighting_and_practicals(scene)
    add_scattered_leaves(scene)
    setup_compositor(scene)

    # (2) Dedicated Soft Box Key Light + Golden Rim Light + Cool Sky Fill for Miku
    miku_key = bpy.data.lights.new("MikuSoftBox_Key", type="AREA")
    miku_key.shape = "RECTANGLE"
    miku_key.size = 2.8
    miku_key.size_y = 2.4
    miku_key.energy = 90.0
    miku_key.color = (1.0, 0.86, 0.68)
    mko = bpy.data.objects.new("MikuSoftBox_Key", miku_key)
    scene.collection.objects.link(mko)
    mko.location = (mx + 2.1, my + 2.4, mz + 2.6)
    mko.rotation_euler = look_at_euler(mko.location, (mx, my, mz + 1.32))

    # Golden morning rim light grazing her aqua hair & jacket shoulders (triggers bloom!)
    miku_rim = bpy.data.lights.new("MikuGolden_Rim", type="AREA")
    miku_rim.shape = "RECTANGLE"
    miku_rim.size = 2.2
    miku_rim.size_y = 1.6
    miku_rim.energy = 140.0
    miku_rim.color = (1.0, 0.72, 0.40)
    mro = bpy.data.objects.new("MikuGolden_Rim", miku_rim)
    scene.collection.objects.link(mro)
    mro.location = (mx - 1.9, my - 2.1, mz + 2.5)
    mro.rotation_euler = look_at_euler(mro.location, (mx, my, mz + 1.38))

    # Cool morning sky fill bounce so jacket folds & face shadows stay crisp and colorful
    miku_fill = bpy.data.lights.new("MikuSky_Fill", type="AREA")
    miku_fill.shape = "RECTANGLE"
    miku_fill.size = 3.6
    miku_fill.size_y = 2.6
    miku_fill.energy = 42.0
    miku_fill.color = (0.58, 0.80, 1.0)
    mfo = bpy.data.objects.new("MikuSky_Fill", miku_fill)
    scene.collection.objects.link(mfo)
    mfo.location = (mx - 2.4, my + 1.8, mz + 1.9)
    mfo.rotation_euler = look_at_euler(mfo.location, (mx, my, mz + 1.25))

    # (6) Warm practical streetlamp bounce light just above & beside Miku
    miku_prac = bpy.data.lights.new("MikuPractical_Accent", type="POINT")
    miku_prac.energy = 38.0
    miku_prac.color = (1.0, 0.78, 0.48)
    miku_prac.shadow_soft_size = 0.55
    mpo = bpy.data.objects.new("MikuPractical_Accent", miku_prac)
    scene.collection.objects.link(mpo)
    mpo.location = (mx + 1.2, my - 0.8, mz + 2.3)

    cam_d = bpy.data.cameras.new("CharacterOrbitCam")
    cam_d.lens = 36.0
    cam_d.clip_end = 260.0
    cam_o = bpy.data.objects.new("CharacterOrbitCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    # 180-deg waist-height arc from behind Miku (-Y) around street side (+X) to front (+Y), tilted upward!
    for f in range(1, FRAME_COUNT + 1):
        p = (f - 1) / (FRAME_COUNT - 1)
        angle = math.pi * (1.0 - p)  # PI (behind) -> PI/2 (side) -> 0 (front)
        radius = 2.15 - p * 0.28
        cx = mx + math.sin(angle) * radius
        cy = my + math.cos(angle) * radius
        cz = mz + 0.94
        pos = (cx, cy, cz)
        tgt = (mx, my, mz + 1.40 + p * 0.14)
        scene.frame_set(f)
        cam_o.location = pos
        cam_o.rotation_euler = look_at_euler(pos, tgt)
        cam_o.keyframe_insert(data_path="location", frame=f)
        cam_o.keyframe_insert(data_path="rotation_euler", frame=f)

    blend_path = os.path.join(SCRIPT_DIR, "character_orbit.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLENDER] Saved {blend_path}")

    os.makedirs(CHAR_SEQ_DIR, exist_ok=True)
    for f in range(1, FRAME_COUNT + 1):
        scene.frame_set(f)
        scene.render.filepath = os.path.join(CHAR_SEQ_DIR, f"frame_{f:03d}.jpg")
        bpy.ops.render.render(write_still=True)
    print(f"[BLENDER] Rendered {FRAME_COUNT} Character Orbit frames.")


if __name__ == "__main__":
    import sys
    if "--character-only" not in sys.argv:
        build_and_render_street()
    build_and_render_character()
