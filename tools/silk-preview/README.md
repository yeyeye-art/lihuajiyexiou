# 梨花季 · 数字丝线预览审核版

本目录是可单独构建的浏览器预览器。打开后展示工作台实际生成的锦鲤区域样本；选择本机导出的 `lihuaji-stitch` JSON 即可换稿。独立预览器使用青绿色线作对照，F 盘工作台读取工程区域配色。

```sh
npm ci
npm run dev
```

`npm run build` 生成可静态托管的 dist。独立预览器提供三维观察、改变光向、切换二维和 2048 px 导出。F 盘完整工作台另有区域与批次选择、材质、画质、绣绷、透明底、播放和三档图片导出。

## 数据与算法

区域生成针迹后，工作台按对象 ID 保存毫米坐标、批次、顺序、参数和轮廓。来源轮廓、对象变换或布面尺寸改变时，旧计划退出预览，重新生成后再显示。区域换色立即传到渲染器。材质、灯光、自由相机和装裱可用「保存仿真设置」写入工程。旧工程没有计划时需要先生成。

丝线共享沿针段展开的带状几何，沿弧线抬升，并按针序与批次组织实例。高度、宽度和方向与毫米坐标在同一尺度。结粒使用单独的球形实例，默认隐藏背面过线。方向法线纹理、各向异性材质和光源位置决定可见反光。布纹间距及所有视觉材质均为设计参数，尚待真实蚕丝与底布校准。

## 验收与复现

- 使用 Node 24 执行 `node --test acceptance/geometry.test.mjs`。测试覆盖毫米端点、输入保持、确定性、过线过滤、孤立结粒和区域更新后的边界。
- 构建后设置 `PLAYWRIGHT_CORE` 指向 Playwright Core，执行 `node acceptance/benchmark.cjs`。测试使用本机 Edge，将真实针段平铺到 1 万、5 万、10 万针，在 900 × 640 画布记录加载到首帧、20 帧平均速率及浏览器提供的 JS 堆数值。[实测记录](acceptance/benchmark.json)
- 使用完整工作台时，设置 `WORKBENCH_DIST` 为其构建目录，`OUTPUT_DIR` 为输出目录，执行 `node acceptance/gallery.cjs`。这会绘制五个原创测试输入，通过页面完成分区、逐区生成、工程及针迹导出，保存两个光向、局部和二维视图。[完整花鸟示例工程](acceptance/flower-bird.lhdesign)
- F 盘集成改动另存为 [工作台补丁](acceptance/workbench.patch)，针对前一阶段 F 盘源码。配套渲染模块在 src/rendering。复制到独立工作台时，projectPlans.ts 中工程类型的相对路径应指向其 src/pro-editor/embroidery/types。撤回集成时须同时还原对应渲染模块。工程脱离本版本前可先导出备份。

## 适用范围与许可

原创预览代码、测试图形与示例依照本目录 MIT 许可开放。运行时依赖 Three.js r170，使用其 InstancedMesh、MeshPhysicalMaterial 和 OrbitControls，保留上游 MIT 许可。Vite 是构建依赖。[Three.js r170](https://github.com/mrdoob/three.js/tree/r170) · [Three.js 许可](https://github.com/mrdoob/three.js/blob/r170/LICENSE)

对照研究涵盖逐针形状、方向高光、纤维级织物与大量针段的显示。当前实现没有移植以下项目的源码或素材。[Threads](https://github.com/MaticsLab/Threads) · [Ink/Stitch](https://github.com/inkstitch/inkstitch/blob/main/lib/svg/rendering.py) · [Filament 材质文档](https://google.github.io/filament/main/materials.html) · [ZigZag](https://github.com/simpsoka/zigzag) · [Fabric-o-matic](https://github.com/qwiglydee/fabric-o-matic) · [纤维渲染研究](https://kuiwuchn.github.io/rtfr.html)

测试作品是几何校验素材。覆盖率、光泽和画质不能证明成品的苏绣工艺真实性。前一阶段的复杂方向场、进阶三针法及手工改针仍需独立验收。二维模式侧重坐标、配色与导出，完整方向材质依赖 WebGL。性能记录来自桌面 GPU；移动视口和上下文丢失测试不能代替手机真机测量。
