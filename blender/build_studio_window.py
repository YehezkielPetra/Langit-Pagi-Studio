"""
Builds a cinematic Studio Langit Pagi window fly-through scene in Blender 5.3
and renders a 36-frame scroll-scrubbed sequence for the web app.

Implements all 8 requested Blender techniques:
  1. Procedural noise (ShaderNodeTexNoise + ShaderNodeTexWave)
  2. Soft box key light (large warm morning AREA softbox + sky fill)
  3. Bump mapping (ShaderNodeBump driven by procedural textures)
  4. Instance scattering (Geometry Nodes DistributePointsOnFaces + InstanceOnPoints)
  5. Roughness variation (Noise -> ColorRamp -> Principled BSDF Roughness)
  6. Practical lights (glowing animation lightbox, brass desk lamp, ceiling pendant)
  7. Volumetric clouds (3D Principled Volume clouds outside the opposite window)
  8. Bloom + color grade (Compositor Glare Bloom + Color Balance)
"""

import math
import os
import sys

import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
BLEND_OUT = os.path.join(SCRIPT_DIR, "studio_window.blend")
SEQ_OUT_DIR = os.path.join(APP_DIR, "public", "media", "window-seq")
FRAME_COUNT = 36


def reset_scene():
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

    # EEVEE quality settings (fast & lush volumetric + soft shadows)
    eevee = scene.eevee
    if hasattr(eevee, "taa_render_samples"):
        eevee.taa_render_samples = 32
    if hasattr(eevee, "use_volumetric_shadows"):
        eevee.use_volumetric_shadows = True
    if hasattr(eevee, "volumetric_tile_size"):
        eevee.volumetric_tile_size = "4"
    if hasattr(eevee, "volumetric_samples"):
        eevee.volumetric_samples = 48
    if hasattr(eevee, "use_gtao"):
        eevee.use_gtao = True

    return scene


