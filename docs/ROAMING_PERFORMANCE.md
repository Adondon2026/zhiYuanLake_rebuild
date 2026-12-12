# 漫游帧时间诊断 v2

## 测试

启动 start.bat 后访问 http://127.0.0.1:8000/?profile=1 。强制刷新（Ctrl+F5），等待卫星影像加载结束。保持画面质量、窗口大小和视野不变。在码头分别静止 10 秒、连续转头 15 秒、沿岸移动 15 秒。测试时关闭 DevTools，之后打开控制台，执行：

```js
copy(JSON.stringify(roamingProfileReports(), null, 2))
```

粘贴结果即可。每 5 秒也会输出 [Roaming profile v2]，保留最近 60 条报告。

## 统计口径

- moving：相机姿态变化，完整绘制；settling：静止后尚在积累亚像素样本；reuse：静态场景复用。rAF 间隔关联上一帧，而非本帧姿态。fps 由区间内帧间隔求得。
- gpuMs.stages：mirrorGeometry（岸景/桥/浮台倒影）、mirrorVegetation（倒影植被代理）、solidGeometry（岸景、桥梁、浮台）、landscapeCards（景观照片代理）、water（水面；reuse 时包括初始历史拷贝）、farGround（外围地面）、sky（天空）、treeMeshes（三维树木）、grass（草）、treeCards（远处树木代理）、resolve（历史合成/最终拷贝）。
- 每八帧采样一次 GPU，分阶段顺序查询、异步读取，不同步等待；GPU disjoint 时丢弃未完成结果。缺失阶段不列出，缺失扩展时 GPU 统计为 null。各阶段的中位数不能直接相加视为总中位数。
- CPU 提交时间不是 GPU 执行时间。GPU 查询边界自身可能增加少量开销，报告仅用于诊断。延迟返回的 GPU 样本可能跨五秒报告窗口。
- median、p95、max 单位 ms，n 为样本量，mirrorVisiblePct 表示本帧是否通过水面视锥测试。

## 本轮保画质优化

实际水面三角形在主相机视锥外时跳过平面倒影 pass；三角形跨裁剪边界时保守保留，不依据相机朝向阈值或运动速度，不缓存旧倒影，不调整分辨率。可见水面仍为固定 800px 宽逐帧渲染。用 ?profile=1&mirrorCull=0 可禁用这项剔除作对照（刷新页面后生效）。

## 后续决策

前次实测完整主场景 GPU 中位数约 8–12 ms，倒影约 4–7 ms，CPU 常态每阶段约 0–0.1 ms。待细分数据确认瓶颈后再决定是烘焙实体表面的静态漫反射及阴影、减少植被透明重叠，还是建立倒影专用烘焙材质。保留随视角变化的镜面反射、天空和动态水面。尚未实现新的离线光照纹理。

## v3 实体专项实验

2026-12-12，用户 v2 日志 28 个 moving 窗口、5,889 帧、735 GPU 样本。每窗口中位数的中位数：solidGeometry 7.28 ms（28/28 窗口为最大单项），mirrorGeometry 3.63 ms（仅执行的样本），treeMeshes 0.64 ms，water 0.08 ms。低于或等于 40 FPS 的 11 个窗口：solidGeometry 11.21、mirrorGeometry 4.16、total GPU 20.71 ms。

默认将实体和水面分配至不同 shader program，实体编译时去除完整水面分支，所有实体材质代码及主/倒影着色参数不变，仍用原 shader 渲染水面/外围地面。编译失败自动回退。未烘焙最终颜色或改变光照，未降低分辨率。

A/B：
- 原始着色器：http://127.0.0.1:8000/?profile=1&solidShader=0
- 实体专用着色器（默认）：http://127.0.0.1:8000/?profile=1
- 专用着色器 + 深度预通道：http://127.0.0.1:8000/?profile=1&depthPrepass=1

深度预通道只写不透明实体深度，跳过有 alpha/profile 裁剪的材质；原材质 pass 用 LEQUAL 绘制，可能改变完全共面重叠表面的覆盖优先级，故暂不默认开启。额外顶点处理可能抵消收益。保持相同位置和路径、FOV、窗口大小，比较 mainSetup+solidDepth+solidGeometry 与 mirrorSetup+mirrorDepth+mirrorGeometry，同时比较 total GPU 和实际帧时间。v3 对帧准备和深度通道分别计时，不能直接把 v2 solidGeometry 和 v3 单项等同。光照贴图仍是后续工程，需要完整表面 UV/阴影精度与实机对比。

新增实体剔除：码头实测岸壁、浮台使用既有连续三角形分块 AABB；石桥栏杆按整组详细/远景包围盒的并集保守拒绝，含 0.25m 裕量；倒影额外拒绝完全处于水面裁剪平面下方的实体块。原始顶点、材质、碰撞数据、现有 LOD 不变。?solidCull=0 可关闭新增剔除。严格原版对照用 ?profile=1&solidShader=0&solidCull=0 。本轮实机效果待测。
