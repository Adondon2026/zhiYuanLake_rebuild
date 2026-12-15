# 运动清晰度与性能

默认入口会根据帧预算切换两条路径。窗口输出尺寸由设置中的画面质量及设备像素比决定，新用户初始画质为 100%，已保存的画质优先。以下内部百分比均相对于该输出尺寸。

- 预算充足时使用全尺寸时域抗锯齿。转向时减少历史权重，降低抖动幅度。
- 负载持续偏高时使用当前帧深度和颜色，不混合历史帧。原尺寸路径沿高反差轮廓做局部平滑。缩放路径仅对当前帧做一次双线性采样，在采样前用三次曲线调整像素权重。约 105 万像素以内的输出保持原尺寸，较大的画布按负载选取尺寸，默认宽高各自最低 72%，并保留约 105 万内部像素。静止后恢复全尺寸八帧累积。
- 主场景和镜面反射分别控制开销。短时复用上次倒影及其投影矩阵，位移、角度、变焦、水位或目标变化超过阈值时刷新。低负载最多复用 16 毫秒，高负载最多 47 毫秒。水波逐帧更新。以后加入移动船只时，动态物体应独立更新或触发缓存失效。
- 近岸灌木的显示距离跟随细节预算。核显负载高时，中远处优先切回景片。

## 运动时的画质恢复

每 600 毫秒检查实际提交间隔。两次提交之间跳过的显示回调只计入这段时间一次。连续三个采样窗口有余量时，逐级恢复画质。锁定目标刷新率时，至少 93% 的回调开始前 GPU 队列已清空且帧间隔稳定，也可以恢复画质。升档后很快超预算时等待六秒再试。所有完成信号均采用零等待查询。

岸边树冠的透明边缘在主视角与已绘制的背景混合。树冠按地面距离从远到近排列，水平移动三米时重新排序。镜面仍保留独立的几何覆盖遮罩。树木的天空光和空气透视在顶点计算，叶片直接光和阴影逐像素计算。

## 诊断

用 `?voyage=1&profile=1` 运行码头航线。通过 `roamingStatus().temporal.internal` 查看当前内部尺寸，`temporal.output` 是画布尺寸，`detailBudget` 是细节预算，`directMotion` 表示是否进入低延时路径。只看 renderScale 无法判断最终像素数。

用 `?motion=legacy` 切回旧运动分辨率策略，用 `?edges=0` 跳过低延时路径的边缘处理和尺寸限制。显式指定 `motionScale` 会覆盖默认策略。运行 `node tools/test_frame_budget.js` 检查预算策略和主画面像素下限。

### 树冠运动对照

安装 Python Playwright 并使用本机 Edge，运行 `python tools/measure_canopy_motion.py dist/zhiyuan_lake.html`。可传入多个单文件版本。测试在离线状态固定内部 1382 × 778、输出 1920 × 1080，模拟连续小幅转头。每帧中心视线约移动四分之一个输出像素。测试读取蓝色码头上方的 960 × 234 区域，共 28 帧。

`motion` 是逐像素亮度二阶时间差的绝对值均值，`flashes` 统计该绝对值超过 30 的比例，`spatial` 表示水平相邻像素的亮度差绝对值均值。转动时真实纹理经过同一个像素也会产生亮度差，需固定机位、显卡和分辨率并结合图像判断。该测试包含像素回读，无法用于衡量帧率。

## 交互

锁定鼠标后，步行滚轮变焦，飞行滚轮调速，飞行时按 Alt 并滚动可变焦。右键按住临时放大，中键复位。变焦时转向灵敏度随视野收窄而降低。

---

以下为早期实验记录，默认行为以上文为准。

# 连续运动画质实验 V1

默认不生成大体积表面图集：实测原始材质加低延迟也流畅。原烘焙编译器保留为显式实验 world=baked/fast 或 compile=1。

## 路径
- 原材质与现有实时平面倒影不变。保留非阻塞 GPU 队列上限及运动预算。
- 运动时主场景写入低分辨率 RGBA8 + DEPTH_COMPONENT24 FBO；16 相位 Halton 投影抖动；天空使用相同角度偏移。输出 canvas 保持用户所选画质的尺寸，而非随运动缩放。
- 全分辨率 resolve：从当前深度反投影世界位置，投影到上一帧未抖动相机；深度校验、视野边界、新遮挡和色彩邻域钳制拒绝不可靠历史，运动幅度及边缘控制历史权重。历史深度编码到独立 RGBA8 纹理，两个历史缓冲交替使用。水面/浮台/玻璃用颜色 alpha 标记，不做历史混合；半透明植被像素保守减少历史。天空当前帧采样。
- 静止恢复原有八帧静态缓存。改变输出尺寸、传送、设置、卫星数据更新、显著视角跳变或切换渲染路径时丢弃历史。内部尺寸变化不改变输出历史大小。
- 仍是单一最新画面提交，不生成中间帧，不是 DLSS/FSR2 完整移植。

## 测试
更新后 start.bat。用同一确定性相机路径、分辨率、FOV 比较：
- ?voyage=1&profile=1 : 时间重建，自动预算
- ?voyage=1&profile=1&temporal=0 : 直接放大，自动预算
- ?voyage=1&profile=1&motionScale=0.75 : 时间重建，固定 75% 内部线性分辨率
- ?voyage=1&profile=1&motionScale=0.75&temporal=0 : 直接放大，固定 75%
- ?voyage=1&profile=1&adaptive=0&temporal=0 : 原生分辨率参考，可能卡顿
每次单独打开一个页面，其他标签关闭，等待卫星加载并连续运行一段时间。比较桥栏杆、岸壁纹理、移动遮挡处与水面，不仅比较截图。roamingStatus() 返回 internal/output、历史状态、实际帧提交间隔；v6 性能记录包含 temporalResolve GPU 时间。copy(JSON.stringify(roamingProfileReports(),null,2)) 导出。
 
## 限制
这是基于静态世界与相机运动的原型，没有独立船舶运动矢量、透明物体准确运动矢量、分层深度或原生硬件 VRS。低分辨率采样丢失的极细轮廓不能保证完全恢复，可能存在拖影、闪烁、边缘变软。全分辨率 resolve 与历史纹理有额外成本，性能需实测。动态反射仍按预算调整其分辨率。voyage 仅为约 1.25 m/s 的连续水上相机测试轨迹，不是物理仿真，也不能作为视觉传感器数据。未来传感器路径应固定分辨率/时间步，独立禁用历史重建。

CPU regression: `node tools/test_temporal.js` (360 actual-water path samples, inverse projection and jitter sign). Tested path radius 6 m, 360/360 sampled locations valid; reprojection inverse error below 0.002 m at tested 20 m range. On Windows, run `python tools/measure_canopy_motion.py` with a local Edge installation and Playwright to check quarter-pixel motion with WebGL2. Its forced low-budget 1080p output uses 1382 × 778 internally. Pixel readback makes this a stability check only. Use GPU completion fences during a separate run to assess speed.
