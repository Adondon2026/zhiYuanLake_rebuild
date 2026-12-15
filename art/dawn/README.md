# 致远湖 · 晨光与正午

打开 dist/dawn/gallery.html 查看六个同机位对照。漫游入口均指向独立的 Zhiyuan_Dawn.html。默认从晨光开始，?time=noon 从正午开始，?native=1 锁定运动时主画布分辨率。两个选项可合并为 ?time=noon&native=1。对照页还需要 dist/master 下的六张 Lake_*.png 和 dist/dawn 下的截图，单独漫游只需要一个 HTML。

左上角和设置都有时段按钮。漫游时按 T 在当前位置切换。点击画面捕获鼠标。WASD 行进，滚轮变焦，双击空格切换飞行，飞行时用空格和 Shift 升降、滚轮调速、Alt 加滚轮变焦。E 打开设置，Esc 释放鼠标。

## 实现与边界

- 沿用母版的地理布局与测量基准。没有新增现场测量。晨光太阳高度 9°，正午沿用日间版的 47.878°。这是两套固定的美术光照，不能用来推断校内特定日期的日照。
- 晨光用同一张 HDR 天空生成显示立方体、漫反射球谐系数和分级粗糙度反射探针。静态物体与水域的光照重新烘焙。浮筒踏面只转移漫反射细节。高光和水面倒影随视角变化。显示曲线按 Blender 母版的灰阶响应拟合，无法复现完整 AgX 色彩变换。树冠、桥下间接光和波面仍有简化。
- 正午复用原日间版的天空、镜面探针、浮台踏面、树冠透射以及 15 张光照图和两张水域图。从晨光打开时，首次切换才解码正午资源，并生成两级阴影、远岸倒影和树木景片。直接从正午打开时，在显示第一个画面之前经过相同的初始化流程，因此会多准备一套光照资源。两种时段共用几何、程序、扫描材质数组和 WebGL 上下文，各自保留环境和阴影资源。切换会增加常驻内存。每次都从原始植被色调重算透光，清空镜面与静帧历史，保留摄像机、飞行状态和变焦。三个连续超过目标帧时三倍、低于一秒的迟滞会加快画质预算调整，避免因超过原 250 毫秒的过滤上限而持续卡在高开销档位。额外的 world=baked / fast 实验路径没有双份离线表面缓存，不支持漫游中切换。
- 切换前后共享水面空间过滤。静帧累积完成后，每帧仅在保留的场景颜色和深度上更新水面，按实际帧间隔混合波光。重新移动时直接放弃该缓存。
- 用户入口位于北岸步道。默认垂直视场角 52°，偏好存储与日间版隔离。对照截图使用母版的镜头参数与位置，视角比漫游入口窄。静止后分 8 帧累积。移动测试保持每组相同的取景点，水波时间未锁定。
- 默认按 GPU 队列和帧预算调整镜面、植被以及高负载时的运动分辨率。native=1 保留镜面与植被的降级，只锁定主场景的运动分辨率为当前画布大小。网页自身质量设置和浏览器缩放仍有效。
- 母版、原日间版与生产包保持独立。此实验没有修改船舶物理或碰撞规则。

## 复现

在仓库根目录操作。先按 [母版说明](../master/README.md) 准备 dist/master 下的日间 HTML、deck.png、sky.exr、六张图及打包的 blend 工程。工具包括 Node、Python、NumPy、SciPy、Pillow、Playwright、Edge 和 Blender 5.1。下列命令只重建本实验的输出。渲染器采用与母版相同的精确文本匹配方式，输入版本需要一致。上游材质、几何或渲染代码变化后应重新校验。

~~~powershell
$b = 'C:/software_list/Blender/blender.exe'
python -X utf8 art/dawn/prepare.py
& $b -b --factory-startup -t 5 --python-exit-code 1 -P dist/dawn/art/lake/bake.py
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/dawn/art/lake/Transport.blend -P dist/dawn/art/lake/water.py
python -X utf8 dist/dawn/art/lake/pack.py
python -X utf8 art/dawn/sky.py
& $b -b --factory-startup -t 5 --python-exit-code 1 dist/master/Zhiyuan_Master.blend -P art/dawn/calibrate.py
python -X utf8 art/dawn/build.py
python -X utf8 art/dawn/stills.py
python -X utf8 art/dawn/stills.py --noon
python -X utf8 art/dawn/measure.py --switch Zhiyuan_Dawn
python -X utf8 art/dawn/check_time.py 1152
python -X utf8 art/dawn/check_time.py 1152 noon
python -X utf8 art/dawn/measure.py --native Zhiyuan_Dawn
python -X utf8 art/dawn/verify.py
~~~

measure.py 每个机位预热 1.9 秒后统计 4 秒 GPU 栅栏完成数，同时报告提交间隔和内部分辨率采样。结果仅适用于本次驱动、机器和视口。--switch 在同一页面交替测试晨光与正午，各两轮。--auto 按时段分别打开页面，可指定 Zhiyuan_Dawn 和 Zhiyuan_Noon。省略这两个参数和 --native 会固定低预算进行对照。

## 资产

[Poly Haven · Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky) 为 CC0。树木参考 [vinish.dev](https://vinish.dev/free-3d-models/trees)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 调整树冠、光照与透射。其余材质和来源沿用 [母版说明](../master/README.md) 与 [扫描资产清单](../../assets/materials/sources.json)。
