# 致远湖三维场景重建

上海交通大学闵行校区致远湖实时三维重建。工程基线为 V0.23（激光雷达岸壁与可调水位）；原生 WebGL 2，保留 Esri World Imagery 在线底图、现有岸线、参数化建筑、桥梁、植被、扫描纹理、反射与光照。此次迁移只拆分源码和资源，未重新设计场景。

## 本地运行

需要 Python 3.8+ 和支持 WebGL 2 的现代浏览器；无需安装 npm 包。在线卫星影像需要网络。

```bash
python tools/serve.py
```

访问 http://127.0.0.1:8000/ 。修改源码后，在另一个终端运行 `python tools/build.py` 并刷新浏览器。构建产物 `dist/` 不提交。Windows 也可用 `py` 替代 `python`。

```bash
python tools/build.py --check   # 需要 Node.js，检查 JS 语法和资产引用
python tools/build.py --single  # 生成 dist/zhiyuan_lake.html，直接双击打开
```

单文件仍可在线加载卫星影像，其他已内嵌资产不依赖网络。模块化开发版需通过 HTTP 加载压缩二进制资源。

## 工程结构

- `index.html`：场景入口和控制面板结构；`src/ui/`：样式、摄像机、水位交互。
- `src/core/`：WebGL 上下文、数学、几何工具、资源加载。
- `src/render/`：着色器、材质、光照、植被 LOD、镜面反射、帧渲染。
- `src/scene/`：岸线、雷达岸壁、码头、桥梁、校园建筑、植被布局、卫星地图。
- `src/assets/`：纹理/模型的索引；`assets/`：从原 HTML 无损提取的图像及压缩二进制。
- `src/order.json`：按原初始化顺序拼接的源码清单；`src/main.js`：初始化。
- `tools/`：构建与本地服务；`docs/`：协作规范和架构说明。

为了保证迁移等价，第一阶段按职责拆分文件，仍通过单一严格模式脚本共享原有状态，不是完全独立的 ES modules。后续可逐步收敛接口，避免一次性大范围重构。

## 协作

`main` 是稳定基线，不直接提交日常开发改动。两位开发者从 main 拉出各自的 `dev/` 分支，独立提交；确认需要合入时再创建 PR，另一位审查。详见 [协作说明](docs/CONTRIBUTING.md)。

## 数据与许可

沿用原始文件中的 OpenStreetMap、Esri、交大校园地图、Poly Haven、ambientCG 等来源标注。原文件包含经处理的图像与扫描资产；来源及再分发权限需逐项核查，尤其在将仓库改为公开前。相对水位仅为演示，雷达岸壁局部尺寸不代表全湖实测地形。
