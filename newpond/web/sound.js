"use strict";
// Short shaped noise bursts reproduce the swish, droplets and pawl without electronic tones.
const sound={
  ac:null,last:-3,
  start(){try{if(!this.ac)this.ac=new (window.AudioContext||window.webkitAudioContext)();if(this.ac.state==="suspended")this.ac.resume().catch(()=>{});}catch(e){}},
  noise(delay,len,from,to,amp,filter="lowpass"){
    const a=this.ac;if(!a||!pond.sound||a.state!=="running")return;
    const t=a.currentTime+delay,buf=a.createBuffer(1,Math.ceil(a.sampleRate*len),a.sampleRate),v=buf.getChannelData(0);
    for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1;
    const n=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();n.buffer=buf;f.type=filter;f.Q.value=.58;
    f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+len);
    g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(amp,t+Math.min(.032,len*.16));g.gain.exponentialRampToValueAtTime(.001,t+len);
    n.connect(f);f.connect(g);g.connect(a.destination);n.start(t);n.onended=()=>{n.disconnect();f.disconnect();g.disconnect();};
  },
  play(name){if(name==="cast"){this.noise(0,.35,480,2400,.46,"bandpass");this.noise(.17,.18,3100,900,.16);}
    else if(name==="splash"||name==="hit"){this.noise(0,.17,1150,180,name==="hit"?1.5:1.0);this.noise(.025,.35,4800,800,.69);for(let i=0;i<5;i++)this.noise(.12+i*.034,.045,1800+i*180,600,.18);}
    else if(name==="hook"){this.noise(0,.09,2200,480,.52);this.noise(.045,.15,760,190,.47);}
    else this.noise(0,.10,2900,290,.39);},
  drag(t){if(t-this.last<.105)return;this.last=t;for(let i=0;i<3;i++)this.noise(i*.029,.024,2600,675,.63,"bandpass");}
};
