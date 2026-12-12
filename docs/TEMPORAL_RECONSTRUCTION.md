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

CPU regression: `node tools/test_temporal.js` (360 actual-water path samples, inverse projection and jitter sign). Tested path radius 6 m, 360/360 sampled locations valid; reprojection inverse error below 0.002 m at tested 20 m range. Full GPU/visual validation remains necessary. The local headless browser could not establish WebGL2. No claims of measured speed or native-equivalent image detail.
