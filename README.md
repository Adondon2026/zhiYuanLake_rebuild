# 致远湖 · 漫游

上海交通大学闵行校区致远湖实时三维场景重建。原生 WebGL 2，无 npm 依赖。

## 运行

Python 3.8+；支持 WebGL 2 与 Pointer Lock 的桌面浏览器。

Windows 双击仓库根目录 `start.bat`，自动构建并打开默认浏览器。不自动拉取代码，关闭服务窗口即可停止。

```bash
python tools/serve.py
```

打开 http://127.0.0.1:8000/ ，点击场景捕获鼠标。

## 操作

Minecraft 创造模式式交互：鼠标环顾，WASD 移动，单击 Shift 切换走路/奔跑（松键后保持模式），双击 W 临时奔跑（松开 W 恢复原模式），Space 跳跃，双击 Space 原地切换飞行。飞行时 Space/Shift 升降、滚轮调速。E 设置，Esc 暂停，J/M 全屏地图，F1 隐藏 HUD，F2 截图（浏览器保留快捷键可能拦截）。地图点击选择位置、双击或按钮直接传送。设置保存在浏览器本地。退出飞行时由重力落地；水上无地面时自动保持飞行。默认不模拟游泳。

## 工程

- src/ui/collision.js：从场景三角形构建空间索引，地面高度、近似圆柱水平碰撞与栏杆、树干代理。不是通用刚体物理引擎；桥下、狭窄地形与高差需实机测试。
- src/ui/camera.js：120 Hz 固定步长人物运动、插值相机、步态反馈、键鼠和菜单。
- src/ui/map.js：与 Esri 卫星底图共用坐标，离线几何底图、地图传送。
- src/render/：保留固定 800px 逐帧倒影、树木代理及视锥裁剪；相机最终姿态同时用于主画面、天空和倒影。
- src/scene/、src/assets/、assets/：场景和视觉资产。

```bash
python tools/build.py --check
node tools/test_roaming.js     # 实际几何与步行、跳跃、过桥的无界面回归测试
python tools/build.py --single
```

main 为稳定分支；各自 dev/ 分支开发，经 PR 合并。历史实验见 Git 及独立石墩分支。岸线 OpenStreetMap，卫星影像 Esri World Imagery，校园资料上海交通大学，扫描材质 Poly Haven、ambientCG；公开再分发前需核查授权。

## Baked World 实验分支

静态表面编译路径现为独立实验（`?world=baked`）；首次启用时烘焙，之后读取浏览器缓存。默认使用原实时材质，`?profile=1` 记录性能，`?rebake=1` 强制重新编译。详见 [场景编译器](docs/BAKED_WORLD.md)。

双击 `compile-world.bat` 可进入编译/导出模式，生成 `world.bworld` 后将其保存到 `dist/`，之后可直接加载匹配当前源工程的编译资产。`node tools/test_baked_world.js` 检查图集、UV、几何覆盖及近景回退。

### 低延迟实验

实验分支默认启用原始鼠标输入（浏览器支持时）、有限 GPU 帧队列与帧时间驱动的动态分辨率。`?latency=0` 对照旧显示路径；`?adaptive=0` 固定分辨率；`?queue=0` 禁用队列限制；`?rawMouse=0` 使用原鼠标请求；`?fps=90` 修改帧时间预算。运动时可能降低主画面及倒影分辨率，静止后恢复，不复用旧倒影。`roamingStatus()` 显示实际编译状态和延迟代理指标。

## 连续运动画质实验

实验分支默认原始材质 + 低延迟 + 时间重建；`?temporal=0` 为原动态分辨率直接放大对照，`?world=baked` 显式启用之前的静态图集。`?voyage=1` 为连续水上相机运动测试（非船舶动力学），可与 `profile=1`、`motionScale=0.75` 组合。固定所选画质的输出尺寸，内部按预算采样。水面、反光浮台与玻璃不使用历史颜色；几何深度不一致时拒绝历史。详见 [运动画质实验](docs/TEMPORAL_RECONSTRUCTION.md)。
