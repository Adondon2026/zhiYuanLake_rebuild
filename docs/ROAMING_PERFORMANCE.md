# 漫游帧时间诊断

打开 http://127.0.0.1:8000/?profile=1 ，在同一地点等待卫星影像加载结束。先静止 10 秒，再原地转动视角 10 秒，再持续前进 10 秒。F12 控制台每五秒输出一条 [Roaming profile] JSON。测试时关闭开发者工具，之后再打开查看日志。保持窗口尺寸、画面质量和 FOV 不变。

reuse/full 分别为静态历史复用和完整绘制。frame 为 requestAnimationFrame 间隔；cameraCPU 包含 resize 与人物物理；vegetationCPU 包含相机投影、历史准备及植被选择；reflectionCPU/mainCPU 为 CPU 提交时间；mapCPU 包括地图与截图。GPU 支持 EXT_disjoint_timer_query_webgl2 时，独立采样倒影和主渲染耗时，每六帧一次，异步读取，不支持则为 null。median/p95/max 均为毫秒，n 为样本数量。

已确定的结构性差异：静止八帧后复用静态场景；相机旋转后重绘全场景、筛选植被，可见集改变时重建实例缓冲；倒影每帧仍执行主场景复杂材质着色。70 度垂直 FOV 比旧版 55 度更宽。原地转头时冗余碰撞已移除。具体 CPU/GPU 耗时需要在真实设备上测量，不预设占比，不降低主画面或倒影分辨率。
