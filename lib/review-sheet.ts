export const issues = [
  "手臂姿态","穿模与接触","构图与位置","躯干朝向","整体姿态","抖动与跳变","头部位置与视线","滑步与平移",
  "人物大小","眼睛与色标","局部缺失与多露","腿脚姿态","卡顿与掉帧","比例与缩放跳变","人物轨迹","漏人或多出人物",
  "模型变形","闪烁和忽隐忽现","悬浮与落地","动作节奏","灯光和曝光","返工自检","旋转异常","漏动作与僵硬",
  "场景缺失或错误","全画面抖动","复审遗留","角色颜色连续性","工程或镜头异常","静物位置与漂移","手持道具",
  "透视与遮挡","互动与接触","机位与取景","上下顺序","附件和版本","道具跟随","切镜错帧","输出清晰度",
  "角色对应","多余动作","对焦模糊","材质与着色","对比画幅与格式","多余手持物","首帧缺人","运镜偏差",
  "白模或对比版缺失","黑帧与画面异常","道具排查",
];
export type Drawing = { tool:"圈"|"箭头"|"文字"; x:number; y:number; u:number; v:number; pair:boolean };
export type Mark = {
  clip:string; frame:number; fps:number; time:number; issue:string; text:string; drawing?:Drawing;
};
export type Sheet = {
  calibrated?:Record<string,number>; marks:Mark[]; checks:Record<string,"已解决"|"仍有问题">; nominate:boolean;
  notes:Record<string,string>; decision:string; scores:Record<string,string>;
};
export const blankSheet:Sheet = { marks:[], checks:{}, nominate:false, notes:{}, decision:"approved", scores:{} };

export function validSheet(value:unknown,extra:string[]=[]): value is Sheet {
  if (!value || typeof value !== "object" || JSON.stringify(value).length > 64000) return false;
  const sheet = value as Sheet;
  const record = (obj:unknown, keys:RegExp, test:(v:string)=>boolean) =>
    !!obj && typeof obj==="object" && !Array.isArray(obj) &&
    Object.entries(obj).every(([key,v])=>keys.test(key) && typeof v==="string" && test(v));
  return typeof sheet.nominate==="boolean" && ["approved","revise","rejected"].includes(sheet.decision)
    && (sheet.calibrated===undefined || (!!sheet.calibrated && typeof sheet.calibrated==="object" && !Array.isArray(sheet.calibrated) &&
      Object.entries(sheet.calibrated).every(([key,v])=>/^\d{1,3}$/.test(key)&&Number.isInteger(v)&&v>=1&&v<=10000000)))
    && record(sheet.notes,/^(approved|revise|rejected)$/,v=>v.length<=1000)
    && record(sheet.scores,/^(alignment|project|export|package)$/,v=>/^\d{0,3}$/.test(v))
    && record(sheet.checks,/^\d{1,3}$/,v=>v==="已解决"||v==="仍有问题")
    && Array.isArray(sheet.marks) && sheet.marks.length<=100 && sheet.marks.every(m=>{
      if (!m || typeof m.clip!=="string" || !m.clip || m.clip.length>1024 ||
          typeof m.text!=="string" || m.text.length>200 || (m.issue!=="" && !issues.includes(m.issue)&&!extra.includes(m.issue)) ||
          !Number.isInteger(m.frame) || m.frame<1 || !Number.isFinite(m.fps) || m.fps<1 || m.fps>240 ||
          !Number.isFinite(m.time) || m.time<0 || Math.abs(m.time-(m.frame-1)/m.fps)>0.0001) return false;
      const d=m.drawing;
      return d===undefined ? Boolean(m.issue||m.text) : Boolean(d && ["圈","箭头","文字"].includes(d.tool)
        && typeof d.pair==="boolean" && [d.x,d.y,d.u,d.v].every(n=>Number.isFinite(n)&&n>=0&&n<=1));
    });
}

export const reviewStates = {pending:"待审核",held:"稍后看",handled:"已处理",check:"状态待核",all:"全部"};
export type ReviewState = keyof typeof reviewStates;
export type BatchItem = {submission:string; id:string; kind:"delivery"|"training"; title:string; username:string;
  state:"pending"|"held"|"approved"|"revise"|"rejected"|"changed"};
export type Batch = {id:string; filters:string; cursor_id:string|null; items:BatchItem[]};
export const batchLabels = {pending:"待审核",held:"稍后看",approved:"通过",revise:"退回",rejected:"不通过",changed:"已变更"};

export function batchLink(batch:Batch,item?:BatchItem) {
  return item ? `/admin/review/${item.id}?source=${item.kind}&batch=${batch.id}&version=${item.submission}`
    : "/admin?view=review&summary="+batch.id+"&"+batch.filters;
}

export function nextItem(batch:Batch, after?:string) {
  const start=after ? batch.items.findIndex(i=>i.submission===after)+1 : 0;
  return [...batch.items.slice(start),...batch.items.slice(0,start)].find(i=>i.state==="pending" && i.submission!==after);
}

// Reconstruct a local list URL from known fields, never redirect to a posted URL.
export function listFilters(raw:string) {
  const source=new URLSearchParams(raw), result=new URLSearchParams();
  for (const name of ["type","status","q","group","page"]) {
    const value=source.get(name);
    if (value) result.set(name,value.slice(0,120));
  }
  return result.toString();
}
