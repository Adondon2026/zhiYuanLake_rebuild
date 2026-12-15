"""Export the master's view response and render one clean tread with the dawn key."""
import bpy,numpy as np
from pathlib import Path
base=Path(__file__).resolve().parents[2]
out=base/'dist/dawn';scene=bpy.context.scene
# AgX calibration. Includes the saved exposure and look.
a=np.ones((1,1024,4),'f')
a[0,:,:3]=np.exp2(np.linspace(-14,7,1024))[:,None]
im=bpy.data.images.new('step',width=1024,height=1,float_buffer=True)
im.pixels.foreach_set(a.ravel())
scene.render.dither_intensity=0
scene.render.image_settings.color_depth='16'
im.save_render(str(out/'scale.png'),scene=scene)
# Reuse the module framing without overwriting or re-lighting the master.
text=(base/'art/master/transfer.py').read_text(encoding='utf8')
text=text[:text.index('# Contact only.')]
text=text.replace("parents[2]/'dist/master'","parents[2]/'dist/dawn'")
text=text[:text.index('yaw,alt=')]+text[text.index('for m in d.materials:'):]
exec(text)
