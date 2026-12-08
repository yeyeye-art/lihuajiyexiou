import type { DesignObject, EmbroideryProject } from '../embroidery/types';
import { decode, flatten } from './curves.ts';

/** Work in the same local path coordinates and transform order as the SVG editor. */
export function regionMillimeters(project: EmbroideryProject, object: DesignObject) {
  if (!object.trace || !object.pathData) throw Error('请选择智能描摹区域');
  const rings = decode(object.pathData).map(flatten);
  const result = rings.map(points => {
    const area = points.reduce((sum,[x,y],i) => {
      const next = points[(i+1)%points.length];
      return sum+x*next[1]-y*next[0];
    },0);
    const t = object.transform, pivot = object.pivot || {x:0,y:0};
    const angle = t.rotation*Math.PI/180;
    return {area,points:points.map(([x,y])=>{
      const u=(x-pivot.x)*t.scaleX,v=(y-pivot.y)*t.scaleY;
      return {
        x:(t.x+pivot.x+u*Math.cos(angle)-v*Math.sin(angle))*project.fabric.width/project.settings.canvasWidth,
        y:(t.y+pivot.y+u*Math.sin(angle)+v*Math.cos(angle))*project.fabric.height/project.settings.canvasHeight,
      };
    })};
  });
  const outer=result.filter(r=>r.area>0);
  if(outer.length!==1 || result.some(r=>!r.area || r.points.some(p=>![p.x,p.y].every(Number.isFinite))))throw Error('区域轮廓无效，请检查画布与分区');
  return {outer:outer[0].points,holes:result.filter(r=>r.area<0).map(r=>r.points)};
}
