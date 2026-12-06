# 绣稿打印分页

这个 TypeScript 模块来自《梨花季》专业译绣工坊的「工艺实验室 → 专业图纸」。它根据作品尺寸、纸张、边距、拼接重叠和打印比例，算出每一页应裁取的区域。模块可以直接复制使用，无运行时依赖。

```ts
import { calculatePageLayout } from './print-layout.ts'

const layout = calculatePageLayout(371, 300)
console.log(layout.columns, layout.rows) // 3 列 × 2 行
console.log(layout.pages.at(-1)) // 原稿坐标 (360, 267)，裁取 11 × 33 mm
```

默认 A4、四边各留 10 mm、相邻页重叠 10 mm、比例 1:1。首张可容纳 190 × 277 mm，后续每列增加 180 mm，每行增加 267 mm。纸张与边距按纸面毫米计算，返回的偏移及宽高按原稿毫米计算。页的位置从零开始。无效输入会返回空页列表和中文错误提示。

在 Node.js 24 中运行 `node --test print-layout.test.mjs` 可验证整页边界、末页裁切、缩放和无效参数。本目录原创模块、测试和说明按随附 MIT 许可证发布。
