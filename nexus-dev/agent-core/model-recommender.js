const MAX_CANDIDATES = 100;
function validId(id) { return typeof id==="string" && /^[a-zA-Z0-9._-]{1,80}$/.test(id); }
export function recommendModels(models, device, {limit=3}={}) {
  if(!Array.isArray(models)||models.length>MAX_CANDIDATES) throw new Error("Invalid model catalog");
  if(!Number.isInteger(limit)||limit<1||limit>10) throw new Error("Invalid result limit");
  const ram=Number(device?.availableRamBytes), storage=Number(device?.freeStorageBytes);
  const cores=Number(device?.cpuCores), mhz=Number(device?.cpuMhz);
  const ranked=models.map(model=>{
    if(!model||!validId(model.id)||!Number.isFinite(model.sizeBytes)||model.sizeBytes<=0) throw new Error("Invalid model metadata");
    const q=typeof model.quantization==="string"?model.quantization.toUpperCase():"Q4";
    const multiplier=({Q2:.34,Q3:.43,Q4:.55,Q5:.67,Q6:.78,Q8:1})[q]||.55;
    const estimate=Math.ceil(model.sizeBytes*multiplier*1.18);
    const ramNeed=Math.ceil(model.sizeBytes*multiplier*1.35);
    const storageOk=Number.isFinite(storage)&&storage>=estimate;
    const ramOk=Number.isFinite(ram)&&ram>=ramNeed;
    const compatible=storageOk&&ramOk;
    const paramB=Number(model.parametersB)||1;
    const raw=Number.isFinite(cores)&&cores>0&&Number.isFinite(mhz)&&mhz>0?(cores*mhz/1000)/(paramB*1.7):null;
    const tps=raw===null?null:Math.max(.1,Math.round(raw*(ram>8*1024**3?1.1:ram<3*1024**3?.65:.85)*10)/10);
    let score=compatible?60:0;
    if(ramOk) score+=15;
    if(storageOk) score+=15;
    if(tps!==null) score+=Math.min(10,tps/2);
    const reasons=[compatible?"fits_estimated_device_limits":"not_compatible",...(ramOk?[]:["ram_shortage"]),...(storageOk?[]:["storage_shortage"])]; if(tps===null) reasons.push("performance_unknown"); else reasons.push(tps>=15?"estimated_fast":tps>=5?"estimated_moderate":"estimated_slow");
    return {id:model.id,name:typeof model.name==="string"?model.name:model.id,quantization:q,estimatedFileBytes:estimate,estimatedRamBytes:ramNeed,compatible,estimatedTokensPerSecond:tps,score:Math.round(score),reasons};
  }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
  return Object.freeze({recommendations:Object.freeze(ranked.slice(0,limit).map(x=>Object.freeze(x))),catalogSize:models.length});
}
