const fs=require('node:fs')
const records=require('../src/xiaoli/records.json')
const questions=records.filter(r=>r.sources.length&&r.title.length>=2).map(r=>({question:'介绍'+r.title,record:r.id}))
const fixed={'分析当前作品':'inspect','查看当前区域':'inspect','推荐花瓣针法':'plan','比较方案':'plan','简化工艺':'plan','改为叶脉方向':'plan','修复越界针迹':'repair','改为青绿配色':'palette','推荐梨白配色':'palette','推荐朱砂配色':'palette','检查针迹问题':'diagnose','诊断当前针迹':'diagnose','查询上次试绣':'trials','查看历史试绣记录':'trials','生成工艺说明书':'report','预览丝线仿真':'simulation','导出工程':'export','火星刺星针':'knowledge'}
for(const [question,action] of Object.entries(fixed))questions.push({question,action})
fs.writeFileSync('tests/questions.json',JSON.stringify(questions,null,2))

