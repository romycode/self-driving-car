// Bucle de aprendizaje (sin dibujo, para poder probarlo también en Node).
//
// Cada paso:
//  1. La red mira los sensores y propone teclas.
//  2. El profesor (A*) dice qué teclas serían las correctas.
//  3. Guardamos el ejemplo (sensores -> teclas correctas).
//  4. Conduce el profesor o la red (según el modo).
//  5. Un paso de descenso por gradiente con un lote de ejemplos guardados.
//
// Modo "auto" = DAgger: al principio conduce casi siempre el profesor y poco a
// poco la red. Cuando conduce la red y se mete en líos que el profesor nunca
// vivió, el profesor sigue diciendo qué habría hecho, y eso también se guarda.
// Así la red aprende a salir de sus propios errores.
class Simulation {
    constructor() {
        this.road = new Road(100, 180);
        this.car = new Car(this.road.getLaneCenter(1), 100, 30, 50, "AI", 3, "blue");
        this.car.sensor.update(this.road.borders, []);
        this.traffic = new Traffic(this.road);
        this.teacher = new Teacher(this.road);
        this.brain = new NeuralNetwork([13, 24, 3]);

        this.mode = "auto"; // "auto" | "profesor" | "red"
        this.betaSteps = 6000; // pasos hasta que la red conduce sola en "auto"
        this.learningRate = 0.5;
        this.batchSize = 32;
        this.trainPerStep = 3; // pasos de gradiente por cada paso de simulación

        this.buffer = [];
        this.bufferMax = 30000;

        this.steps = 0;
        this.lastLoss = null;
        this.lossEMA = null;
        this.lossHistory = [];
        this.crashes = { profesor: 0, red: 0 };
        this.startY = this.car.y;
        this.bestDistance = 0;
        this.netDistance = 0; // distancia seguida con la red al volante
        this.lastDriver = "profesor";
        this.lastOutputs = [0, 0, 0];
    }

    get beta() {
        if (this.mode == "profesor") return 1;
        if (this.mode == "red") return 0;
        return Math.max(0, 1 - this.steps / this.betaSteps);
    }

    get distance() {
        return Math.max(0, this.startY - this.car.y);
    }

    step() {
        const car = this.car;
        this.traffic.update(car.y - 700, car.y);

        const inputs = car.getInputs(this.road, this.traffic.cars);
        const outputs = [...NeuralNetwork.feedForward(inputs, this.brain)];
        const targets = this.teacher.act(car, this.traffic.cars);
        this.lastOutputs = outputs;

        this.#remember({ inputs, targets });

        const teacherDrives = Math.random() < this.beta;
        // La salida de la red es una probabilidad: 0.3 en "girar" significa
        // "en situaciones así, el profesor gira el 30% de las veces".
        // Si cortáramos en 0.5, ese 0.3 sería "no girar nunca" y el coche se
        // iría poco a poco contra el borde. Por eso tiramos un dado.
        const keys = teacherDrives
            ? targets
            : outputs.map(o => Math.random() < o ? 1 : 0);
        this.lastDriver = teacherDrives ? "profesor" : "red";
        car.controls.forward = !!keys[0];
        car.controls.left = !!keys[1];
        car.controls.right = !!keys[2];

        const yBefore = car.y;
        car.update(this.road.borders, this.traffic.cars);
        if (!teacherDrives) {
            this.netDistance += Math.max(0, yBefore - car.y);
        }

        if (car.damaged) {
            this.crashes[this.lastDriver]++;
            this.#respawn();
        } else {
            this.bestDistance = Math.max(this.bestDistance, this.distance);
        }

        if (this.buffer.length >= 256) {
            for (let i = 0; i < this.trainPerStep; i++) this.#trainStep();
        }
        this.steps++;
    }

    #remember(sample) {
        if (this.buffer.length < this.bufferMax) {
            this.buffer.push(sample);
        } else {
            this.buffer[Math.floor(Math.random() * this.bufferMax)] = sample;
        }
    }

    #trainStep() {
        const batch = [];
        for (let i = 0; i < this.batchSize; i++) {
            batch.push(this.buffer[Math.floor(Math.random() * this.buffer.length)]);
        }
        const loss = NeuralNetwork.train(this.brain, batch, this.learningRate);
        this.lastLoss = loss;
        this.lossEMA = this.lossEMA == null ? loss : this.lossEMA * 0.99 + loss * 0.01;
        if (this.steps % 20 == 0) {
            this.lossHistory.push(this.lossEMA);
            if (this.lossHistory.length > 300) this.lossHistory.shift();
        }
    }

    #respawn() {
        const car = this.car;
        this.traffic.clearAround(car.y, 220);
        car.reset(this.road.getLaneCenter(1), car.y);
        car.sensor.update(this.road.borders, this.traffic.cars);
        this.teacher.targetLane = null;
        this.startY = car.y;
    }

    gradientCheck() {
        const sample = this.buffer.length
            ? this.buffer[Math.floor(Math.random() * this.buffer.length)]
            : { inputs: this.car.getInputs(this.road, this.traffic.cars), targets: [1, 0, 0] };
        return NeuralNetwork.gradientCheck(this.brain, sample, 4);
    }
}
