
class TinyASRCapture extends AudioWorkletProcessor {
  constructor() {
    super(); this.r=sampleRate/16000; this.t=0; this.p=0; this.q=0; this.o=[];
    this.port.onmessage=()=>{this.flush();this.port.postMessage({flushed:true});};
  }
  flush(){if(this.o.length){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer]);}}
  process(i){
    if(!i[0] || !i[0][0])return true;
    const channels=i[0],n=channels[0].length,c=new Float32Array(n),x=new Float32Array(n),r=this.r;
    for(let j=0;j<n;j++){for(const ch of channels)c[j]+=ch[j]/channels.length;}
    for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b;}
    let t=this.t;
    while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r;}
    this.t=t-n;this.p=c[n-1];this.q=x[n-1];
    if(this.o.length>=1600)this.flush();
    return true;
  }
}
registerProcessor("tinyasr-capture",TinyASRCapture);
