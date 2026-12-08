import type {ComponentType} from 'react'
type Lab = {materials:Record<string,unknown>[];trials:Record<string,unknown>[];reviews:Record<string,unknown>[]}
declare const CraftLab:ComponentType<{project:object;regions:object[];change:(fn:(previous:Lab)=>Lab)=>void;restore:(file:File)=>Promise<void>}>
export default CraftLab