def setup_world_sky(scene):
    world = bpy.data.worlds.new("LangitPagiMorningWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")

    # Rich tropical morning sky gradient: warm peach horizon -> vivid sky blue -> deep cerulean zenith
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.90, 0.68, 0.48, 1.0)
    e1 = ramp.color_ramp.elements.new(0.08)
    e1.color = (0.20, 0.50, 0.82, 1.0)
    ramp.color_ramp.elements[1].position = 0.42
    ramp.color_ramp.elements[1].color = (0.04, 0.16, 0.44, 1.0)

    bg.inputs["Strength"].default_value = 0.88

    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_procedural_material(
    name,
    color_a,
    color_b,
    noise_scale=6.0,
    noise_detail=8.0,
    rough_min=0.35,
    rough_max=0.78,
    bump_strength=0.14,
    bump_scale=12.0,
    wood_wave=False,
    metallic=0.0,
):
    """Creates a PBR material with (1) Procedural Noise, (3) Bump Mapping, and (5) Roughness Variation."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    if wood_wave:
        mapping.inputs["Scale"].default_value = (1.0, 5.5, 1.0)

    # 1. Procedural noise (or wave + noise for wood grain)
    noise_col = nt.nodes.new("ShaderNodeTexNoise")
    noise_col.inputs["Scale"].default_value = noise_scale
    noise_col.inputs["Detail"].default_value = noise_detail
    noise_col.inputs["Roughness"].default_value = 0.62

    col_ramp = nt.nodes.new("ShaderNodeValToRGB")
    col_ramp.color_ramp.elements[0].position = 0.25
    col_ramp.color_ramp.elements[0].color = (*color_a, 1.0)
    col_ramp.color_ramp.elements[1].position = 0.78
    col_ramp.color_ramp.elements[1].color = (*color_b, 1.0)

    # 5. Roughness variation (independent noise -> ColorRamp -> Roughness)
    noise_rough = nt.nodes.new("ShaderNodeTexNoise")
    noise_rough.inputs["Scale"].default_value = noise_scale * 1.45
    noise_rough.inputs["Detail"].default_value = 6.0
    rough_ramp = nt.nodes.new("ShaderNodeValToRGB")
    rough_ramp.color_ramp.elements[0].position = 0.2
    rough_ramp.color_ramp.elements[0].color = (rough_min, rough_min, rough_min, 1.0)
    rough_ramp.color_ramp.elements[1].position = 0.8
    rough_ramp.color_ramp.elements[1].color = (rough_max, rough_max, rough_max, 1.0)

    # 3. Bump mapping (high-frequency procedural noise -> Bump -> Normal)
    noise_bump = nt.nodes.new("ShaderNodeTexNoise")
    noise_bump.inputs["Scale"].default_value = bump_scale
    noise_bump.inputs["Detail"].default_value = 10.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.02

    bsdf.inputs["Metallic"].default_value = metallic

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    if wood_wave:
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.inputs["Scale"].default_value = 1.6
        wave.inputs["Distortion"].default_value = 4.0
        wave.inputs["Detail"].default_value = 8.0
        nt.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], col_ramp.inputs["Fac"])
        nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    else:
        nt.links.new(mapping.outputs["Vector"], noise_col.inputs["Vector"])
        nt.links.new(noise_col.outputs["Fac"], col_ramp.inputs["Fac"])
        nt.links.new(mapping.outputs["Vector"], noise_bump.inputs["Vector"])
        nt.links.new(noise_bump.outputs["Fac"], bump.inputs["Height"])

    nt.links.new(mapping.outputs["Vector"], noise_rough.inputs["Vector"])
    nt.links.new(noise_rough.outputs["Fac"], rough_ramp.inputs["Fac"])

    nt.links.new(col_ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(rough_ramp.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_emissive_material(name, color, strength=5.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_volumetric_cloud_material(name):
    """(7) True 3D Volumetric Cloud material using Principled Volume + 3D Noise + Spherical Gradient."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    # Spherical falloff centered at object origin so cloud volume fades smoothly at edges
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (-0.5, -0.5, -0.5)
    mapping.inputs["Scale"].default_value = (2.0, 2.0, 2.0)

    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "QUADRATIC_SPHERE"

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.6
    noise.inputs["Detail"].default_value = 7.0
    noise.inputs["Roughness"].default_value = 0.6

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.34
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    mult1 = nt.nodes.new("ShaderNodeMath")
    mult1.operation = "MULTIPLY"
    mult2 = nt.nodes.new("ShaderNodeMath")
    mult2.operation = "MULTIPLY"
    mult2.inputs[1].default_value = 4.6  # Rich, crisp 3D volumetric cloud density

    vol.inputs["Color"].default_value = (1.0, 0.97, 0.93, 1.0)
    vol.inputs["Anisotropy"].default_value = 0.62

    nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(grad.outputs["Fac"], mult1.inputs[0])
    nt.links.new(ramp.outputs["Color"], mult1.inputs[1])
    nt.links.new(mult1.outputs["Value"], mult2.inputs[0])
    nt.links.new(mult2.outputs["Value"], vol.inputs["Density"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return mat


def add_box(name, loc, scale, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_wall_with_window(prefix, y_pos, wall_w, wall_h, thickness, win_w, win_h, win_cz, mat_wall, mat_frame, add_mullions=False):
    """Builds a solid wall with a crisp rectangular window opening + dark wooden frame & sill."""
    left_w = (wall_w - win_w) * 0.5
    bot_h = win_cz - win_h * 0.5
    top_h = wall_h - (win_cz + win_h * 0.5)

    # Bottom, Top, Left, Right wall segments
    if bot_h > 0.01:
        add_box(f"{prefix}_Bottom", (0, y_pos, bot_h * 0.5), (wall_w, thickness, bot_h), mat_wall)
    if top_h > 0.01:
        add_box(f"{prefix}_Top", (0, y_pos, wall_h - top_h * 0.5), (wall_w, thickness, top_h), mat_wall)
    add_box(f"{prefix}_Left", (-win_w * 0.5 - left_w * 0.5, y_pos, win_cz), (left_w, thickness, win_h), mat_wall)
    add_box(f"{prefix}_Right", (win_w * 0.5 + left_w * 0.5, y_pos, win_cz), (left_w, thickness, win_h), mat_wall)

    # Dark wood window frame members + sill
    ft = 0.09
    fd = thickness + 0.06
    add_box(f"{prefix}_FrameTop", (0, y_pos, win_cz + win_h * 0.5 - ft * 0.5), (win_w, fd, ft), mat_frame)
    add_box(f"{prefix}_FrameBot", (0, y_pos, win_cz - win_h * 0.5 + ft * 0.5), (win_w, fd, ft), mat_frame)
    add_box(f"{prefix}_FrameL", (-win_w * 0.5 + ft * 0.5, y_pos, win_cz), (ft, fd, win_h), mat_frame)
    add_box(f"{prefix}_FrameR", (win_w * 0.5 - ft * 0.5, y_pos, win_cz), (ft, fd, win_h), mat_frame)
    add_box(f"{prefix}_Sill", (0, y_pos, win_cz - win_h * 0.5 - 0.03), (win_w + 0.24, fd + 0.14, 0.07), mat_frame)

    if add_mullions:
        add_box(f"{prefix}_MullionV", (0, y_pos, win_cz), (0.045, fd * 0.65, win_h), mat_frame)
        add_box(f"{prefix}_MullionH", (0, y_pos, win_cz + 0.08), (win_w, fd * 0.65, 0.045), mat_frame)


def add_instance_scattering(name, emitter_obj, instance_obj, density=18.0, seed=7, scale_min=0.7, scale_max=1.35):
    """(4) Geometry Nodes Instance Scattering (DistributePointsOnFaces + InstanceOnPoints)."""
    mod = emitter_obj.modifiers.new(name=name, type="NODES")
    ng = bpy.data.node_groups.new(name=f"{name}_GeoNodes", type="GeometryNodeTree")
    mod.node_group = ng

    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    n_in = ng.nodes.new("NodeGroupInput")
    n_out = ng.nodes.new("NodeGroupOutput")
    n_dist = ng.nodes.new("GeometryNodeDistributePointsOnFaces")
    n_inst = ng.nodes.new("GeometryNodeInstanceOnPoints")
    n_obj = ng.nodes.new("GeometryNodeObjectInfo")
    n_rand_rot = ng.nodes.new("FunctionNodeRandomValue")
    n_rand_scale = ng.nodes.new("FunctionNodeRandomValue")
    n_join = ng.nodes.new("GeometryNodeJoinGeometry")

    n_dist.inputs["Density"].default_value = density
    n_dist.inputs["Seed"].default_value = seed

    n_obj.inputs["Object"].default_value = instance_obj
    n_obj.transform_space = "RELATIVE"

    n_rand_rot.data_type = "FLOAT_VECTOR"
    n_rand_rot.inputs["Min"].default_value = (0.0, 0.0, -3.14)
    n_rand_rot.inputs["Max"].default_value = (0.0, 0.0, 3.14)
    n_rand_rot.inputs["Seed"].default_value = seed + 3

    n_rand_scale.data_type = "FLOAT"
    n_rand_scale.inputs["Min"].default_value = scale_min
    n_rand_scale.inputs["Max"].default_value = scale_max
    n_rand_scale.inputs["Seed"].default_value = seed + 9

    ng.links.new(n_in.outputs["Geometry"], n_dist.inputs["Mesh"])
    ng.links.new(n_dist.outputs["Points"], n_inst.inputs["Points"])
    ng.links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    ng.links.new(n_rand_rot.outputs["Value"], n_inst.inputs["Rotation"])
    ng.links.new(n_rand_scale.outputs["Value"], n_inst.inputs["Scale"])
    ng.links.new(n_inst.outputs["Instances"], n_join.inputs["Geometry"])
    ng.links.new(n_join.outputs["Geometry"], n_out.inputs["Geometry"])


def setup_compositor_bloom_grade(scene):
    """(8) Compositor Bloom (Glare) + Morning Color Grade (Color Balance)."""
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
        glare.inputs["Threshold"].default_value = 0.85
    elif hasattr(glare, "threshold"):
        glare.threshold = 0.85
    if "Strength" in glare.inputs:
        glare.inputs["Strength"].default_value = 0.45
    elif hasattr(glare, "mix"):
        glare.mix = -0.35

    cb = nt.nodes.new("CompositorNodeColorBalance")
    if hasattr(cb, "correction_method"):
        cb.correction_method = "LIFT_GAMMA_GAIN"
    # Warm morning cream-orange highlights, rich cool sky-blue shadows
    if hasattr(cb, "lift"):
        cb.lift = (0.94, 0.97, 1.04)
    if hasattr(cb, "gamma"):
        cb.gamma = (1.01, 0.99, 0.96)
    if hasattr(cb, "gain"):
        cb.gain = (1.08, 1.01, 0.92)

    # Output node (Blender 5.x uses GroupOutput or CompositorNodeComposite)
    out = None
    try:
        out = nt.nodes.new("CompositorNodeComposite")
    except Exception:
        if not any(s.in_out == "OUTPUT" for s in nt.interface.items_tree):
            nt.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        out = nt.nodes.new("NodeGroupOutput")

    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], cb.inputs["Image"])
    nt.links.new(cb.outputs["Image"], out.inputs[0])


def build_scene():
    scene = reset_scene()
    setup_world_sky(scene)

    # Materials with (1) Procedural Noise, (3) Bump Mapping, (5) Roughness Variation
    mat_exterior = make_procedural_material(
        "Mat_ExteriorStucco", (0.52, 0.36, 0.22), (0.68, 0.52, 0.36),
        noise_scale=4.5, rough_min=0.65, rough_max=0.92, bump_strength=0.22, bump_scale=18.0
    )
    mat_wall = make_procedural_material(
        "Mat_InteriorPlaster", (0.58, 0.48, 0.36), (0.72, 0.62, 0.50),
        noise_scale=5.0, rough_min=0.58, rough_max=0.88, bump_strength=0.14, bump_scale=16.0
    )
    mat_floor = make_procedural_material(
        "Mat_HoneyWoodFloor", (0.28, 0.15, 0.07), (0.42, 0.24, 0.12),
        noise_scale=3.5, rough_min=0.22, rough_max=0.56, bump_strength=0.16, bump_scale=14.0, wood_wave=True
    )
    mat_frame = make_procedural_material(
        "Mat_DarkWoodFrame", (0.05, 0.03, 0.02), (0.10, 0.06, 0.04),
        noise_scale=6.0, rough_min=0.30, rough_max=0.62, bump_strength=0.12, bump_scale=20.0, wood_wave=True
    )
    mat_desk = make_procedural_material(
        "Mat_DraftingDesk", (0.36, 0.21, 0.10), (0.48, 0.30, 0.15),
        noise_scale=4.0, rough_min=0.24, rough_max=0.52, bump_strength=0.10, bump_scale=14.0, wood_wave=True
    )
    mat_brass = make_procedural_material(
        "Mat_LampBrass", (0.72, 0.44, 0.14), (0.90, 0.64, 0.26),
        noise_scale=8.0, rough_min=0.18, rough_max=0.40, bump_strength=0.05, metallic=0.88
    )
    mat_mug = make_procedural_material(
        "Mat_OrangeMug", (0.78, 0.26, 0.06), (0.92, 0.40, 0.14),
        noise_scale=10.0, rough_min=0.08, rough_max=0.24, bump_strength=0.04
    )
    mat_pencil = make_procedural_material(
        "Mat_BluePencil", (0.10, 0.28, 0.58), (0.22, 0.46, 0.78),
        noise_scale=12.0, rough_min=0.35, rough_max=0.65, bump_strength=0.05
    )
    mat_lightbox = make_emissive_material("Mat_LightboxGlow", (1.0, 0.94, 0.80), strength=4.2)
    mat_bulb = make_emissive_material("Mat_PracticalBulb", (1.0, 0.74, 0.36), strength=18.0)
    mat_mote = make_emissive_material("Mat_SunbeamDustMote", (1.0, 0.92, 0.72), strength=3.2)
    mat_cloud = make_volumetric_cloud_material("Mat_VolumetricMorningCloud")

    # Architecture: Studio room along +Y from y=0.0 (entry exterior wall) to y=6.2 (opposite sky window)
    room_w, room_l, room_h = 6.2, 6.2, 3.8
    # Entry exterior wall with big window (y=0.0)
    add_wall_with_window("EntryWall", 0.0, 12.0, 7.0, 0.28, 2.8, 2.6, 1.85, mat_exterior, mat_frame, add_mullions=False)
    # Opposite sky wall with 4-pane window (y=room_l)
    add_wall_with_window("FarWall", room_l, room_w + 0.6, room_h + 0.6, 0.24, 2.3, 2.0, 1.85, mat_wall, mat_frame, add_mullions=True)
    # Side walls, floor, ceiling
    add_box("StudioFloor", (0, room_l * 0.5, -0.1), (room_w, room_l + 0.4, 0.2), mat_floor)
    add_box("StudioCeiling", (0, room_l * 0.5, room_h + 0.1), (room_w, room_l + 0.4, 0.2), mat_wall)
    add_box("LeftWall", (-room_w * 0.5 - 0.1, room_l * 0.5, room_h * 0.5), (0.2, room_l + 0.4, room_h), mat_wall)
    add_box("RightWall", (room_w * 0.5 + 0.1, room_l * 0.5, room_h * 0.5), (0.2, room_l + 0.4, room_h), mat_wall)

    # Drafting Desk + Lightbox + Practical Brass Desk Lamp + Orange Mug
    desk_y = 4.35
    add_box("DraftingDeskTop", (0.0, desk_y, 0.84), (2.25, 1.05, 0.08), mat_desk)
    for lx in (-0.98, 0.98):
        for ly in (desk_y - 0.42, desk_y + 0.42):
            add_box(f"DeskLeg_{lx:.1f}_{ly:.1f}", (lx, ly, 0.41), (0.08, 0.08, 0.82), mat_frame)

    # Glowing Animation Lightbox tilted slightly on the desk (Practical Light #1)
    add_box("LightboxFrame", (0.0, desk_y, 0.90), (1.06, 0.68, 0.045), mat_frame, rot=(math.radians(-6), 0, 0))
    add_box("LightboxGlowPanel", (0.0, desk_y, 0.922), (0.96, 0.58, 0.015), mat_lightbox, rot=(math.radians(-6), 0, 0))

    # Orange Coffee Mug
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.055, depth=0.12, location=(0.76, desk_y - 0.18, 0.94))
    mug = bpy.context.active_object
    mug.name = "MorningMug"
    mug.data.materials.append(mat_mug)

    # Brass Desk Lamp (Practical Light #2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.09, depth=0.025, location=(0.86, desk_y + 0.25, 0.89))
    bpy.context.active_object.data.materials.append(mat_brass)
    add_box("DeskLampArm", (0.86, desk_y + 0.25, 1.14), (0.025, 0.025, 0.48), mat_brass, rot=(0, math.radians(-16), 0))
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.14, radius2=0.04, depth=0.16, location=(0.74, desk_y + 0.22, 1.35), rotation=(0, math.radians(24), 0))
    bpy.context.active_object.data.materials.append(mat_brass)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.045, location=(0.72, desk_y + 0.22, 1.30))
    bpy.context.active_object.data.materials.append(mat_bulb)

    # Left Wall Storyboard Pin-Up Board (matching the reference sketch!)
    add_box("StoryboardBoard", (-1.85, room_l - 0.16, 2.25), (0.72, 0.04, 0.86), mat_desk)
    pin_colors = [
        ("PinBlue", (0.28, 0.55, 0.82)),
        ("PinOrange", (0.90, 0.48, 0.20)),
        ("PinCream", (0.94, 0.89, 0.80)),
        ("PinSky", (0.45, 0.72, 0.90)),
    ]
    for idx, (pname, pcol) in enumerate(pin_colors):
        pm = make_procedural_material(pname, pcol, pcol, rough_min=0.7, rough_max=0.85, bump_strength=0.02)
        px = -2.01 + (idx % 2) * 0.32
        pz = 2.44 - (idx // 2) * 0.38
        add_box(f"StoryboardCard_{idx}", (px, room_l - 0.19, pz), (0.26, 0.015, 0.30), pm)

    # (4) Instance Scattering via Geometry Nodes:
    # 4a. Scattered colored pencils on the desk surface
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.006, depth=0.18, location=(0, 0, -20), rotation=(0, math.radians(90), 0))
    pencil_proto = bpy.context.active_object
    pencil_proto.name = "Proto_Pencil"
    pencil_proto.data.materials.append(mat_pencil)

    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(-0.72, desk_y, 0.885))
    pencil_emitter = bpy.context.active_object
    pencil_emitter.name = "Scatter_DeskPencils"
    pencil_emitter.scale = (0.45, 0.55, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    add_instance_scattering("ScatterPencils", pencil_emitter, pencil_proto, density=26.0, seed=11, scale_min=0.85, scale_max=1.15)

    # 4b. Scattered floating golden dust motes in the sunlit studio air
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.009, location=(0, 0, -20))
    mote_proto = bpy.context.active_object
    mote_proto.name = "Proto_DustMote"
    mote_proto.data.materials.append(mat_mote)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 3.2, 1.75))
    mote_emitter = bpy.context.active_object
    mote_emitter.name = "Scatter_SunbeamDust"
    mote_emitter.scale = (3.4, 3.6, 1.6)
    bpy.ops.object.transform_apply(scale=True)
    add_instance_scattering("ScatterDust", mote_emitter, mote_proto, density=5.5, seed=29, scale_min=0.5, scale_max=1.45)

    # (2) Soft Box Key Light (large warm morning AREA softbox streaming through the opposite window)
    key_data = bpy.data.lights.new("SoftBox_MorningKey", type="AREA")
    key_data.shape = "RECTANGLE"
    key_data.size = 4.2
    key_data.size_y = 3.0
    key_data.energy = 680.0
    key_data.color = (1.0, 0.74, 0.46)
    key_obj = bpy.data.objects.new("SoftBox_MorningKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (1.8, room_l + 3.2, 3.6)
    key_obj.rotation_euler = (math.radians(56), 0.0, math.radians(156))

    # Subtle cool morning sky fill softbox from entry side
    fill_data = bpy.data.lights.new("SoftBox_SkyFill", type="AREA")
    fill_data.shape = "RECTANGLE"
    fill_data.size = 4.0
    fill_data.size_y = 3.0
    fill_data.energy = 60.0
    fill_data.color = (0.52, 0.76, 1.0)
    fill_obj = bpy.data.objects.new("SoftBox_SkyFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (-1.6, -2.8, 2.4)
    fill_obj.rotation_euler = (math.radians(78), 0.0, math.radians(-22))

    # (6) Practical Lights: Lightbox glow fill + Brass Desk Lamp warm pool + subtle Ceiling Pendant
    lb_light = bpy.data.lights.new("Practical_LightboxArea", type="AREA")
    lb_light.shape = "RECTANGLE"
    lb_light.size = 0.92
    lb_light.size_y = 0.54
    lb_light.energy = 18.0
    lb_light.color = (1.0, 0.95, 0.84)
    lb_obj = bpy.data.objects.new("Practical_LightboxArea", lb_light)
    scene.collection.objects.link(lb_obj)
    lb_obj.location = (0.0, desk_y, 0.96)
    lb_obj.rotation_euler = (math.radians(174), 0.0, 0.0)

    lamp_light = bpy.data.lights.new("Practical_DeskLamp", type="POINT")
    lamp_light.energy = 55.0
    lamp_light.shadow_soft_size = 0.12
    lamp_light.color = (1.0, 0.66, 0.30)
    lamp_obj = bpy.data.objects.new("Practical_DeskLamp", lamp_light)
    scene.collection.objects.link(lamp_obj)
    lamp_obj.location = (0.68, desk_y + 0.18, 1.24)

    pendant_light = bpy.data.lights.new("Practical_CeilingPendant", type="POINT")
    pendant_light.energy = 28.0
    pendant_light.shadow_soft_size = 0.35
    pendant_light.color = (1.0, 0.84, 0.62)
    pendant_obj = bpy.data.objects.new("Practical_CeilingPendant", pendant_light)
    scene.collection.objects.link(pendant_obj)
    pendant_obj.location = (0.0, 2.8, 3.35)

    # (7) Volumetric Clouds outside the opposite window in the morning sky
    cloud_specs = [
        ("VolCloud_Hero", (0.6, 15.5, 2.8), (6.5, 3.6, 2.9)),
        ("VolCloud_Left", (-4.8, 18.0, 3.6), (5.8, 3.2, 2.6)),
        ("VolCloud_Right", (5.4, 17.2, 2.2), (5.5, 3.0, 2.5)),
        ("VolCloud_High", (-1.2, 21.5, 5.4), (7.5, 3.8, 3.2)),
        ("VolCloud_Low", (2.4, 13.8, 1.2), (4.8, 2.6, 2.1)),
    ]
    for cname, cloc, cscale in cloud_specs:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=cloc)
        cobj = bpy.context.active_object
        cobj.name = cname
        cobj.scale = cscale
        bpy.ops.object.transform_apply(scale=True)
        cobj.data.materials.append(mat_cloud)

    # Animated Camera flying straight from outside entry window -> across studio desk -> out opposite window!
    cam_data = bpy.data.cameras.new("FlythroughCamera")
    cam_data.lens = 30.0
    cam_data.clip_start = 0.05
    cam_data.clip_end = 120.0
    cam_obj = bpy.data.objects.new("FlythroughCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    keyframes = [
        (1, (0.0, -4.35, 1.85), (math.radians(90), 0.0, 0.0)),
        (12, (0.0, 0.35, 1.78), (math.radians(88), 0.0, 0.0)),
        (22, (0.0, 3.05, 1.56), (math.radians(84), 0.0, 0.0)),
        (30, (0.0, 5.45, 1.84), (math.radians(92), 0.0, 0.0)),
        (FRAME_COUNT, (0.0, 8.80, 2.15), (math.radians(96), 0.0, 0.0)),
    ]
    for f, loc, rot in keyframes:
        scene.frame_set(f)
        cam_obj.location = loc
        cam_obj.rotation_euler = rot
        cam_obj.keyframe_insert(data_path="location", frame=f)
        cam_obj.keyframe_insert(data_path="rotation_euler", frame=f)

    # (8) Compositor Bloom + Morning Color Grade
    setup_compositor_bloom_grade(scene)

    # Save the .blend file so the user can open and edit it directly in Blender 5.3!
    os.makedirs(SCRIPT_DIR, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[BLENDER] Saved {BLEND_OUT}")

    # Render the 36-frame scroll sequence for WindowSection.jsx
    os.makedirs(SEQ_OUT_DIR, exist_ok=True)
    for f in range(1, FRAME_COUNT + 1):
        scene.frame_set(f)
        out_file = os.path.join(SEQ_OUT_DIR, f"frame_{f:03d}.jpg")
        scene.render.filepath = out_file
        bpy.ops.render.render(write_still=True)
        if f in (1, 12, 22, 30, FRAME_COUNT):
            print(f"[BLENDER] Rendered frame {f:03d}/{FRAME_COUNT} -> {out_file}")


if __name__ == "__main__":
    build_scene()
