// Frame numbers in the inspector start at one. Media time always starts at zero.
export const frameTime=(frame:number,fps:number)=>(frame-1)/fps;
export const frameAt=(time:number,fps:number)=>Math.floor(time*fps+1e-6)+1;
export const lastFrame=(seconds:number,fps:number)=>Math.max(1,Math.ceil(seconds*fps-1e-6));

// Read only the video track metadata. Don't treat a variable timebase as a constant frame rate.
export async function clipRate(blob:Pick<Blob,"size"> & {slice(start:number,end:number):{arrayBuffer():Promise<ArrayBuffer>}}):Promise<number|undefined> {
  let budget=2048;
  const read=async (start:number,end:number)=>new DataView(await blob.slice(start,end).arrayBuffer());
  async function* boxes(start:number,end:number) {
    while (start+8<=end && --budget>0) {
      const header=await read(start,Math.min(end,start+16));
      const size=header.getUint32(0),skip=size===1?16:8;
      const length=size===1?Number(header.getBigUint64(8)):size||end-start;
      if (length<skip||start+length>end) return;
      const type=String.fromCharCode(...new Uint8Array(header.buffer,4,4));
      yield {type,start:start+skip,end:start+length};
      start+=length;
    }
  }
  async function find(parent:{start:number;end:number},type:string) {
    for await (const box of boxes(parent.start,parent.end)) if(box.type===type)return box;
  }
  try {
    const moov=await find({start:0,end:blob.size},"moov");
    if(!moov)return;
    for await(const track of boxes(moov.start,moov.end)){
      if(track.type!=="trak")continue;
      const mdia=await find(track,"mdia");
      if(!mdia)continue;
      const handler=await find(mdia,"hdlr");
      if(!handler||(await read(handler.start,handler.start+12)).getUint32(8)!==0x76696465)continue;
      const mdhd=await find(mdia,"mdhd"), minf=await find(mdia,"minf");
      const stbl=minf&&await find(minf,"stbl"), stts=stbl&&await find(stbl,"stts");
      if(!mdhd||!stts)return;
      const clock=await read(mdhd.start,Math.min(mdhd.end,mdhd.start+24));
      const timing=await read(stts.start,Math.min(stts.end,stts.start+16));
      if(timing.getUint32(4)!==1)return;
      const rate=clock.getUint32(clock.getUint8(0)===1?20:12)/timing.getUint32(12);
      return rate>=1&&rate<=240?rate:undefined;
    }
  } catch { return; }
}
