
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector, Matrix

args=sys.argv[sys.argv.index("--")+1:]
source,output=Path(args[0]),Path(args[1])
output.mkdir(parents=True,exist_ok=True)
names=["tt-stelvio-pass","track-one","greenfell-alpine-valley","greenfell-alpine-valley-reverse","village-terrace"]
if len(args)>2:names=args[2].split(",")
font=None
fontpath=None
for f in [r"C:\Windows\Fonts\seguisb.ttf",r"C:\Windows\Fonts\segoeui.ttf"]:
    if Path(f).is_file():
        fontpath=f
        break

def material(name,color,emission=False):
    m=bpy.data.materials.new(name)
    m.diffuse_color=color
    m.use_nodes=True
    nodes=m.node_tree.nodes
    if emission:
        nodes.clear()
        e=nodes.new("ShaderNodeEmission");e.inputs["Color"].default_value=color
        e.inputs["Strength"].default_value=1
        out=nodes.new("ShaderNodeOutputMaterial");m.node_tree.links.new(e.outputs[0],out.inputs[0])
    else:
        p=nodes.get("Principled BSDF")
        p.inputs["Base Color"].default_value=color
        p.inputs["Roughness"].default_value=.82
    return m

def text_object(name,body,size,mat,align="CENTER"):
    data=bpy.data.curves.new(name,"FONT");data.body=body;data.size=size
    data.align_x=align;data.align_y="CENTER";data.extrude=.0001
    if font:data.font=font
    obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
    data.materials.append(mat);obj.visible_shadow=False
    return obj

