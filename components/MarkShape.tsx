import type { Mark } from "@/lib/review-sheet";

export function Shape({mark}:{mark:Pick<Mark,"drawing"|"issue"|"text">}) {
  const d=mark.drawing;
  if(!d)return null;
  const x=d.x*1000,y=d.y*600,u=d.u*1000,v=d.v*600;
  const angle=Math.atan2(v-y,u-x)*180/Math.PI;
  return (d.pair?[0,y<300?300:-300]:[0]).map(offset=>
    <g key={offset} transform={`translate(0 ${offset})`} stroke="currentColor" fill="none" strokeWidth={5}>
      {d.tool==="圈"?<ellipse cx={(x+u)/2} cy={(y+v)/2} rx={Math.max(18,Math.abs(x-u)/2)} ry={Math.max(18,Math.abs(y-v)/2)}/>:
        d.tool==="箭头"?<><path d={`M${x},${y} L${u},${v}`}/><path transform={`translate(${u} ${v}) rotate(${angle})`} d="M-20,-12 L0,0 L-20,12"/></>:
        <text x={x} y={y} fill="currentColor" stroke="none" fontSize={32}>{mark.text||mark.issue}</text>}
    </g>);
}
