# 致远湖 · 漫游

上海交通大学闵行校区致远湖实时三维场景重建。原生 WebGL 2，无 npm 依赖。

## 运行

需要 Python 3.8+ 和支持 WebGL 2 的浏览器。

```bash
python tools/serve.py
```

打开 http://127.0.0.1:8000/ 。在线卫星影像需要网络，湖区本地建模可离线运行。

选择码头、浮台、湖面、石桥或鸟瞰作为起点；拖动环顾、WASD 移动、滚轮推进。F 切换自由飞行，Q/E 升降，Shift 加速；Shift＋滚轮变焦，飞行时右键＋滚轮调速。Home 复位，H 隐藏界面。退出飞行返回当前漫游起点（鸟瞰退出时返回湖面）。

## 开发

```bash
python tools/build.py --check   # 需要 Node.js
python tools/build.py --single  # 导出 dist/zhiyuan_lake.html
```

- index.html / src/ui/：精简漫游入口、样式与相机。
- src/core/、src/render/：数学、WebGL、材质、光照、LOD、逐帧倒影。
- src/scene/：岸线、雷达岸壁、浮台、桥梁、校园、卫星地图。
- src/assets/、assets/：资产索引及原始纹理、模型。
- src/order.json / src/main.js：脚本装配与初始化。

默认固化已使用的方向天空光、雷达岸壁、零相对水位、85% 主渲染比例、固定 800px 每帧倒影与烘焙树木代理。历史实验控件及倒影对照模式不再进入漫游界面，原始版本可通过 Git 历史查阅（0943c7b）。单独的石墩实验分支不受影响。

main 为稳定分支；在各自 dev/ 分支开发，经 PR 合并。详见 [协作说明](docs/CONTRIBUTING.md)。

## 数据与许可

岸线 OpenStreetMap；卫星影像 Esri World Imagery；校园地图及岸景参考来自上海交通大学；扫描材质来自 Poly Haven、ambientCG。沿用原文件来源标注，公开再分发前需逐项核查授权。局部雷达数据不代表全湖实测地形。
