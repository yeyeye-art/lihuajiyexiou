import { useEffect, useState } from 'react';
import type { Pattern } from '../types';
import { resolveAsset } from '../utils/download';
import { verifyAicPatternImage } from '../../assets/world-motifs-aic.js';
import { verifyCmaPatternImage } from '../../assets/world-motifs-cma.js';

export function TeachingStudy({pattern: p, study}: {pattern: Pattern; study: NonNullable<Pattern['study']>}) {
  const [image, setImage] = useState('');
  const [message, setMessage] = useState('正在核对馆方图像…');
  useEffect(() => {
    const controller = new AbortController();
    const unavailable = '馆方图像暂不可用，可点击原始出处查看。';
    async function load() {
      setImage('');
      setMessage('正在核对馆方图像…');
      try {
        const res = await fetch(p.sourceApiUrl!, {signal:controller.signal});
        if (!res.ok) throw Error();
        const object = await res.json();
        const verify = p.sourcePlatform === 'AIC' ? verifyAicPatternImage : verifyCmaPatternImage;
        const checked = verify({...p, culture:p.culture?.[0]}, object);
        if (!checked.ok || !checked.image) { if (!controller.signal.aborted) setMessage(unavailable); return; }
        if (!controller.signal.aborted) setImage(checked.image);
      } catch {
        if (!controller.signal.aborted) setImage(study.verifiedImage);
      }
    }
    void load();
    return () => controller.abort();
  }, [p, study]);
  return <div className="teaching-study">
    <section><h3>馆藏原物</h3>
      {image ? <img src={image} alt={p.originalTitle} onError={()=>{setImage('');setMessage('图片未载入，请查看原始出处。');}}/> : <p role="status">{message}</p>}
      <h4>{study.objectLabel}</h4><p lang="en">{p.originalTitle}</p><p>{p.source} · {p.accession}</p>
      <p>原件年代：{study.dateLabel}（{p.date}）</p><p>原件材质：{study.medium}</p>
      <small>馆藏资料核对于 {study.checkedOn}</small><details><summary>馆方材质原文</summary>{p.technique}</details>
    </section>
    <section><h3>梨花季教学重绘</h3><img src={resolveAsset(p.image)} alt={p.title}/>
      <h4>重绘取舍</h4><p>{study.redraw}</p><h4>动手练习</h4><p>{study.practice}</p>
      <p>设计联想词：{study.designTerms.join('、')}</p><small>数字练习建议 · 尚待实体试绣</small>
    </section>
  </div>;
}
