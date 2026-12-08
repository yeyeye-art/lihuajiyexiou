/**
 * V5.4-E: 数字仿真与实物绣面对比
 * 图像校正、轮廓叠加、色差计算
 */

// ============ 色差计算（CIEDE2000简化版） ============

/**
 * RGB转Lab色彩空间
 */
export function rgbToLab(r: number, g: number, b: number): { L: number; a: number; b: number } {
  // sRGB -> Linear
  const rs = r / 255, gs = g / 255, bs = b / 255
  const rl = rs > 0.04045 ? Math.pow((rs + 0.055) / 1.055, 2.4) : rs / 12.92
  const gl = gs > 0.04045 ? Math.pow((gs + 0.055) / 1.055, 2.4) : gs / 12.92
  const bl = bs > 0.04045 ? Math.pow((bs + 0.055) / 1.055, 2.4) : bs / 12.92

  // Linear RGB -> XYZ
  const x = rl * 0.4124 + gl * 0.3576 + bl * 0.1805
  const y = rl * 0.2126 + gl * 0.7152 + bl * 0.0722
  const z = rl * 0.0193 + gl * 0.1192 + bl * 0.9505

  // XYZ -> Lab (D65)
  const xn = 0.95047, yn = 1.0, zn = 1.08883
  const fx = x / xn > 0.008856 ? Math.cbrt(x / xn) : (7.787 * (x / xn) + 16 / 116)
  const fy = y / yn > 0.008856 ? Math.cbrt(y / yn) : (7.787 * (y / yn) + 16 / 116)
  const fz = z / zn > 0.008856 ? Math.cbrt(z / zn) : (7.787 * (z / zn) + 16 / 116)

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  }
}

/**
 * 简化的CIE76色差计算（欧氏距离）
 */
export function colorDifferenceE76(
  lab1: { L: number; a: number; b: number },
  lab2: { L: number; a: number; b: number }
): number {
  const dL = lab1.L - lab2.L
  const da = lab1.a - lab2.a
  const db = lab1.b - lab2.b
  return Math.sqrt(dL * dL + da * da + db * db)
}

/**
 * Hex颜色字符串转RGB
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!result) return { r: 0, g: 0, b: 0 }
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16),
  }
}

/**
 * 计算两种颜色的差异值（ΔE）
 */
export function calculateColorDeltaE(hex1: string, hex2: string): number {
  const rgb1 = hexToRgb(hex1)
  const rgb2 = hexToRgb(hex2)
  const lab1 = rgbToLab(rgb1.r, rgb1.g, rgb1.b)
  const lab2 = rgbToLab(rgb2.r, rgb2.g, rgb2.b)
  return Math.round(colorDifferenceE76(lab1, lab2) * 100) / 100
}

// ============ 对比报告 ============
export interface ComparisonReport {
  regionId: string
  regionName: string

  // 数字设计值
  designColor: string
  designWidthMm: number
  designHeightMm: number

  // 实物测量值
  measuredColor?: string
  measuredWidthMm?: number
  measuredHeightMm?: number

  // 差异
  colorDeltaE?: number
  sizeDeviationPercent?: number

  // 人工标注
  notes: string
  issues: string[]
}

export function generateComparisonReport(
  regionId: string,
  regionName: string,
  designColor: string,
  measuredColor: string | undefined,
  designSize: { width: number; height: number },
  measuredSize: { width: number; height: number } | undefined
): ComparisonReport {
  const report: ComparisonReport = {
    regionId,
    regionName,
    designColor,
    designWidthMm: designSize.width,
    designHeightMm: designSize.height,
    measuredColor,
    measuredWidthMm: measuredSize?.width,
    measuredHeightMm: measuredSize?.height,
    notes: '',
    issues: [],
  }

  if (measuredColor) {
    report.colorDeltaE = calculateColorDeltaE(designColor, measuredColor)
  }

  if (measuredSize) {
    const wDev = (measuredSize.width - designSize.width) / designSize.width * 100
    const hDev = (measuredSize.height - designSize.height) / designSize.height * 100
    report.sizeDeviationPercent = Math.round(((wDev + hDev) / 2) * 100) / 100
  }

  return report
}
/** CIEDE2000, reference viewing conditions (kL=kC=kH=1). */
export function deltaE00(p:{L:number;a:number;b:number}, q:typeof p){
 const rad=Math.PI/180
 const chroma=(v:typeof p)=>Math.hypot(v.a,v.b)
 const mean=(chroma(p)+chroma(q))/2
 const g=(1-Math.sqrt(mean**7/(mean**7+25**7)))/2
 const c1=Math.hypot(p.a*(1+g),p.b),c2=Math.hypot(q.a*(1+g),q.b)
 const hue=(v:typeof p)=>(Math.atan2(v.b,v.a*(1+g))/rad+360)%360
 const h1=hue(p),h2=hue(q)
 let dh=h2-h1
 if(!c1||!c2)dh=0
 else if(Math.abs(dh)>180)dh-=Math.sign(dh)*360
 let h=(h1+h2)/2
 if(!c1||!c2)h=h1+h2
 else if(Math.abs(h1-h2)>180)h+=h<180?180:-180
 const l=(p.L+q.L)/2,c=(c1+c2)/2
 const t=1-.17*Math.cos((h-30)*rad)+.24*Math.cos(2*h*rad)+.32*Math.cos((3*h+6)*rad)-.2*Math.cos((4*h-63)*rad)
 const dL=(q.L-p.L)/(1+.015*(l-50)**2/Math.sqrt(20+(l-50)**2))
 const dC=(c2-c1)/(1+.045*c)
 const dH=2*Math.sqrt(c1*c2)*Math.sin(dh*rad/2)/(1+.015*c*t)
 const rt=-2*Math.sqrt(c**7/(c**7+25**7))*Math.sin(60*rad*Math.exp(-(((h-275)/25)**2)))
 return Math.sqrt(dL*dL+dC*dC+dH*dH+rt*dC*dH)
}
export function hexDelta00(a:string,b:string){
 const lab=(s:string)=>{const {r,g,b}=hexToRgb(s);return rgbToLab(r,g,b)}
 return Number(deltaE00(lab(a),lab(b)).toFixed(2))
}
