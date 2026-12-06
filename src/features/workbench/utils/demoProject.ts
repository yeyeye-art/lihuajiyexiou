import type { EmbroideryProject } from '../embroidery/types';
import pear from '../pear.json';

export function createLihuaDemo(): EmbroideryProject {
  return structuredClone(pear) as EmbroideryProject;
}
