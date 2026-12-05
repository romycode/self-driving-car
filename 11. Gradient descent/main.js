// Dibujo y botones. La lógica de aprendizaje está en sim.js.
const carCanvas = document.getElementById("carCanvas");
const networkCanvas = document.getElementById("networkCanvas");
const lossCanvas = document.getElementById("lossCanvas");
const statsEl = document.getElementById("stats");
const checkEl = document.getElementById("check");
const carCtx = carCanvas.getContext("2d");
const networkCtx = networkCanvas.getContext("2d");
const lossCtx = lossCanvas.getContext("2d");

const STORAGE_KEY = "gradientBrain";
let sim = new Simulation();
loadBrain();

const speeds = [1, 5, 20];
let speedIndex = 0;
const modes = ["auto", "profesor", "red"];

document.getElementById("modeBtn").onclick = e => {
    sim.mode = modes[(modes.indexOf(sim.mode) + 1) % modes.length];
    e.target.textContent = sim.mode;
};
document.getElementById("speedBtn").onclick = e => {
    speedIndex = (speedIndex + 1) % speeds.length;
    e.target.textContent = "x" + speeds[speedIndex];
};
document.getElementById("checkBtn").onclick = () => {
    const rows = sim.gradientCheck();
    checkEl.textContent =
        "Derivada del error para 4 pesos al azar.\n" +
        "Si backprop y 'a lo bruto' coinciden, la regla de la cadena está bien.\n\n" +
        rows.map(r =>
            `${r.peso}\n  backprop:   ${r.backprop.toExponential(4)}\n  a lo bruto: ${r.aLoBruto.toExponential(4)}`
        ).join("\n");
};
document.getElementById("saveBtn").onclick = () => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sim.brain));
        checkEl.textContent = "Cerebro guardado. Al recargar sigue desde aquí.";
    } catch (e) {
        checkEl.textContent = "No se pudo guardar en este navegador.";
    }
};
document.getElementById("resetBtn").onclick = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { }
    const mode = sim.mode;
    sim = new Simulation();
    sim.mode = mode;
    checkEl.textContent = "Red nueva con pesos aleatorios.";
};

function loadBrain() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        const sameShape = saved && saved.levels.length == sim.brain.levels.length &&
            saved.levels.every((l, i) =>
                l.weights.length == sim.brain.levels[i].weights.length &&
                l.biases.length == sim.brain.levels[i].biases.length);
        if (sameShape) {
            sim.brain = saved;
            sim.steps = sim.betaSteps; // ya sabe algo: que conduzca la red
        }
    } catch (e) { }
}

function resize() {
    carCanvas.width = Math.min(200, Math.floor(window.innerWidth * 0.45));
    carCanvas.height = window.innerHeight;
    networkCanvas.width = networkCanvas.clientWidth;
    networkCanvas.height = Math.min(260, Math.floor(window.innerHeight * 0.38));
    lossCanvas.width = lossCanvas.clientWidth;
    lossCanvas.height = lossCanvas.clientHeight;
}
window.addEventListener("resize", resize);
resize();

function row(label, value) {
    return `<div><span>${label}</span><b>${value}</b></div>`;
}

function drawStats() {
    const beta = sim.beta;
    statsEl.innerHTML =
        row("Conduce", sim.mode == "auto"
            ? `profesor ${Math.round(beta * 100)}% · red ${Math.round((1 - beta) * 100)}%`
            : sim.mode) +
        row("Ahora mismo", sim.lastDriver) +
        row("Ejemplos guardados", sim.buffer.length) +
        row("Error medio", sim.lossEMA == null ? "—" : sim.lossEMA.toFixed(4)) +
        row("Choques profesor / red", `${sim.crashes.profesor} / ${sim.crashes.red}`) +
        row("Distancia sin chocar", Math.round(sim.distance)) +
        row("Récord", Math.round(sim.bestDistance)) +
        row("Red: ↑ ← →", sim.lastOutputs.map(o => o.toFixed(2)).join("  "));
}

function drawLoss() {
    const h = sim.lossHistory;
    const w = lossCanvas.width, H = lossCanvas.height;
    lossCtx.clearRect(0, 0, w, H);
    lossCtx.fillStyle = "#888";
    lossCtx.font = "11px sans-serif";
    lossCtx.fillText("error a lo largo del tiempo", 6, 13);
    if (h.length < 2) return;
    const max = Math.max(...h) * 1.1;
    lossCtx.beginPath();
    h.forEach((v, i) => {
        const x = (i / (h.length - 1)) * (w - 8) + 4;
        const y = H - 4 - (v / max) * (H - 22);
        i ? lossCtx.lineTo(x, y) : lossCtx.moveTo(x, y);
    });
    lossCtx.strokeStyle = "#f5c542";
    lossCtx.lineWidth = 2;
    lossCtx.stroke();
}

function animate() {
    for (let i = 0; i < speeds[speedIndex]; i++) {
        sim.step();
    }

    const car = sim.car;
    carCtx.clearRect(0, 0, carCanvas.width, carCanvas.height);
    carCtx.save();
    carCtx.scale(carCanvas.width / 200, 1);
    carCtx.translate(0, -car.y + carCanvas.height * 0.7);
    sim.road.draw(carCtx);
    sim.traffic.draw(carCtx);
    sim.teacher.draw(carCtx, car);
    car.draw(carCtx, true);
    carCtx.restore();

    networkCtx.clearRect(0, 0, networkCanvas.width, networkCanvas.height);
    Visualizer.drawNetwork(networkCtx, sim.brain);
    drawStats();
    drawLoss();
    requestAnimationFrame(animate);
}
animate();
