# 自定义 .glb 热替换目录

把与 `src/assets/models.config.ts` 中 `file` 字段同名的 `.glb` 放到这里（例如 `baizhantang.glb`），
并将 `src/assets/models.config.ts` 中对应条目的 `enabled` 设为 `true`，刷新页面即可替换程序化模型；
设回 `enabled: false` 即恢复默认（未启用时不会发网络请求，避免 404）。详见根目录 `HANDOFF.md`。
