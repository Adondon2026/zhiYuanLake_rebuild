"""Pack Cycles normal XY and cavity visibility into a shared, linear RGB tile."""
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[2]
maps=root/'dist/review'
x,y,_=Image.open(maps/'NORMAL.png').convert('RGB').split()
ao=Image.open(maps/'AO.png').convert('L')
Image.merge('RGB',(x,y,ao)).save(root/'assets/dock/tread.png')

