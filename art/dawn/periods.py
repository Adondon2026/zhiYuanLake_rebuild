"""Build two light states in one WebGL scene. Called by build.py before hashing."""
import re, json, base64
from shared import shared
def combine(text,root,d,master):
    day=(master/'Zhiyuan_RT.html').read_text(encoding='utf8')
    def sub(a,b):
        nonlocal text
        if text.count(a)!=1:raise ValueError((a[:62],text.count(a)))
        text=text.replace(a,b)
    # Store each common asset once. Keep the GL scan array and its layer IDs fixed.
    sets=[{},{}]
    def pair(key,a,b):
        for pack,path in zip(sets,[a,b]):
            raw=base64.b64encode(path.read_bytes()).decode()
            kind=path.suffix[1:]
            pack[key]=('data:image/'+kind+';base64,' if kind in ['png','webp'] else '')+raw
        sub('"'+sets[0][key]+'"',"lightSets[+noon]."+key)
    pair('deck',d/'deck.png',master/'deck.png')
    pair('probe',d/'probe.deflate',root/'assets/specular-data/1122-1.deflate')
    for i in range(6):pair('sky'+str(i),d/f'sky{i}.webp',root/f'assets/display-sky/991-{i+1}.webp')
    for name in ['canopy.deflate','water0.png','water1.png']+[f'light{i:02}.png' for i in range(15)]:
        pair(name.split('.')[0],d/'assets/lake'/name,root/'assets/lake'/name)
    # Specialize per pass only. Changing time never invokes the GLSL compiler.
    names='airGLSL filmGLSL domeGLSL skyIrradianceGLSL fs skyFS plantVS shrubVS shrubFS willowVS willowFS treeCardVS treeCardFS vegetationCardVS vegetationCardFS'.split()
    for key in names:
        pattern='const '+key+'=([\\x60][^\\x60]*[\\x60]);'
        a=re.search(pattern,text)[1];b=re.search(pattern,day)[1]
        def finish(s):
            if key!='fs':return s
            # Small variations in mould tilt and edge polish break up the solid
            # specular patch on the floating blocks. No additional texture fetches.
            s=s.replace('vec2 slope=micro.gb-.5;', '''vec2 tile=floor(cell);
    vec2 slope=micro.gb-.5;
    slope+=vec2(cellHash(tile),cellHash(tile+13.1))*.10-.05;''')

            s=s.replace('col+=vec3(.026)*vis*pow(max(0.,dot(n,normalize(v+sun))),28.);','''vec3 h=normalize(v+sun);
    float rim=pow(1.-clamp(dot(n,v),0.,1.),4.);
    col+=vec3(.085)*vis*pow(max(0.,dot(n,h)),42.)+roughEnvironment(reflect(-v,n),.43)*(.019+.17*rim)*max(0.,n.y);''')
            # A finite footprint for the sun on unresolved capillary waves.
            s=s.replace('float solar=pow(sunDot,3720.)*59.+pow(sunDot,490.)*.59;', '''float spread=clamp(lod*.3,0.,1.);
 float solar=pow(sunDot,mix(3720.,1780.,spread))*mix(59.,29.,spread)+pow(sunDot,490.)*.59;''')
            # Filter waves with the grazing footprint. Prevent the idle-only
            # water redraw from undersampling distant high-contrast reflections.
            s=s.replace('float lod=max(0.,log2(max(.001,range*.19)));','''float footprint=max(length(dFdx(q)),length(dFdy(q)));
float filterFar=smoothstep(.07,1.55,footprint);
float lod=max(0.,log2(max(.001,range*.19)))+filterFar*1.35;''')
            s=s.replace('slope*(1.-.33*distanceFade)','slope*(1.-.33*distanceFade-.18*filterFar)')
            s=s.replace('float reach=mix(.64,.22,distanceFade)', 'float reach=mix(.64,.22,distanceFade)*(1.-.36*filterFar)')
            return s
        sub('const '+key+'='+a+';', 'const '+key+'='+shared(key,finish(a),b)+';')
    sub('const lightingControls=Object.freeze({restored:true,fill:.93,ao:true,shadow:true});','const lightingControls={restored:true,fill:noon?.35:.93,ao:true,shadow:true};')
    sub('restored?52.:212','restored?(noon?160.914:52.):212')
    sub('restored?9.*Math.PI','restored?(noon?47.878:9.)*Math.PI')
    sub('ortho(-136,136,-43,46,12,311)','(noon?ortho(-136,136,-78,78,30,288):ortho(-136,136,-43,46,12,311))')
    sub("i1(p,'bakedPenumbra',0)", "i1(p,'bakedPenumbra',Number(noon&&!lighting.settings&&settings.restored&&settings.shadow))")
    sub('const values=await unpack(specularProbeData,Uint16Array);','return uploadTimeProbe(await unpack(specularProbeData,Uint16Array));}\nfunction uploadTimeProbe(values){')
    sub('const faces=await Promise.all(sources.map(textureImage));','return uploadTimeSky(await Promise.all(sources.map(textureImage)),unit);}\nfunction uploadTimeSky(faces,unit=11){')
    sub('const [shore,quay,trees]=await Promise.all([','originalTint=TREE_LOCATIONS.map(row=>row[5]);\n  const [shore,quay,trees]=await Promise.all([')
    sub('const images=await Promise.all(sources.map(textureImage));','''const images=await Promise.all(sources.map(textureImage));
    if(unit===8)timeCache[+noon].layers=[images[dockLayer+1],...(lakeFirstLayer>=0?images.slice(lakeFirstLayer,lakeFirstLayer+17):[])];''')
    sub('const image=await canopySheet();','const image=await canopySheet();parkCanvas=image;')
    sub('gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,15,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);','timeCache[+noon].park=data;\n  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,15,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);')
    i=text.index('const trees=[];',text.index('async function prepareWillows('));j=text.index('const p=program(willowVS,willowFS);',i)
    willow=text[i:j]
    sub(willow,'const trees=willowRows(placements);\n ')
    js=(root/'art/dawn/switch.js').read_text(encoding='utf-8-sig')
    js=js.replace('/*WILLOW_ROWS*/',willow).replace('/*SETS*/',json.dumps(sets,separators=(',',':')))
    ui=(root/'art/dawn/switch.html').read_text(encoding='utf-8-sig')
    css,controls=ui.split('</style>')
    sub('</head>',css+'</style></head>')
    sub('<div id="hud">','<div id="hud">'+controls)
    sub('<h1>设置</h1>','<h1>设置</h1><div class="period-row">光照时段 <button data-sun="dawn">晨光</button><button data-sun="noon">正午</button><kbd>T</kbd></div>')
    sub('E 设置，J / M 地图','T 切换晨光与正午，E 设置，J / M 地图')
    sub('致远湖 · 北岸晨光 | WebGL 2','致远湖 · 晨光与正午 | WebGL 2')
    sub('syncSettings();spawnPlayer();document.body.dataset.renderer=', "savePeriod();if(startAtNoon){$('startup').textContent='正在准备正午光照…';await changePeriod(true,true);}syncTimeUI();syncSettings();spawnPlayer();document.body.dataset.renderer=")


    sub('throw Error(gl.getProgramInfoLog(p));return p}', 'throw Error(gl.getProgramInfoLog(p));trackTimeProgram(p);return p}')
    sub('function prepareTreeCards(){','function prepareTreeCards(previous=null){')
    sub('const p=program(treeCardVS,treeCardFS),','const p=previous||program(treeCardVS,treeCardFS),')
    # A sustained sub-4 FPS run was invisible to the old 250 ms outlier cutoff.
    # Keep the long-pause filter but react once three actual stalls occur.
    sub('if(scale>.6&&misses>=6){','if(scale>.6&&(misses>=6||severe>=3)){')
    sub('severe=gap>goal*2.05&&gap<250?severe+1:0;', 'severe=gap>goal*3&&gap<1000?severe+1:0;')
    sub('scale=(severe>=6||scale<=.75)?.6:.75;', 'scale=(severe>=3||scale<=.75)?.6:.75;')
    # Once the camera stops, stillFrame retains both colour and depth. Resolve
    # high-frequency water there, never across pose changes or light switches.
    sub('function resetExposure(){phase=0;', 'let waterHeld=false;\nfunction resetExposure(){waterHeld=false;phase=0;')
    sub('if(reuse){\n    // Retain the last jittered depth field, including foreground foliage.', '''if(!reuse)waterHeld=false;
 if(reuse&&!waterHeld){
    waterHeld=true;
    // Prime once with the eight-sample image. Only water changes afterward.''')
    sub('gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillFrame.buffer);\n }else{', 'gl.bindFramebuffer(gl.READ_FRAMEBUFFER,stillFrame.buffer);\n }else if(!reuse){')
    sub('gl.depthFunc(gl.LEQUAL);gl.depthMask(false);\n   meshDraw(main,water,zero);', '''gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
   gl.enable(gl.BLEND);
   gl.blendColor(0,0,0,clamp(1-Math.exp(-elapsed*34),.15,1));
   gl.blendFuncSeparate(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA,gl.ONE,gl.ZERO);
   meshDraw(main,water,zero);gl.disable(gl.BLEND);''')
    # Put flags ahead of embedded data declarations without moving the GL bootstrap.
    pos=text.index("'use strict';",text.index('<script'))+len("'use strict';")
    text=text[:pos]+js+'\n'+text[pos:]
    return text
