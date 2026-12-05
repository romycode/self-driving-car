// PROFESOR: decide qué teclas pulsar usando A*.
//
// Truco: todo el tráfico va a la misma velocidad. Si lo miras "desde el
// tráfico", los coches están quietos y tú avanzas entre ellos. Así el problema
// es un laberinto fijo: una rejilla de carriles × distancia por delante.
//
//   fila r = estar r*cell píxeles más adelante (respecto al tráfico)
//   movimientos:
//     seguir en el carril     (carril, r) -> (carril,   r+1)   coste 1
//     cambiar de carril       (carril, r) -> (carril±1, r+LC)  coste LC+3
//       (la primera mitad del cambio necesita libre el carril de origen y la
//        segunda mitad el de destino; el centro, los dos)
//   meta: llegar a la última fila (el horizonte). Si es imposible, el camino
//         que llega más lejos (así no se queda parado para siempre)
//   heurística: filas que faltan hasta el horizonte (nunca sobreestima)
//
// El profesor solo mira hasta `horizon`, parecido a lo que ven los sensores,
// para que sus decisiones sean imitables por la red.
class Teacher {
    constructor(road, { cell = 20, horizon = 260, laneChangeRows = 6, margin = 12 } = {}) {
        this.road = road;
        this.cell = cell;
        this.rows = Math.round(horizon / cell);
        this.horizon = horizon;
        this.LC = laneChangeRows;
        this.margin = margin;
        this.targetLane = null;
        this.path = [];
    }

    laneOf(x) {
        const w = this.road.width / this.road.laneCount;
        const lane = Math.floor((x - this.road.left) / w);
        return Math.max(0, Math.min(this.road.laneCount - 1, lane));
    }

    // Devuelve [adelante, izquierda, derecha] como 0/1: la "respuesta correcta".
    act(car, traffic) {
        const blocked = this.#buildGrid(car, traffic);

        if (this.targetLane == null) this.targetLane = this.laneOf(car.x);

        // Plan desde el carril al que vamos. Si no hay camino, abortar maniobra
        // y planear desde el carril en el que estamos de verdad.
        let plan = this.#astar(this.targetLane, blocked);
        const here = this.laneOf(car.x);
        if ((!plan || !plan.complete) && here != this.targetLane) {
            const alt = this.#astar(here, blocked);
            if (alt && (!plan || alt.path.length && alt.path.at(-1).r > plan.path.at(-1).r)) {
                plan = alt;
                this.targetLane = here;
            }
        }
        const path = plan ? plan.path : null;
        this.path = path || [];

        const settled =
            Math.abs(car.x - this.road.getLaneCenter(this.targetLane)) < 8 &&
            Math.abs(car.angle) < 0.08;
        if (path && path.length > 1 && settled && path[1].lane != path[0].lane) {
            this.targetLane = path[1].lane;
        }

        // Dirección: apuntar hacia el centro del carril objetivo.
        // ángulo > 0 mueve el coche a la izquierda (x baja).
        const targetX = this.road.getLaneCenter(this.targetLane);
        const desired = Math.max(-0.4, Math.min(0.4, (car.x - targetX) * 0.012));
        const left = car.angle < desired - 0.02 ? 1 : 0;
        const right = car.angle > desired + 0.02 ? 1 : 0;

        // Coche justo delante (sin salida): soltar el acelerador.
        const forward = path && path.at(-1).r > 2 ? 1 : 0;
        return [forward, left, right];
    }

    // blocked[lane][r] = true si en esa celda hay (o habrá) un coche.
    #buildGrid(car, traffic) {
        const blocked = [];
        for (let l = 0; l < this.road.laneCount; l++) {
            blocked.push(new Array(this.rows + this.LC + 1).fill(false));
        }
        for (const t of traffic) {
            const dy = car.y - t.y; // > 0: está por delante
            if (dy < -60 || dy > this.horizon + 60) continue;
            const lane = this.laneOf(t.x);
            for (let r = 0; r < blocked[lane].length; r++) {
                if (Math.abs(r * this.cell - dy) < 50 + this.margin) {
                    blocked[lane][r] = true;
                }
            }
        }
        return blocked;
    }

    #astar(startLane, blocked) {
        const R = this.rows;
        const key = (l, r) => l * 1000 + r;
        const free = (l, r) => r >= blocked[l].length || !blocked[l][r];
        if (!free(startLane, 0)) return null;
        const half = Math.floor(this.LC / 2);

        const open = [{ lane: startLane, r: 0, g: 0, f: R }];
        const cameFrom = new Map();
        const best = new Map([[key(startLane, 0), 0]]);
        let furthest = { lane: startLane, r: 0 };
        const rebuild = node => {
            const path = [{ lane: node.lane, r: node.r }];
            let k = key(node.lane, node.r);
            while (cameFrom.has(k)) {
                const p = cameFrom.get(k);
                path.unshift({ lane: p.lane, r: p.r });
                k = key(p.lane, p.r);
            }
            return path;
        };

        while (open.length) {
            open.sort((a, b) => a.f - b.f);
            const cur = open.shift();
            if (cur.r >= R) {
                return { path: rebuild(cur), complete: true };
            }
            if (cur.r > furthest.r) furthest = cur;

            const moves = [];
            if (free(cur.lane, cur.r + 1)) {
                moves.push({ lane: cur.lane, r: cur.r + 1, cost: 1 });
            }
            for (const d of [-1, 1]) {
                const nl = cur.lane + d;
                if (nl < 0 || nl >= this.road.laneCount) continue;
                let ok = true;
                for (let q = cur.r; q <= cur.r + this.LC && ok; q++) {
                    if (q <= cur.r + half + 1) ok = free(cur.lane, q);
                    if (ok && q >= cur.r + half - 1) ok = free(nl, q);
                }
                if (ok) moves.push({ lane: nl, r: cur.r + this.LC, cost: this.LC + 3 });
            }

            for (const m of moves) {
                const g = cur.g + m.cost;
                const k = key(m.lane, m.r);
                if (best.has(k) && best.get(k) <= g) continue;
                best.set(k, g);
                cameFrom.set(k, { lane: cur.lane, r: cur.r });
                open.push({ lane: m.lane, r: m.r, g, f: g + Math.max(0, R - m.r) });
            }
        }
        return { path: rebuild(furthest), complete: false };
    }

    draw(ctx, car) {
        if (!this.path.length) return;
        ctx.fillStyle = "rgba(0,160,0,0.6)";
        for (const p of this.path) {
            ctx.beginPath();
            ctx.arc(this.road.getLaneCenter(p.lane), car.y - p.r * this.cell, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}
