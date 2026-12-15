"""Re-open the saved scene, validate its contents and label the sun from its transform."""
import bpy,math
from mathutils import Vector
s=bpy.context.scene
d=bpy.data
assert len(d.cameras)==6
assert len([o for o in s.objects if o.name.startswith('Grip')])==176
assert len([o for o in s.objects if o.name.startswith('Baluster')])==1056
assert all(i.packed_file for i in d.images if i.type=='IMAGE')
sun=next(o for o in s.objects if o.type=='LIGHT')
alt=math.degrees(math.asin((sun.rotation_euler.to_matrix()@Vector((0,0,1))).z))
label=f'Sun · {alt:.1f}°'
if sun.name!=label:
    sun.name=label
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath,compress=True)
print('Images',len(d.images),'Materials',len(d.materials),'Scene triangles with instances',sum(len(o.data.loop_triangles) for o in s.objects if o.type=='MESH'),'Sun',alt)
bpy.ops.file.report_missing_files()
