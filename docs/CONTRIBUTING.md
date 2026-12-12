# 双人协作约定

## 分支

- `main`：共同稳定版本，工程基线建立后不直接开发。
- `dev/adondon2026`：仓库所有者开发分支。
- `dev/partner`：另一位开发者的预留分支（可按其 GitHub 用户名改名）。

不提前创建 PR。双方确认某项改动可进入主线时，由作者发起 PR，目标分支 `main`，另一位审查后再合并。禁止强推 main；不将试验截图、临时文件、构建产物混入主线。不同分支均以 main 为同步来源，不要求互相直接合并。

```bash
git clone https://github.com/Adondon2026/zhiYuanLake_rebuild.git
cd zhiYuanLake_rebuild
git switch dev/adondon2026  # 另一位使用 dev/partner
git pull --ff-only
# edit and verify
git add src assets docs
git commit -m "feat: describe one change"
git push
```

同步主线：`git fetch origin`，在自己的分支上执行 `git merge origin/main`（不要重写另一位开发者的历史）。PR 合并后重复同步。

## 验收与边界

- 先运行 `python tools/build.py --check`，再在浏览器验证涉及功能，至少确认启动、地图、岸壁切换和水位滑块。
- 渲染改动附同一机位前后对比、分辨率和帧率；几何改动明确区分实测、地图提取和估算。
- 尽量按单一职责修改；涉及共享状态或资产索引时在 PR 中注明。新增 JS 文件必须按依赖顺序登记 `src/order.json`。
- 资源文件放在 `assets/`；保持文件名和索引同步，不重新把大型 base64 填入源码。
- 建议管理员在 GitHub Settings → Rules → Rulesets 为 main 设置 Require a pull request before merging、至少 1 位审查、禁止 force push 和删除。此文档约定本身不是服务端强制保护。
