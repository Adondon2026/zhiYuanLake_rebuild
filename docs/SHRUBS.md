# 致远湖近岸灌木

模型来自 [Poly Haven Shrub 04](https://polyhaven.com/a/shrub_04)，CC0。资产以原始 glTF 的四种枝条为基础，单株尺寸与组合方式按湖岸画面估算。现场物种和逐株位置未经实测。

## 运行方式

默认入口启用三维灌木。添加 `?shrubs=0` 恢复景片以作对照。打开 `?voyage=1&profile=1` 进入码头航线。调试时 `landscapeCards.shrubs.triangles` 保存最近一次主画面和反射绘制的灌木三角面数，反射复用时数值保留。

每个灌木组共用一套叶片纹理与两档索引网格。近景每组枝条 5192 个三角面，中景 1776 个。近景进入与退出距离分别为 8 米和 10 米，低分辨率模式下高精度档限于 4 米内。三维模型逐渐过渡至原景片，过渡终点随内部分辨率平滑变化，目标为 11、19 或 29 米。倒影使用中景网格和更短的过渡距离。地面遮挡在加载时写入既有静态阴影图，属于近似投影。

## 重新生成

在仓库根目录运行。需要 Python、NumPy、SciPy、Pillow、Blender 和 Node.js。生成的五个文件保存在 assets/shrub，单文件页面不依赖联网下载。原始下载缓存和 Blender 输入保存在 dist/shrub。

```powershell
python tools/pack_shrub.py
$blender = 'C:/software_list/Blender/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P tools/simplify_shrub.py
& $blender -b --factory-startup --python-exit-code 1 -P tools/simplify_shrub.py -- --medium
node tools/test_roaming.js
python tools/build.py --check --single
```

减面脚本按照 Shrub 04 的原始顶点属性和枝条排列解析，不能直接替换为任意 glTF。
