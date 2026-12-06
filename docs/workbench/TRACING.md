# 第二阶段 · 智能描摹审核版

进入译绣工作台，打开「智能描摹」，选取本机图片。可以直接生成区域，也可以先裁剪、调色或提取主体。确认「将独立对象加入工程」后，图层列表内会出现隐藏的参考图层和可编辑的矢量分区图层。工程文件包含原始图片，分享文件也会分享原图。

| 子系统 | 本轮实现与边界 |
| --- | --- |
| 导入与预处理 | PNG、JPEG、WebP 保留原始文件和透明通道，工作图最长边 1024 px。路径 SVG 走工作台已有的受限矢量导入。裁剪、旋转、镜像、缩放、亮度、对比度、饱和度及降噪从原图重算。 |
| 分色 | 基于实际像素的加权 OKLab 聚类，4–64 色，支持锁色、同色批量替换、匹配项目已有的六个品牌色。色谱为屏幕参考。 |
| 区域 | 四连通识别、稳定的本次分区 ID、像素面积、平均透明度、相邻区、面积阈值、内外轮廓。小区域筛除后可能留下空隙，复杂素材仍需人工检查。 |
| 曲线 | 默认精确像素边界，移除共线点。圆滑度控制短阶梯边的三次贝塞尔过渡，保留两边较长的角。手动调整锚点和控制柄后检查交叉并按像素检测邻区覆盖。亚像素间隙和复杂接触点仍需目测。 |
| 人工修正 | 可选择、合并相邻区、按直线或手绘轨迹分割、删除、补画、擦除、新增及局部重新分色。修正可撤销、重做。导入编辑器后使用工程历史、草稿和文件导入导出。 |
| 主体蒙版 | 手动前景与背景提示、笔刷、橡皮擦、边缘容差、透明 PNG 导出。主动选择 AI 后下载固定版本的 SlimSAM 权重和 ONNX Runtime，在浏览器 Worker 内推理。默认取图像中心作为正向提示，可自己标记前景和背景。可取消；下载或推理失败后仍可使用本地分区。 |

## 实测

Windows，Intel Core i7-12700KF，Edge 158.0.4370.61。30 张固定图均经页面生成独立对象。1024 px 宽花卉样本单次从选择文件到准备好用时 127 ms，分区 52 ms，追踪轮廓 28 ms，共 699 个可见区域。数值不包含 AI 权重下载或推理。[逐图原始记录](trace-measurements.json)

同一批素材运行两个外部引擎。下表为 30 张图的算术平均；计时包括各引擎调用内的开销。前景 IoU 比较输出与输入的可见像素，无法评估内部花瓣的语义、颜色或刺绣质量。照片组是同一原照的五个变体。

| 引擎 | 单图时间 | 路径数 | SVG 字节 | 前景 IoU |
| --- | ---: | ---: | ---: | ---: |
| VTracer 浏览器封装 0.0.3 | 23.1 ms | 28.2 | 10034 | 0.837 |
| ImageTracerJS 1.2.6 | 3.2 ms | 16.9 | 4088 | 0.702 |

工作台采用自己的标签图和边界追踪，保留编辑操作需要的区域 ID、邻接关系及来源图。两种外部算法仅用于对照。[30 份输入及授权](tracing-fixtures/README.md) · [30 份实际输出 SVG](tracing-results/) · [桌面截图](trace-1280.png) · [390 px 截图](trace-390.png)

自动检查覆盖透明通道、同色分离、孔洞、相邻合并和拆分、局部修改、交叉路径、曲线、撤销重做、刷新恢复及向空白工程重新导入。花卉照片的真实 AI 推理将可见像素从 12,240 个缩至 3,379 个；测试将下载请求指向同版真实文件，并另外模拟网络失败，复验本地分区。这个计数只验证确有蒙版输出。

## 许可和复现

工作台原创代码与测试按项目 MIT 许可开放。对照库 vtracer-browser 为 MIT，imagetracerjs 为 Unlicense。AI 推理库 ONNX Runtime Web 1.20.1 为 MIT；SlimSAM 源码和所选 ONNX 模型标注 Apache-2.0。SlimSAM 使用 SAM 的数据子集训练，训练图像的权利由原数据条款管理。本仓库没有分发权重和训练图像。运行时下载文件逐个核对 SHA-256，模型仓库固定在 `5850ab45f587c112167512ffef949107115e26a0`。[ONNX Runtime](https://github.com/microsoft/onnxruntime) · [SlimSAM 源码与训练说明](https://github.com/czg1225/SlimSAM) · [模型卡](https://huggingface.co/Xenova/slimsam-77-uniform) · [SA-1B 数据集](https://ai.meta.com/datasets/segment-anything-downloads/)

1. 使用 Node 24，执行 `npm run build`、`npm test` 和 `node --test docs/workbench/trace.test.mjs`。
2. 设置 `PLAYWRIGHT_CORE` 为已安装的 playwright-core 目录，运行 `node docs/workbench/trace-browser.cjs`。脚本使用本机 Edge 的独立临时会话。
3. 算法对比需将 `TRACE_BENCH_MODULES` 指向安装了 vtracer-browser@0.0.3 和 imagetracerjs@1.2.6 的 node_modules。设置 `WRITE_TRACE_RESULTS=1` 可重建输出 SVG。
4. AI 复测另外需要同目录安装 onnxruntime-web@1.20.1，再将 `TRACE_MODEL_DIR` 指到两个量化 ONNX 文件所在目录，文件分别命名为 `slimsam-encoder.onnx` 和 `slimsam-decoder.onnx`。

## 待验收

390 px 截图来自桌面 Edge。Android、iOS 真机操作、移动端内存与推理耗时仍待测量。工作台按相邻色差提出合并建议，由使用者确认。复杂共享边界的几何质量仍需人工检查。这一分支供第二阶段审核，正式验收仍开放。
