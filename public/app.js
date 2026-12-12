import { ASSETS, RISK_FREE_RATE, buildEfficientFrontier, portfolioStats, frontierReturn, adjustedCorrelation } from "../src/portfolio.js";

const $ = selector => document.querySelector(selector);
const cv = $("#cv");
const ctx = cv.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion:reduce)").matches;

let dial = 0;
let model = buildEfficientFrontier(dial);
let weights = [.45, .25, .15, .05, 0, .10];
let displayedWeights = weights.map(() => 0);
let storm = 0;
let stormStarted = -1;
let drag = false;
let width = 0;
let height = 0;
let skyHeight = 0;
let groundY = 0;
let time = 0;
const colors = {};

$("#rows").innerHTML = ASSETS.map((asset, i) => `
  <div class="row">
    <i style="background:${asset.c}"></i>
    <span>${asset.n}<em>${asset.r}</em></span>
    <output id="o${i}"></output>
    <input type="range" min="0" max="100" value="0" id="r${i}" aria-label="${asset.n} weight">
  </div>`).join("");

ASSETS.forEach((asset, i) => {
  $("#r" + i).oninput = event => setWeight(i, Number(event.target.value) / 100);
});

function setWeight(index, value) {
  const rest = 1 - weights[index];
  weights = weights.map((weight, i) => i === index
    ? value
    : rest > 1e-9 ? weight * (1 - value) / rest : (1 - value) / (ASSETS.length - 1));
  sync();
}

function sync() {
  weights.forEach((weight, i) => {
    $("#r" + i).value = Math.round(weight * 100);
    $("#o" + i).textContent = Math.round(weight * 100) + "%";
  });
}

function go(nextWeights) {
  weights = [...nextWeights];
  sync();
}

$("#best").onclick = () => go(model.maxSharpe.weights);
$("#even").onclick = () => go(ASSETS.map(() => 1 / ASSETS.length));
$("#storm").onclick = () => stormStarted = performance.now();
$("#dial").oninput = event => {
  dial = Number(event.target.value) / 100;
  model = buildEfficientFrontier(dial);
  $("#dl").textContent = dial < -.6 ? "independent" : dial < -.15 ? "loosely tied" : dial < .15 ? "as observed" : dial < .6 ? "huddled" : "in lockstep";
};

function pick(event) {
  const rect = cv.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (y > skyHeight) return;

  const risk = (x - 46) / (width - 64) * .26;
  const point = model.frontier.reduce((closest, candidate) =>
    Math.abs(candidate.risk - risk) < Math.abs(closest.risk - risk) ? candidate : closest
  );
  go(point.weights);
}

cv.onpointerdown = event => {
  if (event.clientY - cv.getBoundingClientRect().top < skyHeight) {
    drag = true;
    cv.setPointerCapture(event.pointerId);
    pick(event);
  }
};
cv.onpointermove = event => { if (drag) pick(event); };
cv.onpointerup = cv.onpointercancel = () => drag = false;

function readColors() {
  const styles = getComputedStyle(document.documentElement);
  ["bg","sky","ink","mute","line","soil","vine","stem","leaf","root","core"].forEach(name => {
    colors[name] = styles.getPropertyValue("--" + name).trim();
  });
}

matchMedia("(prefers-color-scheme:dark)").onchange = readColors;
new MutationObserver(readColors).observe(document.documentElement, { attributes: true });

function resize() {
  const pixelRatio = devicePixelRatio || 1;
  width = cv.clientWidth;
  height = Math.round(Math.min(720, Math.max(480, width * .84)));
  cv.width = width * pixelRatio;
  cv.height = height * pixelRatio;
  cv.style.height = height + "px";
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  skyHeight = height * .42;
  groundY = height - 86;
}

addEventListener("resize", resize);

const chartX = risk => 46 + risk / .26 * (width - 64);
const chartY = returnValue => skyHeight - 28 - returnValue / .13 * (skyHeight - 48);

function leaf(x, y, angle, length) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * .5, -length * .3, length, 0);
  ctx.quadraticCurveTo(length * .5, length * .3, 0, 0);
  ctx.fill();
  ctx.restore();
}

