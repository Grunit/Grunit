const QUANTIZATION = Object.freeze([
  {name:"Q2", multiplier:0.34, quality:"lowest", memoryClass:"very-low"},
  {name:"Q3", multiplier:0.43, quality:"low", memoryClass:"low"},
  {name:"Q4", multiplier:0.55, quality:"balanced", memoryClass:"medium"},
  {name:"Q5", multiplier:0.67, quality:"higher", memoryClass:"high"},
  {name:"Q6", multiplier:0.78, quality:"high", memoryClass:"very-high"},
  {name:"Q8", multiplier:1.0, quality:"highest", memoryClass:"maximum"},
]);
export function analyzeDevice(input = {}) {
  const ram = Number(input.totalRamBytes), free = Number(input.availableRamBytes);
  const storage = Number(input.freeStorageBytes), cores = Number(input.cpuCores), freq = Number(input.cpuMhz);
  const valid = {ram:Number.isFinite(ram)&&ram>0,free:Number.isFinite(free)&&free>0,storage:Number.isFinite(storage)&&storage>0,cores:Number.isFinite(cores)&&cores>0,freq:Number.isFinite(freq)&&freq>0};
  const score = Math.round((valid.ram?Math.min(30,ram/(1024**3)*3):0)+(valid.free?Math.min(30,free/(1024**3)*5):0)+(valid.cores?Math.min(20,cores*2):0)+(valid.freq?Math.min(20,freq/150):0));
  return Object.freeze({score:Math.min(100,score),metrics:Object.freeze({ramBytes:valid.ram?ram:null,availableRamBytes:valid.free?free:null,freeStorageBytes:valid.storage?storage:null,cpuCores:valid.cores?cores:null,cpuMhz:valid.freq?freq:null}),confidence:Object.values(valid).filter(Boolean).length/5,missing:Object.keys(valid).filter(k=>!valid[k])});
}
export function recommendQuantization(modelBytes, device = {}) {
  if(!Number.isFinite(modelBytes)||modelBytes<=0) throw new Error("Invalid model size");
  const freeRam=Number(device.availableRamBytes), freeStorage=Number(device.freeStorageBytes);
  const candidates=QUANTIZATION.map(q=>({ ...q,estimatedBytes:Math.ceil(modelBytes*q.multiplier*1.18), estimatedRamBytes:Math.ceil(modelBytes*q.multiplier*1.35)}));
  const viable=candidates.filter(q=>Number.isFinite(freeRam)&&Number.isFinite(freeStorage)&&q.estimatedRamBytes<=freeRam&&q.estimatedBytes<=freeStorage);
  const recommended=viable.at(-1)||null;
  return Object.freeze({recommended:recommended?.name||null,options:Object.freeze(candidates.map(q=>Object.freeze({...q,compatible:viable.some(v=>v.name===q.name)}))),reason:recommended?"best_quality_within_estimated_limits":"no_quantization_fits_estimated_device_limits"});
}
export function estimatePerformance(device = {}, modelParamsB = 0) {
  const cores=Number(device.cpuCores), frequency=Number(device.cpuMhz), ram=Number(device.availableRamBytes);
  if(!Number.isFinite(cores)||cores<=0||!Number.isFinite(frequency)||frequency<=0||!Number.isFinite(ram)||ram<=0||!Number.isFinite(modelParamsB)||modelParamsB<=0) return Object.freeze({band:"unknown",tokensPerSecond:null});
  const raw=(cores*frequency/1000)/(modelParamsB*1.7);
  const factor=ram>8*1024**3?1.1:ram<3*1024**3?0.65:0.85;
  const tps=Math.max(0.1,Math.round(raw*factor*10)/10);
  return Object.freeze({band:tps>=15?"fast":tps>=5?"moderate":"slow",tokensPerSecond:tps,disclaimer:"Rough CPU-only estimate; actual speed depends on model, backend, thermals and memory bandwidth."});
}
