const history = [];
const maxPoints = 90;

const reqEl = document.getElementById("reqRate");
const errEl = document.getElementById("errRate");
const latencyEl = document.getElementById("latency");
const thresholdEl = document.getElementById("threshold");
const volatilityEl = document.getElementById("volatility");
const faultEl = document.getElementById("fault");
const statusLine = document.getElementById("statusLine");
const feedEl = document.getElementById("feed");
const canvas = document.getElementById("chart");
const ctx = canvas.getContext("2d");

let timer = null;
let running = true;

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function std(values) {
  const m = mean(values);
  const variance = mean(values.map((x) => (x - m) ** 2));
  return Math.sqrt(variance);
}

function pushFeed(severity, message) {
  const li = document.createElement("li");
  const time = new Date().toLocaleTimeString();
  li.innerHTML = `<span class="badge">${severity}</span>${time} - ${message}`;
  li.style.color = severity === "HIGH" ? "#ff6f7f" : severity === "MED" ? "#ffc857" : "#8cd3ff";
  feedEl.prepend(li);
  if (feedEl.children.length > 14) feedEl.removeChild(feedEl.lastChild);
}

function sample() {
  const vol = Number(volatilityEl.value) / 100;
  const fault = Number(faultEl.value) / 100;

  const baseReq = 780 + Math.sin(Date.now() / 1800) * 110;
  const req = Math.max(120, baseReq + (Math.random() - 0.5) * 420 * vol);

  const err = Math.max(0, (1.3 + Math.random() * 0.9 * vol + Math.random() * 6 * fault));
  const latency = Math.max(40, 120 + err * 24 + Math.random() * 85 * vol + Math.sin(Date.now() / 1500) * 20);

  const point = {
    req: Number(req.toFixed(1)),
    err: Number(err.toFixed(2)),
    latency: Number(latency.toFixed(1))
  };

  history.push(point);
  if (history.length > maxPoints) history.shift();

  evaluate(point);
  render(point);
}

function evaluate(point) {
  const threshold = Number(thresholdEl.value);
  const lookback = history.slice(-35);
  const latSeries = lookback.map((p) => p.latency);
  const errSeries = lookback.map((p) => p.err);

  const latZ = std(latSeries) === 0 ? 0 : (point.latency - mean(latSeries)) / std(latSeries);
  const errZ = std(errSeries) === 0 ? 0 : (point.err - mean(errSeries)) / std(errSeries);
  const score = Math.max(latZ, errZ);

  if (score > threshold + 0.9) {
    statusLine.textContent = `Status: Critical anomaly (z=${score.toFixed(2)})`;
    statusLine.className = "status bad";
    pushFeed("HIGH", `Latency ${point.latency}ms and error ${point.err}% exceeded anomaly threshold.`);
  } else if (score > threshold) {
    statusLine.textContent = `Status: Elevated risk (z=${score.toFixed(2)})`;
    statusLine.className = "status warn";
    pushFeed("MED", `Potential degradation detected: latency ${point.latency}ms.`);
  } else {
    statusLine.textContent = `Status: Stable (z=${score.toFixed(2)})`;
    statusLine.className = "status ok";
  }
}

function render(point) {
  reqEl.textContent = Math.round(point.req);
  errEl.textContent = point.err.toFixed(2);
  latencyEl.textContent = `${point.latency.toFixed(0)} ms`;
  drawChart();
}

function drawChart() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const pad = 26;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  ctx.strokeStyle = "#2f4e70";
  ctx.strokeRect(pad, pad, w, h);

  if (!history.length) return;

  const latMax = Math.max(...history.map((p) => p.latency), 250);
  const errMax = Math.max(...history.map((p) => p.err), 10);
  const reqMax = Math.max(...history.map((p) => p.req), 1000);

  plot(history.map((p) => p.latency / latMax), "#7ecbff");
  plot(history.map((p) => p.err / errMax), "#ff8a8a");
  plot(history.map((p) => p.req / reqMax), "#65e6b0");

  function plot(series, color) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    series.forEach((v, i) => {
      const x = pad + (w * i) / Math.max(series.length - 1, 1);
      const y = pad + h * (1 - v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

function toggle() {
  const btn = document.getElementById("pauseBtn");
  running = !running;
  btn.textContent = running ? "Pause Stream" : "Resume Stream";
  if (running) timer = setInterval(sample, 900);
  else clearInterval(timer);
}

document.getElementById("pauseBtn").addEventListener("click", toggle);
[thresholdEl, volatilityEl, faultEl].forEach((el) => el.addEventListener("input", () => {
  if (history.length) evaluate(history[history.length - 1]);
}));

for (let i = 0; i < 30; i += 1) sample();
timer = setInterval(sample, 900);
