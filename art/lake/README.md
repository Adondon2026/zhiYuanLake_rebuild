# 致远湖静态光照

直接打开 dist/zhiyuan_lake.html 即可离线漫游。地址末尾加 `?voyage=1` 可沿水面巡航，加 `?lakeLight=0` 可在保留新版几何和材质的情况下关闭全湖光照贴图。旧实验入口 `?world=baked`、`?world=fast` 和 `?compile=1` 重排了顶点，自动跳过这套贴图。

## 重新生成

在仓库根目录运行。需要 Node.js、Python、NumPy、SciPy、Pillow 和 Blender（本机使用 5.1.2）。已有 assets/lake 时，重新打包网页只需最后一步。

```powershell
$blender = 'C:/software_list/Blender/blender.exe'
node art/lake/export.js
python art/lake/layout.py
& $blender -b --factory-startup --python-exit-code 1 -P art/lake/bake.py
& $blender -b --factory-startup art/lake/Transport.blend --python-exit-code 1 -P art/lake/water.py
python art/lake/pack.py
python tools/build.py --check --single
```

每条命令成功后再运行下一条。中间数据在 dist/lake，生成结果包括 art/lake/Transport.blend、assets/lake 和 src/assets/lake-pages.js。重烘焙会覆盖这些文件。

## 适用范围

浏览器和导出脚本按相同的严格模式执行场景构建。顶点顺序、位置或材质编号变化会触发几何校验，失配的网格跳过贴图。改变树位、太阳、水位或场景几何后应完整重烘焙，几何校验无法发现所有遮挡变化。

Transport.blend 用简化的树冠、树干、漫反射材质和水面计算光传输。主图 RGB 保存天空与反弹光，透明通道保存日照可见度。两张水面图记录静态遮光，实时着色器继续计算水波与倒影。冠层之间的遮蔽按邻近植被估算。小构件仍使用实时近似。船体等动态物体需单独处理。

## 水面图与倒影

运行 pack.py 时，pack_water.py 将实时水面三角形的并集以 4 倍线性分辨率栅格化，计算每个水域采样点到岸线的平面距离。两张 512² 图的红绿通道保留 Cycles 天空与直射光可见度，蓝通道表示烘焙覆盖范围。透明通道用 0.25 至 1 编码 0 到 12 米的距离。它只能估计岸边波纹衰减和水色变化，不提供实测水深。截图中的波纹仍为法线扰动。

运行 `python tools/test_water_maps.py` 检查相邻图块、桥下通道和离岸梯度。已生成 water.bin 和 waterlight.npy 后，可单独运行 `python art/lake/pack_water.py` 更新两张图。

默认分别编译水面、远景底图共用的程序和岸上实体程序。用 `?waterShader=0` 对照通用着色器，`?solidShader=0` 同时关闭两项特化。静止时镜面只包含静态物体。若添加水上动态物体，需要独立绘制其反射或在更新时调用 clearMirrorPose()。水位、镜头、岸线选项变化时重新检查缓存。