for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if fontpath: font=bpy.data.fonts.load(fontpath)
    data=json.loads((source/(name+".json")).read_text(encoding="utf-8"))
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU";scene.cycles.samples=20;scene.cycles.use_denoising=True
    scene.render.threads_mode="FIXED";scene.render.threads=8
    scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format="PNG"
    scene.view_settings.view_transform="AgX"
    scene.world=bpy.data.worlds.new("Daylight")
    world=scene.world;world.use_nodes=True
    nodes=world.node_tree.nodes;links=world.node_tree.links
    sky=nodes.new("ShaderNodeTexSky");sky.sky_type="MULTIPLE_SCATTERING"
    sky.sun_elevation=math.radians(38);sky.sun_rotation=math.radians(135)
    sky.sun_disc=False;sky.altitude=1200;sky.air_density=1;sky.aerosol_density=1
    bg=nodes.get("Background");links.new(sky.outputs["Color"],bg.inputs["Color"]);bg.inputs["Strength"].default_value=.23
    sun_data=bpy.data.lights.new("Sun","SUN");sun_data.energy=3.0;sun_data.angle=math.radians(4)
    sun=bpy.data.objects.new("Sun",sun_data);bpy.context.collection.objects.link(sun)
    sun.rotation_euler=Vector((.45,.35,-1)).to_track_quat("-Z","Y").to_euler()
    for i,b in enumerate(data["meshes"]):
        v=b["vertices"];f=b["faces"];c=b["colors"]
        if not v:continue
        mesh=bpy.data.meshes.new("Geometry %d"%i)
        vertices=list(zip(v[0::3],v[1::3],v[2::3]))
        faces=list(zip(f[0::3],f[1::3],f[2::3]))
        mesh.from_pydata(vertices,[],faces);mesh.update()
        for p in mesh.polygons:p.use_smooth=True
        col=mesh.color_attributes.new(name="PlacementColor",type="FLOAT_COLOR",domain="POINT")
        col.data.foreach_set("color",c)
        mat=material("Surface %d"%i,(1,1,1,1))
        n=mat.node_tree.nodes.new("ShaderNodeVertexColor");n.layer_name="PlacementColor"
        mat.node_tree.links.new(n.outputs["Color"],mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
        if b.get("kind") in ("terrain","asphalt"):
            tree=mat.node_tree;nodes=tree.nodes;links=tree.links;shader=nodes.get("Principled BSDF")
            pos=nodes.new("ShaderNodeNewGeometry");noise=nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value=.85 if b["kind"]=="terrain" else 16
            noise.inputs["Detail"].default_value=4 if b["kind"]=="terrain" else 2
            links.new(pos.outputs["Position"],noise.inputs["Vector"])
            ramp=nodes.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=(.42,.42,.42,1)
            ramp.color_ramp.elements[1].position=.82;ramp.color_ramp.elements[1].color=(1.22,1.22,1.22,1)
            links.new(noise.outputs["Fac"],ramp.inputs[0])
            mix=nodes.new("ShaderNodeMixRGB");mix.blend_type="MULTIPLY";mix.inputs[0].default_value=.7
            links.new(n.outputs["Color"],mix.inputs[1]);links.new(ramp.outputs[0],mix.inputs[2])
            links.new(mix.outputs[0],shader.inputs["Base Color"])
            bump=nodes.new("ShaderNodeBump");bump.inputs["Strength"].default_value=.25
            bump.inputs["Distance"].default_value=.13 if b["kind"]=="terrain" else .035
            links.new(noise.outputs["Fac"],bump.inputs["Height"]);links.new(bump.outputs["Normal"],shader.inputs["Normal"])
        mesh.materials.append(mat)
        obj=bpy.data.objects.new("Scene surface %d"%i,mesh);bpy.context.collection.objects.link(obj)
    fan_collections={}
    model_dir=Path(__file__).resolve().parents[1]/"assets"/"roadside-models"
    for variant in sorted({f["variant"] for f in data["fans"]}):
        before=set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(model_dir/("fan-%d.glb"%variant)))
        objects=set(bpy.data.objects)-before
        collection=bpy.data.collections.new("Studio spectator %d"%variant)
        for obj in objects:
            for owner in list(obj.users_collection):owner.objects.unlink(obj)
            collection.objects.link(obj)
        fan_collections[variant]=collection
    for i,f in enumerate(data["fans"]):
        obj=bpy.data.objects.new("Spectator %d"%i,None);bpy.context.collection.objects.link(obj)
        obj.instance_type="COLLECTION";obj.instance_collection=fan_collections[f["variant"]]
        m=Matrix(tuple(Vector(v) for v in f["basis"])).transposed().to_4x4()
        m.translation=Vector(f["point"]);obj.matrix_world=m
    for t in data["texts"]:
        if t["width"]<.3 or t["height"]<.1:continue
        size=min(t["height"]*.67,t["width"]/(max(1,len(t["text"]))*.61))
        mat=material("Sign ink",tuple(t["color"]))
        obj=text_object("Sign "+t["text"],t["text"],size,mat)
        rot=Matrix((Vector(t["right"]),Vector(t["up"]),Vector(t["normal"]))).transposed().to_4x4()
        rot.translation=Vector(t["point"]);obj.matrix_world=rot
    camdata=bpy.data.cameras.new("Rider view");camdata.lens=29;camdata.clip_start=.1;camdata.clip_end=1000
    cam=bpy.data.objects.new("Rider view",camdata);bpy.context.collection.objects.link(cam);scene.camera=cam
    cam.location=Vector(data["camera"]["eye"])
    cam.rotation_euler=(Vector(data["camera"]["target"])-cam.location).to_track_quat("-Z","Y").to_euler()
    # Camera-space labels make the evidence scope explicit in every image.
    aspect=16/9;half=camdata.sensor_width/(2*camdata.lens)*.5
    h=2*half/aspect
    dark=material("Preview banner",(.016,.031,.047,1),True)
    white=material("Preview lettering",(.88,.93,1,1),True)
    bpy.ops.mesh.primitive_plane_add(size=1)
    banner=bpy.context.object;banner.name="Preview label background";banner.parent=cam
    banner.location=(0,h/2-.011,-.5);banner.rotation_euler=(0,0,0);banner.scale=(half*2,.022,1)
    banner.data.materials.append(dark);banner.visible_shadow=False
    label=text_object("Preview label","PLANNERPREVIEW  |  "+data["title"]+"  |  testterrein",.0095,white,"LEFT")
    label.parent=cam;label.location=(-half+.012,h/2-.011,-.498);label.rotation_euler=(0,0,0)
    scene.render.filepath=str(output/(name+".png"))
    bpy.ops.render.render(write_still=True)
    print("Rendered",name,flush=True)
