# 致远湖北岸 · Cycles 母版 01

从项目根目录进入 dist/master，打开 gallery.html 查看六个离线机位及两组同机位 WebGL 对比。Zhiyuan_Master.blend 是独立打包工程，Zhiyuan_RT.html 是独立日间漫游实验，baseline.html 留作基准。原有 dist/zhiyuan_lake.html、art/dock/Zhiyuan.blend 和 art/lake/Transport.blend 没有被替换。

## 坐标及精度

- 1 Blender 单位等于 1 米。浏览器 (x, y, z) 映射为 (x, −z, y)。码头原点为 (−117, 19.05)，水面 0.10 m，浮筒与平台面 0.30 m。沿用既有校准与设计高程，未进行新实测。
- 原场景导出水域、桥身、护栏位置、驳岸、浮筒、绿化点和建筑。防滑筋、栏杆、叶片和草叶为实体细节。落叶与远景林带是设计补充，树种、楼面、云层、日照角度与真实校园并非逐一匹配。双桥栏杆外形另参考 [交大船建学院活动照片](https://news.sjtu.edu.cn/resource/upload/202404/20240408_093221_861.jpg)。
- 相机书签在第 1、25、49、73、97、121 帧。时间轴为切换机位，不是连续运镜。母版采用晨光，太阳高度 9 度，天空图与直射光做了独立美术调整。水面使用基于入射角的反射和多尺度法线，未求解船舶流体动力学。远楼立面沿用现有图集。
- 浏览器沿用日间环境和几何层级。在母版中按日间光向对浮筒单元进行正交投影，烘焙漫反射，实时计算高光。36 m 长的近岸遮蔽及落叶烘焙为三段 512 像素宽图块，共用一层 512 × 512 纹理。避免重复叠加直射阴影。看台、实体植物、完整水面反射和大气仍以 Cycles 版本为准。
- 对比页中离线和实时的视角通过相同眼位、目标和水平视场匹配。WebGL 固定运动档，原版与实验版使用同一台设备、相同分辨率和各 4 秒移动。测试不锁水波时刻，没有声称稳定 60 FPS。

## 重新生成

使用 Blender 5.1.2、Node、Python、Pillow、NumPy、SciPy。测试使用 Playwright 和 Edge。下载素材仅在重建时需要，已输出的 .blend 无需联网。基准文件必须和脚本所读的源文件及贴图属于同一版本。基准不存在时，先用 tools/build.py --single 生成并复制到 dist/master/baseline.html。以下 PowerShell 命令在项目根目录运行。

~~~powershell
$b = 'C:/software_list/Blender/blender.exe'
python art/master/fetch.py
node art/master/export.js
& $b -b --factory-startup -t 5 --python-exit-code 1 -P art/master/build.py -- --pack
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/master/Zhiyuan_Master.blend -P art/master/verify.py
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/master/Zhiyuan_Master.blend -P art/master/render.py -- --view 12 72 2304 Lake_
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/master/Zhiyuan_Master.blend -P art/master/render.py -- --view 6345 48 1600 Lake_
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/master/Zhiyuan_Master.blend -P art/master/transfer.py
python art/master/preview.py
python art/master/check.py
Copy-Item art/master/gallery.html dist/master/gallery.html
~~~

可选晴天试片使用 fetch.py --clear 和 build.py -- --clear --view 12 16 960 clear_。重建会覆盖 dist/master 下的同名输出。若 GPU 上的 AO 编译停滞，transfer.py -- --contacts 可仅重算 CPU 遮蔽。实验导出对基准网页中的着色器文本做精确匹配，版本不合时主动报错。

## 来源及修改

- [Oak Tree、Birch Tree、Weeping Willow、Round Bush](https://vinish.dev/free-3d-models/trees)，vinish.dev，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。调整尺寸、朝向和透光材质，在近岸增加叶尖与枝梢。
- Poly Haven 的 [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky) 和供对照的 [Kloofendal 38d Partly Cloudy](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky)，CC0。其余石材和草地扫描来源见 assets/materials/sources.json。其余项目资产保留原有许可，外发前请核对校园影像等权利。
