import bpy,sys,time
from pathlib import Path
scene=bpy.context.scene
out=Path(__file__).resolve().parents[2]/'dist/master'
p=bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX','CUDA','HIP','METAL'):
    try:
        devices=p.get_devices_for_type(kind)
        if not any(d.type==kind for d in devices):continue
        p.compute_device_type=kind
        for d in devices:d.use=(d.type==kind)
        scene.cycles.device='GPU';print('DEVICE',kind,flush=True);break
    except (ValueError,TypeError):continue
views,samples,width,prefix=sys.argv[sys.argv.index('--view')+1:][:4]
scene.cycles.samples=int(samples)
scene.render.resolution_x=int(width);scene.render.resolution_y=int(width)*9//16
scene.render.use_persistent_data=True
for v in views:
    scene.frame_set(1+(int(v)-1)*24)
    scene.camera=sorted([o for o in scene.objects if o.type=='CAMERA'],key=lambda o:o.name)[int(v)-1]
    scene.render.filepath=str(out/(prefix+v+'.png'))
    t0=time.perf_counter()
    print('VIEW',v,scene.camera.name,flush=True);bpy.ops.render.render(write_still=True)
    print('RENDERED',v,round(time.perf_counter()-t0,2),flush=True)
