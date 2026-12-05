// Igual que la original, salvo:
//  - El cerebro ya no vive dentro del coche: main.js decide quién conduce
//    (el profesor A* o la red) y escribe en car.controls.
//  - getInputs(): lo que "ve" la red (sensores + velocidad + ángulo + posición).
//  - reset(): reaparecer tras un choque sin recargar la página.
class Car {
    constructor(x, y, width, height, controlType, maxSpeed = 3, color = "blue") {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;

        this.speed = 0;
        this.acceleration = 0.2;
        this.maxSpeed = maxSpeed;
        this.friction = 0.05;
        this.angle = 0;
        this.damaged = false;

        if (controlType != "DUMMY") {
            this.sensor = new Sensor(this);
        }
        this.controls = new Controls(controlType);
        this.polygon = this.#createPolygon();

        if (typeof document != "undefined") {
            this.img = new Image();
            this.img.src = "car.png";
            this.mask = document.createElement("canvas");
            this.mask.width = width;
            this.mask.height = height;
            const maskCtx = this.mask.getContext("2d");
            this.img.onload = () => {
                maskCtx.fillStyle = color;
                maskCtx.rect(0, 0, this.width, this.height);
                maskCtx.fill();
                maskCtx.globalCompositeOperation = "destination-atop";
                maskCtx.drawImage(this.img, 0, 0, this.width, this.height);
            };
        }
    }

    reset(x, y) {
        this.x = x;
        this.y = y;
        this.speed = 0;
        this.angle = 0;
        this.damaged = false;
        this.polygon = this.#createPolygon();
    }

    update(roadBorders, traffic) {
        if (!this.damaged) {
            this.#move();
            this.polygon = this.#createPolygon();
            this.damaged = this.#assessDamage(roadBorders, traffic);
        }
        if (this.sensor) {
            this.sensor.update(roadBorders, traffic);
        }
    }

    // Entradas de la red, todas aproximadamente entre -1 y 1:
    //  - 7 sensores (rayos): 0 = nada, 1 = obstáculo pegado
    //  - velocidad relativa a la máxima
    //  - ángulo (radianes, pequeño)
    //  - posición lateral en la carretera (-1 borde izq, +1 borde dcho)
    //  - radar: por carril, lo cerca que está el coche más próximo por delante
    //    (0 = nada en 380 px, 1 = pegado). Los rayos casi no ven los otros
    //    carriles a lo lejos, y el profesor sí: sin esto la red no puede
    //    imitarlo, porque le pedimos reaccionar a cosas que no ve.
    getInputs(road, traffic) {
        const rays = this.sensor.readings.map(s => s == null ? 0 : 1 - s.offset);
        const laneW = road.width / road.laneCount;
        const radar = new Array(road.laneCount).fill(0);
        for (const t of traffic) {
            const dy = this.y - t.y;
            if (dy < -60 || dy > 320) continue;
            const lane = Math.max(0, Math.min(road.laneCount - 1,
                Math.floor((t.x - road.left) / laneW)));
            radar[lane] = Math.max(radar[lane], 1 - (dy + 60) / 380);
        }
        return [
            ...rays,
            ...radar,
            this.speed / this.maxSpeed,
            this.angle * 2,
            (this.x - road.x) / (road.width / 2),
        ];
    }

    #assessDamage(roadBorders, traffic) {
        for (let i = 0; i < roadBorders.length; i++) {
            if (polysIntersect(this.polygon, roadBorders[i])) {
                return true;
            }
        }
        for (let i = 0; i < traffic.length; i++) {
            if (polysIntersect(this.polygon, traffic[i].polygon)) {
                return true;
            }
        }
        return false;
    }

    #createPolygon() {
        const points = [];
        const rad = Math.hypot(this.width, this.height) / 2;
        const alpha = Math.atan2(this.width, this.height);
        points.push({
            x: this.x - Math.sin(this.angle - alpha) * rad,
            y: this.y - Math.cos(this.angle - alpha) * rad
        });
        points.push({
            x: this.x - Math.sin(this.angle + alpha) * rad,
            y: this.y - Math.cos(this.angle + alpha) * rad
        });
        points.push({
            x: this.x - Math.sin(Math.PI + this.angle - alpha) * rad,
            y: this.y - Math.cos(Math.PI + this.angle - alpha) * rad
        });
        points.push({
            x: this.x - Math.sin(Math.PI + this.angle + alpha) * rad,
            y: this.y - Math.cos(Math.PI + this.angle + alpha) * rad
        });
        return points;
    }

    #move() {
        if (this.controls.forward) {
            this.speed += this.acceleration;
        }
        if (this.controls.reverse) {
            this.speed -= this.acceleration;
        }
        if (this.speed > this.maxSpeed) {
            this.speed = this.maxSpeed;
        }
        if (this.speed < -this.maxSpeed / 2) {
            this.speed = -this.maxSpeed / 2;
        }
        if (this.speed > 0) {
            this.speed -= this.friction;
        }
        if (this.speed < 0) {
            this.speed += this.friction;
        }
        if (Math.abs(this.speed) < this.friction) {
            this.speed = 0;
        }

        if (this.speed != 0) {
            const flip = this.speed > 0 ? 1 : -1;
            if (this.controls.left) {
                this.angle += 0.03 * flip;
            }
            if (this.controls.right) {
                this.angle -= 0.03 * flip;
            }
        }

        this.x -= Math.sin(this.angle) * this.speed;
        this.y -= Math.cos(this.angle) * this.speed;
    }

    draw(ctx, drawSensor = false) {
        if (this.sensor && drawSensor) {
            this.sensor.draw(ctx);
        }
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(-this.angle);
        if (!this.damaged) {
            ctx.drawImage(this.mask,
                -this.width / 2, -this.height / 2, this.width, this.height);
            ctx.globalCompositeOperation = "multiply";
        }
        ctx.drawImage(this.img,
            -this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();
    }
}

class Controls {
    constructor(type) {
        this.forward = type == "DUMMY";
        this.left = false;
        this.right = false;
        this.reverse = false;
    }
}
