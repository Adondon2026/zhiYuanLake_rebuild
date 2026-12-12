# V0.23 迁移架构

原 HTML 约 21 MB；提取纹理、天空立方体贴图、扫描网格与预烘焙光照为原始图像或 deflate 压缩二进制，未重压缩。`src/assets/` 仅保留引用。以 `src/order.json` 保持原先执行顺序，在构建时合并为一个严格模式经典脚本，避免全局状态、函数提升、初始化次序变动。`unpack` 同时支持原始 Base64 和新的外部压缩文件，以兼容单文件导出。大型树冠 PNG 因上传限制分为两个无损二进制文件，加载或单文件构建时按顺序拼接。

职责边界：
- 数据层：`scene/survey-geometry.js`、`scene/campus-data.js`、`assets/*`、`scene/satellite.js`。
- 场景层：岸壁 `scene/quay.js`；码头和桥 `scene/waterfront.js`、`scene/bridge-rails.js`；水域 `scene/lake-boundary.js`、`scene/build-lake.js`；校园和绿地 `scene/campus.js`、`scene/park.js`、`scene/vegetation-layout.js`。
- 渲染层：`render/scene-shaders.js`（主 GLSL）；`render/materials.js`、`render/baked-lighting.js`、`render/reflections.js`、`render/vegetation.js`、`render/landscape-cards.js`、`render/tree-cards.js`、`render/frame.js` 等。
- 交互层：`ui/camera.js`、`ui/tide-controls.js`、`ui/style.css`。
- 初始化：`main.js` 按原程序编译、建模、加载资源、烘焙、启动循环。

目前仍存在跨文件共享状态（gl、mesh、相机、光照及水位等），并非最终 API。建议后续分步提取数据契约和模块接口，每次只改一个边界并以 V0.23 同机位渲染作回归对照。
