/* Survey chart in local shore coordinates. Depth lines are sampled from the fishing simulation. */
(function(FZ) {
  "use strict";
  const F = FZ.Field;
  function projection(c) {
    const r = c.range, front = r * 1.11, back = r * .27, width = r * .47;
    const point = (X,Z) => ({x: .5 + X/width, y:(front-Z)/(front-back)});
    return {point, world:(x,y)=>[width*(x-.5),front-y*(front-back)], width};
  }
  const palette = [[68,108,96],[43,90,81],[29,74,73],[20,59,65],[15,45,54]];
  function color(f) {
    const k=FZ.U.clamp(f,0,.999)*(palette.length-1), a=Math.floor(k), t=k-a;
    return "rgb("+palette[a].map((n,i)=>Math.round(n+(palette[a+1][i]-n)*t)).join(",")+")";
  }
  function draw(canvas,loc) {
    const box = canvas.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    const W=box.width,H=box.height,d=Math.min(window.devicePixelRatio || 1,2);
    canvas.width=Math.round(W*d); canvas.height=Math.round(H*d);
    const g=canvas.getContext("2d"); g.scale(d,d);
    const c=F.chart(loc), p=projection(c), cols=58, rows=Math.max(22,Math.round(cols*H/W)), cellW=W/cols,cellH=H/rows;
    const v=[], lo=loc.depth[0], span=loc.depth[1]-lo;
    for(let j=0;j<=rows;j++) {
      v[j]=[];
      for(let i=0;i<=cols;i++) v[j][i]=F.depth(loc,...p.world(i/cols,j/rows));
    }
    // Marching squares with interpolation in real metres, reused across orientations.
    const interval=span<=4?.2:span<=9?.5:span<=18?1:2;
    const bands=new Map();
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const values=[v[j][i],v[j][i+1],v[j+1][i+1],v[j+1][i]];
      const x=i*cellW,y=j*cellH;
      g.fillStyle=color((values.reduce((a,b)=>a+b)/4-lo)/span);
      g.fillRect(x,y,cellW+.7,cellH+.7);
      const corners=[[x,y],[x+cellW,y],[x+cellW,y+cellH],[x,y+cellH]];
      const end=Math.floor(Math.max(...values)/interval);
      for(let k=Math.floor(Math.min(...values)/interval)+1;k<=end;k++) {
        const level=k*interval, pts=[];
        for(let edge=0;edge<4;edge++){
          const a=values[edge],next=(edge+1)%4,b=values[next];
          if((a<level)===(b<level))continue;
          const t=(level-a)/(b-a);
          pts.push(corners[edge].map((v,n)=>v+(corners[next][n]-v)*t));
        }
        let band=bands.get(k);
        if(!band){band={path:new Path2D(), label:null};bands.set(k,band);}
        for(let m=0;m+1<pts.length;m+=2){band.path.moveTo(...pts[m]);band.path.lineTo(...pts[m+1]);}
        if(pts.length&&i===Math.floor(cols*.11) && y>12 && y<H-19)band.label=pts[0];
      }
    }
    for(const [k,b] of bands){
      g.strokeStyle=k%2?"#a8c9aa4d":"#bfd8b47d"; g.lineWidth=k%2?.7:1.05; g.stroke(b.path);
    }
    g.strokeStyle="#d1d6ae20";g.lineWidth=.65;g.setLineDash([2,4]);g.beginPath();
    for(let x=W*.1;x<W;x+=W*.16){g.moveTo(x,0);g.lineTo(x,H);}
    for(let y=H*.22;y<H;y+=H*.32){g.moveTo(0,y);g.lineTo(W,y);}
    g.stroke();g.setLineDash([]);
    g.font='10px "Field Rubik","Noto Sans",sans-serif';g.textBaseline="middle";
    let lastY=-100;
    for(const [k,b] of [...bands].sort((a,b)=>(a[1].label?.[1]||0)-(b[1].label?.[1]||0))){
      if(k%2||!b.label||b.label[1]-lastY<24)continue;
      lastY=b.label[1];const label=(k*interval).toFixed(1).replace(".",","); const [x,y]=b.label;
      g.lineWidth=3;g.strokeStyle="#254c49";g.strokeText(label,x,y);g.fillStyle="#d1dfc5";g.fillText(label,x,y);
    }
    const metres=c.range>19?2:1, scale=metres/p.width*W, ax=W-scale-12,ay=H-12;
    g.strokeStyle="#dce6cd";g.lineWidth=1;g.beginPath();g.moveTo(ax,ay-3);g.lineTo(ax,ay);g.lineTo(ax+scale,ay);g.lineTo(ax+scale,ay-3);g.stroke();
    g.fillStyle="#e4edda";g.textAlign="center";g.fillText(metres+" м",ax+scale/2,ay-9);
  }
  F.chartProjection=projection;
  F.drawChart=draw;
})(window.FZ);
