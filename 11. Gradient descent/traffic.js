// Tráfico ALEATORIO e infinito.
// En la original el tráfico era siempre el mismo, así que la red se aprendía
// ese recorrido de memoria (sobreajuste). Aquí cada fila de coches es nueva.
class Traffic {
    constructor(road, speed = 1.5) {
        this.road = road;
        this.speed = speed;
        this.cars = [];
        // La fila siguiente se coloca respecto a la ÚLTIMA fila, que también
        // se mueve. Si usáramos una y fija, las filas se irían juntando.
        this.lastRow = null;
        this.gap = 0;
    }

    #nextRowY() {
        return this.lastRow ? this.lastRow.y - this.gap : -250;
    }

    // Mantiene coches desde `aheadY` hasta un poco por detrás de `behindY`.
    update(aheadY, behindY) {
        while (this.#nextRowY() > aheadY) {
            this.lastRow = this.#spawnRow(this.#nextRowY());
            this.gap = 280 + Math.random() * 160;
        }
        for (const car of this.cars) {
            car.update(this.road.borders, []);
        }
        this.cars = this.cars.filter(c => c.y < behindY + 400);
    }

    // Una fila bloquea 1 o 2 carriles: siempre queda al menos uno libre.
    // Devuelve un coche de la fila como referencia para colocar la siguiente.
    #spawnRow(y) {
        const lanes = [...Array(this.road.laneCount).keys()]
            .sort(() => Math.random() - 0.5);
        const blocked = Math.random() < 0.5 ? 1 : 2;
        const row = [];
        for (let k = 0; k < blocked; k++) {
            const car = new Car(
                this.road.getLaneCenter(lanes[k]),
                y + (k == 0 ? 0 : (Math.random() - 0.5) * 40),
                30, 50, "DUMMY", this.speed, getRandomColor()
            );
            car.speed = this.speed; // sale ya a velocidad de crucero
            this.cars.push(car);
            row.push(car);
        }
        return row[0];
    }

    // Quita los coches cerca de y (para reaparecer tras un choque).
    clearAround(y, distance) {
        this.cars = this.cars.filter(c => Math.abs(c.y - y) > distance);
    }

    draw(ctx) {
        for (const car of this.cars) {
            car.draw(ctx);
        }
    }
}
