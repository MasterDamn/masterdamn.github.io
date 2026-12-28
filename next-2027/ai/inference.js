// Each worker owns one CPU session. Closing it frees the WebAssembly heap.
self.onmessage=async({data:{pixels,model,wasm,fine}})=>{
 try {
  const lib=self.ort
  lib.env.logLevel='error'
  lib.env.wasm.numThreads=1
  lib.env.wasm.simd=true
  lib.env.wasm.proxy=false
  const runtime=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))
  lib.env.wasm.wasmPaths={'ort-wasm-simd.wasm':runtime}
  const n=fine?1024:320,k=n*n
  const x=new Float32Array(3*k)
  const mean=fine?[.5,.5,.5]:[.485,.456,.406]
  const sd=fine?[1,1,1]:[.229,.224,.225]
  for(let j=0;j<3;j++)for(let i=0;i<k;i++)x[i+k*j]=(pixels[4*i+j]/255-mean[j])/sd[j]
  const s=await lib.InferenceSession.create(model,{logSeverityLevel:3,executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false})
  URL.revokeObjectURL(runtime)
  self.postMessage({stage:'分离主体与背景…'})
  const result=await s.run({[s.inputNames[0]]:new lib.Tensor('float32',x,[1,3,n,n])},[s.outputNames[0]])
  const pred=result[s.outputNames[0]].data
  if(pred.length!==k)throw Error('模型输出尺寸不匹配')
  let lo=1,hi=0
  for(const v of pred){lo=Math.min(lo,v);hi=Math.max(hi,v)}
  if(!(hi-lo>.04))throw Error('未找到明确的主体')
  const matte=new Uint8ClampedArray(k)
  for(let i=0;i<k;i++)matte[i]=255*(pred[i]-lo)/(hi-lo)
  self.postMessage({matte},[matte.buffer])
 }catch(e){self.postMessage({error:e.message||String(e)})}
}
