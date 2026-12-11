import * as T from "three";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { modelFromData } from "./glb";
import { faceCanvas } from "./design";
export default function Preview({
  product: p,
  side,
  capture,
  size,
  ratio,
  shot,
  background,
}) {
  const host = useRef(null);
  useEffect(() => {
    let dead = false,
      renderer,
      controls,
      geometry = [],
      materials = [],
      textures = [];
    const node = host.current;
    async function render() {
      const custom = p.model ? await modelFromData(p.model) : null;
      function discardCustom() {
        custom?.traverse((o) => {
          if (o.isMesh) {
            o.geometry.dispose();
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material])
              m.dispose();
          }
        });
      }
      const heights = await Promise.all(
        ["front", "back"].map((s) => faceCanvas(p, s, 512, false, true)),
      );
      const faces = await Promise.all(
        ["front", "back"].map((s) => faceCanvas(p, s)),
      );
      if (dead) {
        discardCustom();
        return;
      }
      try {
        renderer = new T.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
        });
      } catch {
        discardCustom();
        node.replaceChildren(faces[side === "front" ? 0 : 1]);
        return;
      }
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(36, 1, 0.1, 10000),
        group = new T.Group();
      scene.add(group);
      const max = Math.max(p.w, p.h) * 1.6;
      function mesh(g, m, x = 0, y = 0, z = 0) {
        geometry.push(g);
        materials.push(m);
        const obj = new T.Mesh(g, m);
        obj.position.set(x, y, z);
        group.add(obj);
        return obj;
      }
      faces.forEach((canvas, i) => {
        const texture = new T.CanvasTexture(canvas);
        texture.colorSpace = T.SRGBColorSpace;
        textures.push(texture);
        const bump = new T.CanvasTexture(heights[i]);
        textures.push(bump);
        const g = new T.PlaneGeometry(p.w, p.h, 40, 40),
          pos = g.attributes.position;
        for (let n = 0; n < pos.count; n++) {
          let x = pos.getX(n),
            y = pos.getY(n);
          const u = (x * 2) / p.w,
            v = (y * 2) / p.h;
          const bulge =
            p.kind === "pillow"
              ? Math.max(0, (1 - u * u) * (1 - v * v))
              : p.kind === "bag"
                ? Math.max(0, 1 - u * u) * 0.35
                : 0;
          pos.setZ(
            n,
            p.depth *
              (p.kind === "bag" || p.kind === "pillow"
                ? 0.14 + 0.36 * bulge
                : 0.5),
          );
        }
        g.computeVertexNormals();
        const m = new T.MeshStandardMaterial({
          map: texture,
          bumpMap: bump,
          bumpScale: 0.25,
          transparent: true,
          alphaTest: 0.05,
          roughness: p.material === "丝缎" ? 0.38 : 0.85,
          side: T.DoubleSide,
        });
        const face = mesh(g, m);
        if (i) face.rotation.y = Math.PI;
      });
      const bodyShape = new T.Shape();
      if (p.oval)
        bodyShape.absellipse(0, 0, p.w / 2, p.h / 2, 0, Math.PI * 2, false, 0);
      else {
        bodyShape.moveTo(-p.w / 2, -p.h / 2);
        bodyShape.lineTo(p.w / 2, -p.h / 2);
        bodyShape.lineTo(p.w / 2, p.h / 2);
        bodyShape.lineTo(-p.w / 2, p.h / 2);
        bodyShape.closePath();
      }
      const bodyThickness =
        p.depth * (p.kind === "bag" || p.kind === "pillow" ? 0.27 : 0.98);
      mesh(
        new T.ExtrudeGeometry(bodyShape, {
          depth: bodyThickness,
          bevelEnabled: false,
          curveSegments: 48,
        }),
        new T.MeshStandardMaterial({ color: p.edge }),
        0,
        0,
        -bodyThickness / 2,
      );
      const trim = () =>
        new T.MeshStandardMaterial({ color: p.edge, roughness: 0.65 });
      if (p.kind === "fan")
        mesh(
          new T.CylinderGeometry(p.w * 0.028, p.w * 0.036, p.h * 0.6, 18),
          trim(),
          0,
          -p.h * 0.77,
        );
      if (p.kind === "bag")
        mesh(
          new T.TorusGeometry(p.w * 0.22, p.w * 0.019, 12, 48, Math.PI),
          trim(),
          0,
          p.h * 0.49,
        );
      if (p.kind === "clutch")
        mesh(
          new T.BoxGeometry(p.w * 0.13, p.h * 0.045, p.depth * 0.2),
          new T.MeshStandardMaterial({
            color: "#bba16b",
            metalness: 0.7,
            roughness: 0.35,
          }),
          0,
          p.h * 0.38,
          p.depth * 0.07,
        );
      if (custom) {
        group.clear();
        const bounds = new T.Box3().setFromObject(custom),
          dims = bounds.getSize(new T.Vector3()),
          center = bounds.getCenter(new T.Vector3());
        custom.position.sub(center);
        const wrap = new T.Group();
        wrap.add(custom);
        wrap.scale.set(
          p.w / Math.max(0.001, dims.x),
          p.h / Math.max(0.001, dims.y),
          dims.z > 0.001 ? p.depth / dims.z : 1,
        );
        group.add(wrap);
        let index = 0;
        custom.traverse((obj) => {
          if (!obj.isMesh) return;
          geometry.push(obj.geometry);
          const originals = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          materials.push(...originals);
          const sideIndex =
            index++ === p.modelPart ? (side === "front" ? 0 : 1) : -1;
          obj.material = new T.MeshStandardMaterial({
            map: sideIndex >= 0 ? textures[sideIndex * 2] : null,
            color: sideIndex >= 0 ? "#ffffff" : p.edge,
            side: T.DoubleSide,
            roughness: 0.65,
          });
          materials.push(obj.material);
        });
      }
      if (background === "studio" || background === "gallery") {
        scene.background = new T.Color(
          background === "studio" ? "#c8c5ac" : "#dedbd6",
        );
        const floor = mesh(
          new T.BoxGeometry(max * 3, p.h * 0.08, max * 2),
          new T.MeshStandardMaterial({
            color: background === "studio" ? "#8b7158" : "#bbb6ad",
          }),
          0,
          -p.h * (p.kind === "fan" ? 1.12 : 0.57),
        );
        floor.receiveShadow = true;
      } else if (background !== "transparent")
        scene.background = new T.Color(background);
      scene.add(new T.HemisphereLight(0xffffff, 0x998377, 2));
      const light = new T.DirectionalLight(0xffffff, 2);
      light.position.set(1, 2, 3);
      scene.add(light);
      camera.position.set(
        shot === "侧面" ? max * 1.6 : max * 0.18,
        max * 0.12,
        (side === "front" ? 1 : -1) *
          max *
          (shot === "侧面" ? 0.15 : shot === "特写" ? 0.65 : 1.5),
      );
      camera.aspect = ratio;
      camera.updateProjectionMatrix();
      renderer.setSize(480, 480 / ratio);
      node.replaceChildren(renderer.domElement);
      controls = new OrbitControls(camera, renderer.domElement);
      controls.update();
      const draw = () => renderer.render(scene, camera);
      controls.addEventListener("change", draw);
      draw();
      capture.current = () => {
        renderer.setSize(
          Math.round(size * Math.min(1, ratio)),
          Math.round(size / Math.max(1, ratio)),
        );
        draw();
        try {
          return renderer.domElement.toDataURL("image/png");
        } finally {
          renderer.setSize(480, 480 / ratio);
          draw();
        }
      };
    }
    render().catch((e) => {
      if (!dead) node.textContent = e.message;
    });
    return () => {
      dead = true;
      capture.current = null;
      controls?.dispose();
      geometry.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer?.dispose();
      renderer?.forceContextLoss();
      node.replaceChildren();
    };
  }, [p, side, shot, size, ratio, background]);
  return (
    <div
      ref={host}
      className="product-preview"
      aria-label="三维数字产品效果图"
    />
  );
}
