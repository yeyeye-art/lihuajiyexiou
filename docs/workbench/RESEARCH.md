# 第一阶段技术选型与开源范围

|项目|源码结构与取舍|上游许可|
|---|---|---|
|[Buttery Stitches](https://github.com/suzbeanz/buttery-stitches)|src/components、store、types 区分界面和对象模型。依赖含 Konva、Zustand、zundo、ImageTracer；参考其职责划分。|MIT|
|[SVG-Edit](https://github.com/SVG-Edit/svgedit)|packages/svgcanvas 与编辑器应用分离，含路径、文件访问和 PDF 相关依赖。本阶段独立实现有限几何导入。|MIT|
|[React-Konva](https://github.com/konvajs/react-konva)|ReactKonvaHostConfig 和 makeUpdates 将 React 属性写入画布节点。F 盘旧版本已采用；旧拖动只更新节点，无法恢复。本版将变换写入独立工程，以原生 SVG 绘制。|MIT|
|[Paper.js](https://github.com/paperjs/paper.js)|src、examples、test 提供几何运算与示例，包依赖 acorn。将曲线布尔运算留到路径编辑阶段。|[MIT](https://github.com/paperjs/paper.js/blob/develop/LICENSE.txt)|
|[Zustand](https://github.com/pmndrs/zustand)|src/vanilla、react 与 middleware 分离。独立 F 盘工作台沿用已安装的 store；网站端按同一工程接口使用 React reducer。|MIT|
|[Dexie](https://github.com/dexie/Dexie.js)|src/dbcore、classes、live-query 封装 IndexedDB。F 盘继续读写原库，网站采用原生事务存储一个最近草稿。|Apache-2.0|
|[Ink/Stitch](https://github.com/inkstitch/inkstitch)|lib/stitches 内分别实现 guided_fill、contour_fill、running_stitch 等算法，基于 Python/Inkscape。用于研究后续针迹模块划分。|GPL-3.0|

本次使用网站已有 React 和 TypeScript，未增加 npm 运行时依赖。F 盘已有的工程模型和文件封装沿用，新增的编辑、素材几何解析、示例及用例为项目实现。以上参考项目没有代码移植到本模块。原有依赖维持各自许可。此目录示例与工作台原创源码的公开授权见仓库 OPEN_SOURCE.md。
