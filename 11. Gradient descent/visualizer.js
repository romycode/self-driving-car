// Dibuja la red: abajo las entradas, arriba las salidas.
// Líneas = pesos (amarillo positivo, azul negativo, más opaco = más grande).
// Círculos = valor de cada neurona ahora mismo.
class Visualizer {
    static drawNetwork(ctx, network, outputLabels = ["↑", "←", "→"]) {
        const margin = 16;
        const width = ctx.canvas.width - margin * 2;
        const height = ctx.canvas.height - margin * 2;
        const n = network.levels.length;
        const levelHeight = height / n;
        const maxNodes = Math.max(...network.levels.map(l => l.inputs.length));
        const r = Math.max(3, Math.min(14, width / maxNodes / 2.4));

        for (let i = n - 1; i >= 0; i--) {
            const top = margin + lerp(height - levelHeight, 0, n == 1 ? 0.5 : i / (n - 1));
            Visualizer.#drawLevel(ctx, network.levels[i], margin, top,
                width, levelHeight, r, i == n - 1 ? outputLabels : []);
        }
    }

    static #drawLevel(ctx, level, left, top, width, height, r, labels) {
        const right = left + width;
        const bottom = top + height;
        const { inputs, outputs, weights, biases } = level;
        const nx = (nodes, k) => lerp(left, right, nodes.length == 1 ? 0.5 : k / (nodes.length - 1));

        ctx.lineWidth = 1;
        for (let i = 0; i < inputs.length; i++) {
            for (let j = 0; j < outputs.length; j++) {
                ctx.beginPath();
                ctx.moveTo(nx(inputs, i), bottom);
                ctx.lineTo(nx(outputs, j), top);
                ctx.strokeStyle = getRGBA(Math.max(-1, Math.min(1, weights[i][j] / 2)));
                ctx.stroke();
            }
        }
        const node = (x, y, v) => {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fillStyle = "black";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
            ctx.fillStyle = getRGBA(Math.max(-1, Math.min(1, v)));
            ctx.fill();
        };
        for (let i = 0; i < inputs.length; i++) node(nx(inputs, i), bottom, inputs[i]);
        for (let j = 0; j < outputs.length; j++) {
            const x = nx(outputs, j);
            node(x, top, outputs[j]);
            ctx.beginPath();
            ctx.lineWidth = 1.5;
            ctx.setLineDash([2, 2]);
            ctx.arc(x, top, r * 0.85, 0, Math.PI * 2);
            ctx.strokeStyle = getRGBA(Math.max(-1, Math.min(1, biases[j])));
            ctx.stroke();
            ctx.setLineDash([]);
            if (labels[j]) {
                ctx.fillStyle = "white";
                ctx.font = `bold ${Math.round(r * 1.4)}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "bottom";
                ctx.fillText(labels[j], x, top - r - 1);
            }
        }
    }
}