function flower(index) {
  if (index === 0) {
    for (let k = 0; k < 12; k++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.ellipse(0, -10, 3, 6.5, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = colors.core;
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill();
  } else if (index === 1) {
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.bezierCurveTo(-9,-12,-4,-16,-3,-20);
    ctx.lineTo(0,-14); ctx.lineTo(3,-20); ctx.bezierCurveTo(4,-16,9,-12,7,0);
    ctx.bezierCurveTo(4,4,-4,4,-7,0); ctx.fill();
  } else if (index === 2) {
    for (let k = 0; k < 7; k++) {
      ctx.beginPath(); ctx.ellipse(k % 2 ? 2.5 : -2.5, -k * 5.5 - 2, 2.6, 3.6-k*.2, 0, 0, 7); ctx.fill();
    }
  } else if (index === 3) {
    ctx.beginPath(); ctx.ellipse(0, -12, 3.6, 12, 0, 0, 7); ctx.fill();
  } else if (index === 4) {
    [[-5,-6,3.8],[5,-8,3.8],[0,-14,4]].forEach(([x,y,r]) => { ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); });
  } else {
    for (let k = -2; k < 3; k++) leaf(0, 0, -Math.PI/2+k*.55, 15-Math.abs(k)*2.5);
  }
}

function plant(x, y, height, sway, droop, index, phase, alpha) {
  const asset = ASSETS[index];
  const lean = sway * Math.min(1, height/140) * (Math.sin(time*1.1+phase)+.4*Math.sin(time*2.3+phase*2));
  const topX = x + lean;
  const topY = y - height;
  const qx = x + lean*.2 + (index%2 ? 7 : -7)*height/150;
  const qy = y - height*.55;

  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colors.stem; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo(qx,qy,topX,topY); ctx.stroke();
  ctx.fillStyle = colors.leaf;
  [.22,.4,.58].forEach((position, k) => {
    const u = 1-position;
    const px = u*u*x + 2*u*position*qx + position*position*topX;
    const py = u*u*y + 2*u*position*qy + position*position*topY;
    leaf(px,py,k%2 ? -.7+droop*1.3 : Math.PI+.7-droop*1.3,(index===3?20:15)*(1-position*.5));
  });

  const rotation = Math.atan2(topY-qy,topX-qx)+Math.PI/2;
  const scale = Math.min(1.15,Math.max(.65,height/110));
  ctx.save(); ctx.translate(topX,topY); ctx.rotate(rotation); ctx.scale(scale,scale);
  ctx.fillStyle = asset.c; flower(index); ctx.restore(); ctx.globalAlpha = 1;
}

function frame(timestamp) {
  time = timestamp / 1000;
  for (let i = 0; i < ASSETS.length; i++) displayedWeights[i] += (weights[i]-displayedWeights[i])*.08;

  if (stormStarted >= 0) {
    const progress = (timestamp-stormStarted)/5500;
    if (progress >= 1) { stormStarted=-1; storm=0; }
    else storm = Math.pow(Math.sin(Math.PI*progress),.8);
  }

  const stats = portfolioStats(displayedWeights, model.covariance);
  const risk = stats.risk;
  const variance = risk*risk;
  const correlation = adjustedCorrelation(dial);
  const stormReturns = ASSETS.map((asset,i) => -1.2 * asset.s * correlation[i][2]);
  const loss = displayedWeights.reduce((sum, weight,i) => sum+weight*stormReturns[i],0);

  ctx.clearRect(0,0,width,height);
  ctx.fillStyle = colors.bg; ctx.fillRect(0,0,width,height);
  const gradient = ctx.createLinearGradient(0,0,0,skyHeight);
  gradient.addColorStop(0,colors.sky); gradient.addColorStop(1,colors.bg);
  ctx.fillStyle = gradient; ctx.fillRect(0,0,width,skyHeight);

  ctx.strokeStyle = colors.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(46,chartY(0)); ctx.lineTo(width-14,chartY(0)); ctx.moveTo(46,chartY(0)); ctx.lineTo(46,16); ctx.stroke();

  ctx.fillStyle = colors.mute; ctx.font="11px ui-sans-serif,system-ui,sans-serif";
  [0,.1,.2].forEach(value => { ctx.textAlign="center"; ctx.fillText(Math.round(value*100)+"%",chartX(value),chartY(0)+14); });
  ctx.textAlign="right";
  [0,.05,.1].forEach(value => ctx.fillText(Math.round(value*100)+"%",40,chartY(value)+4));
  ctx.fillText("risk",width-14,chartY(0)-6); ctx.textAlign="left"; ctx.fillText("return",52,26); ctx.textAlign="right";
  ctx.fillText("tap the sky to pick a mix on the vine",width-14,26);

  ctx.fillStyle = colors.mute; ctx.globalAlpha=.28;
  model.randomPortfolios.forEach(point => { ctx.beginPath(); ctx.arc(chartX(point.risk),chartY(point.returnValue),1.6,0,7); ctx.fill(); });
  ctx.globalAlpha=1;

  ctx.strokeStyle = colors.vine; ctx.lineWidth=2; ctx.beginPath();
  model.frontier.forEach((point,i) => i ? ctx.lineTo(chartX(point.risk),chartY(point.returnValue)) : ctx.moveTo(chartX(point.risk),chartY(point.returnValue)));
  ctx.stroke();

  ctx.fillStyle=colors.vine; ctx.globalAlpha=.7;
  model.frontier.forEach((point,i) => {
    if(i%3===1 && i<model.frontier.length-1){
      const next=model.frontier[i+1];
      leaf(chartX(point.risk),chartY(point.returnValue),Math.atan2(chartY(next.returnValue)-chartY(point.returnValue),chartX(next.risk)-chartX(point.risk))+(i%2?-1:1)*.9,9);
    }
  });
  ctx.globalAlpha=1;

  ctx.font="11px ui-sans-serif,system-ui,sans-serif";
  [[model.minimumRisk,"calm corner",14],[model.maxSharpe,"sweet spot",-9]].forEach(([point,label,offset]) => {
    ctx.strokeStyle=colors.vine; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(chartX(point.risk),chartY(point.returnValue),5,0,7); ctx.stroke();
    ctx.fillStyle=colors.mute; ctx.textAlign="left"; ctx.fillText(label,chartX(point.risk)+9,chartY(point.returnValue)+offset);
  });

  if(risk>1e-4){
    const bloomX=chartX(risk), bloomY=chartY(stats.returnValue), frontierY=chartY(frontierReturn(model.frontier,risk));
    const efficiency=1-Math.min(1,Math.max(0,frontierReturn(model.frontier,risk)-stats.returnValue)/.025);
    ctx.save(); ctx.translate(bloomX,bloomY); ctx.fillStyle="#d78fa0";
    for(let k=0;k<8;k++){ ctx.save(); ctx.rotate(k*Math.PI/4+time*.1); ctx.translate(0,-(3+5*efficiency)); ctx.globalAlpha=.55+.45*efficiency;
      ctx.beginPath(); ctx.ellipse(0,0,2.5+2*efficiency,3+6*efficiency,0,0,7); ctx.fill(); ctx.restore(); }
    ctx.restore();
  }

  ctx.fillStyle=colors.soil; ctx.globalAlpha=.55; ctx.fillRect(0,groundY,width,height-groundY); ctx.globalAlpha=1;
  ctx.strokeStyle=colors.line; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(0,groundY); ctx.lineTo(width,groundY); ctx.stroke();

  const slot=(width-28)/ASSETS.length;
  const center=index=>14+slot*(index+.5);
  ctx.strokeStyle=colors.root; ctx.globalAlpha=.55;
  for(let i=0;i<ASSETS.length;i++) for(let j=i+1;j<ASSETS.length;j++){
    const rootStrength=displayedWeights[i]*displayedWeights[j]*model.covariance[i][j];
    if(rootStrength<.003) continue;
    ctx.lineWidth=Math.min(3.5,rootStrength*70); ctx.beginPath(); ctx.moveTo(center(i),groundY+2);
    ctx.quadraticCurveTo((center(i)+center(j))/2,groundY+12+(j-i)*10,center(j),groundY+2); ctx.stroke();
  }
  ctx.globalAlpha=1;

  const room=groundY-skyHeight-8;
  ASSETS.forEach((asset,i)=>{
    const weight=displayedWeights[i];
    const count=weight<.015?0:Math.max(1,Math.min(8,Math.round(weight*14)));
    const marginalRisk=stats.marginal[i]/(variance||1);
    const droop=Math.max(-.15,Math.min(.9,(marginalRisk-1)*.9));
    const alpha=1-.4*Math.min(1,Math.max(0,marginalRisk-1));

    for(let k=0;k<count;k++){
      const randomness=Math.abs(Math.sin(i*13.7+k*7.3));
      const x=center(i)+(count>1?((k+.5)/count-.5)*slot*.8:0);
      const height=room*(.3+.7*asset.m/.12)*(.8+.2*randomness)*Math.max(.25,1+1.6*stormReturns[i]*storm)*Math.min(1,.55+weight*2);
      plant(x,groundY,height,(3+asset.s*50)*(1+3*storm)*(reducedMotion?.25:1),droop,i,i*2+k,alpha);
    }
    ctx.fillStyle=colors.ink; ctx.font="13px ui-serif,Georgia,serif"; ctx.textAlign="center"; ctx.fillText(asset.n,center(i),groundY+54);
    ctx.fillStyle=colors.mute; ctx.font="11px ui-sans-serif,system-ui,sans-serif"; ctx.fillText(Math.round(weight*100)+"%",center(i),groundY+70);
  });

  $("#ret").textContent=(stats.returnValue*100).toFixed(1)+"%";
  $("#risk").textContent=(risk*100).toFixed(1)+"%";
  $("#shp").textContent=risk>1e-4?((stats.returnValue-RISK_FREE_RATE)/risk).toFixed(2):"–";
  $("#stm").textContent=(loss*100).toFixed(1)+"%";

  requestAnimationFrame(frame);
}

readColors();
resize();
sync();
requestAnimationFrame(frame);
