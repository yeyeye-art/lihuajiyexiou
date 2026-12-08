import { rectify } from "./perspective.js";
import React, { useState } from "react";
import { calculateColorDeltaE, hexDelta00 } from "./color-difference.ts";
export default function Compare({ regions, lab, change }) {
  const [photo, setPhoto] = useState(""),
    [sample, setSample] = useState(""),
    [region, setRegion] = useState(""),
    [error, setError] = useState("");
  const [corners, setCorners] = useState(null),
    [original, setOriginal] = useState(""),
    [control, setControl] = useState([]);
  const selected = regions.find((r) => r.id === region) || regions[0];
  async function load(file) {
    if (!file) return;
    try {
      if (file.size > 12 * 1024 * 1024) throw Error("照片须小于 12 MB");
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bitmap.width * scale));
      c.height = Math.max(1, Math.round(bitmap.height * scale));
      c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
      bitmap.close();
      setCorners(null);
      setOriginal("");
      setControl([]);
      setPhoto(c.toDataURL("image/jpeg", 0.9));
      setSample("");
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  function pick(e) {
    const img = e.currentTarget,
      rect = img.getBoundingClientRect(),
      c = document.createElement("canvas");
    if (corners) {
      const next = [
        ...corners,
        {
          x: ((e.clientX - rect.left) * img.naturalWidth) / rect.width,
          y: ((e.clientY - rect.top) * img.naturalHeight) / rect.height,
        },
      ];
      if (next.length < 4) setCorners(next);
      else {
        try {
          const corrected = rectify(img, next);
          setOriginal(photo);
          setPhoto(corrected);
          setControl(next);
          setSample("");
          setError("");
        } catch (err) {
          setError(err.message);
        }
        setCorners(null);
      }
      return;
    }
    c.width = c.height = 1;
    const ctx = c.getContext("2d");
    ctx.drawImage(
      img,
      Math.floor(((e.clientX - rect.left) * img.naturalWidth) / rect.width),
      Math.floor(((e.clientY - rect.top) * img.naturalHeight) / rect.height),
      1,
      1,
      0,
      0,
      1,
      1,
    );
    setSample(
      "#" +
        Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
    );
  }
  return (
    <section>
      <h3>实物照片与区域色差</h3>
      <label>
        试绣照片{" "}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => load(e.target.files[0])}
        />
      </label>
      {photo && !original && (
        <button onClick={() => setCorners(corners ? null : [])}>
          {corners ? "取消校正" : "四角透视校正"}
        </button>
      )}
      {corners && (
        <p>请选择{["左上", "右上", "右下", "左下"][corners.length]}角</p>
      )}
      {original && (
        <button
          onClick={() => {
            setPhoto(original);
            setOriginal("");
            setControl([]);
            setSample("");
          }}
        >
          恢复原照片
        </button>
      )}
      {photo && (
        <img
          src={photo}
          alt="点击试绣照片取色"
          style={{ display: "block", maxWidth: "100%", maxHeight: 380 }}
          onClick={pick}
        />
      )}
      <label>
        设计区域{" "}
        <select
          value={selected?.id || ""}
          onChange={(e) => setRegion(e.target.value)}
        >
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {sample && selected && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            change((prev) => ({
              ...prev,
              observations: [
                ...(prev.observations || []),
                {
                  ...data,
                  id: crypto.randomUUID(),
                  version: 1,
                  photo,
                  original,
                  control,
                  sample,
                  region: selected.id,
                  target: selected.color,
                  delta: calculateColorDeltaE(selected.color, sample),
                  delta00: hexDelta00(selected.color, sample),
                  date: new Date().toISOString(),
                },
              ],
            }));
            setPhoto("");
            setSample("");
          }}
        >
          <p>
            样本 {sample} · 设计 {selected.color} · ΔE76{" "}
            {calculateColorDeltaE(selected.color, sample)} · ΔE00{" "}
            {hexDelta00(selected.color, sample)}。光照和相机白平衡会影响读数。
          </p>
          <label>
            关联试绣{" "}
            <select name="trial" required>
              {lab.trials.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            修改前线距 mm{" "}
            <input
              type="number"
              min="0.05"
              max="20"
              step="0.01"
              name="previousSpacing"
              required
            />
          </label>
          <label>
            调整后试绣线距 mm{" "}
            <input
              type="number"
              min="0.05"
              max="20"
              step="0.01"
              name="nextSpacing"
              required
            />
          </label>
          <label>
            记录人 <input name="author" required />
          </label>
          <label>
            实测线距、光源与调整建议 <textarea name="note" required />
          </label>
          <button disabled={!lab.trials.length}>保存照片与校准记录</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {(lab.observations || []).map((o, i) => (
        <details key={i}>
          <summary>
            {o.date} · ΔE76 {o.delta}{" "}
            {o.delta00 != null && "· ΔE00 " + o.delta00}
          </summary>
          <p>
            {o.author}{" "}
            {o.previousSpacing &&
              o.previousSpacing + " → " + o.nextSpacing + " mm"}{" "}
            {o.note}
          </p>
          <img src={o.photo} width="240" alt="留档试绣照片" />
        </details>
      ))}
    </section>
  );
}
