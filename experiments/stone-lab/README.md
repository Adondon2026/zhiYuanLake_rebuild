# 石墩渲染学习实验

独立于致远湖主场景的 WebGL2 实验。保留 Realism Lab 004 的几何、相机、着色逻辑和交互，不在基线迁移时优化视觉效果。

## 启动
先安装原始 V4 图片资产（见下方），然后在仓库根目录执行：
    python -m http.server 8765

访问 http://localhost:8765/experiments/stone-lab/ 。

原始图片未随第一笔源码提交上传。缺失时渲染器仅使用中性占位色，不能作为视觉对照结果。安装方法：使用随对话提供的完整资产 ZIP 解压到仓库根目录，或执行 python experiments/stone-lab/import_baseline.py <原始V4 HTML路径>。安装后将 assets/ 与 baseline/ 提交到本分支。纹理来自 AI 生成的参考图，非实拍扫描，参考图不是三维背景。

## 结构
- src/context.js / program.js: WebGL2 上下文及 GLSL 编译链接。
- src/math.js / geometry.js: 相机矩阵与参数化几何。
- src/shaders.js: 原始 V4 材质、经验光照、阴影与成像。
- src/textures.js: 原始纹理采样配置。
- src/controls.js / frame.js: 交互与逐帧渲染。
- assets/: 原始四张 JPEG（无重编码）。
- baseline/: 原始单文件 HTML 与校验信息。
- STUDY.md: 学习顺序、实验约束和记录格式。

主场景、main 和 dev/partner 不在此实验中修改。
