# LivePlan 扩展图标

扩展清单使用 `icon16.png` 和 `icon48.png`。两者都从工作台的 [LP 矢量标志](../../../lp.svg) 按目标像素尺寸导出，保留透明圆角。

桌面版源文件和各尺寸 PNG 位于 [assets](../../assets/)。在 macOS 上，从 `live/` 运行以下命令可以重新打包桌面图标。

```sh
iconutil --convert icns assets/qianchuan-dashboard-icon.iconset
```
