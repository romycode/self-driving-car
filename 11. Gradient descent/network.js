// Red neuronal que aprende con DERIVADAS (descenso por gradiente).
//
// Diferencias con la versión original (carpetas 6-10):
//  - La activación ya no es un escalón (0 o 1). Un escalón no tiene
//    pendiente: si mueves un peso un poquito, la salida no cambia, así que
//    la derivada es 0 y no sabes hacia dónde moverlo.
//    Aquí usamos curvas suaves: tanh en las capas ocultas y sigmoide en la
//    salida (da un número entre 0 y 1, como "probabilidad de pulsar la tecla").
//  - El bias se SUMA: z = x·w + b (convención estándar).
//    En la original era "sum > bias", o sea x·w - b > 0.
//  - No hay mutate(). Los pesos se mueven con train().

const Act = {
    tanh: {
        f: z => Math.tanh(z),
        // derivada de tanh(z) = 1 - tanh(z)²  (escrita en función de la salida a)
        df: a => 1 - a * a,
    },
    sigmoid: {
        f: z => 1 / (1 + Math.exp(-z)),
        // derivada de sigmoide(z) = s(z) * (1 - s(z))
        df: a => a * (1 - a),
    },
};

class NeuralNetwork {
    constructor(neuronCounts) {
        this.levels = [];
        for (let i = 0; i < neuronCounts.length - 1; i++) {
            const isLast = i == neuronCounts.length - 2;
            this.levels.push(new Level(
                neuronCounts[i], neuronCounts[i + 1],
                isLast ? "sigmoid" : "tanh"
            ));
        }
    }

    static feedForward(givenInputs, network) {
        let outputs = Level.feedForward(givenInputs, network.levels[0]);
        for (let i = 1; i < network.levels.length; i++) {
            outputs = Level.feedForward(outputs, network.levels[i]);
        }
        return outputs;
    }

    // ERROR de un ejemplo: media de (salida - objetivo)² sobre las salidas.
    // Es la misma fórmula de la explicación: cuanto más lejos de la
    // respuesta correcta, más grande.
    static loss(outputs, targets) {
        let sum = 0;
        for (let k = 0; k < outputs.length; k++) {
            sum += (outputs[k] - targets[k]) ** 2;
        }
        return sum / outputs.length;
    }

    // Calcula, para CADA peso y CADA bias, la derivada del error:
    // "si subo este número un poquito, ¿cuánto sube o baja el error?"
    //
    // Se hace de atrás hacia delante (backpropagation) usando la regla de la
    // cadena: la derivada de algo encadenado es el producto de las derivadas
    // de cada eslabón.
    //
    // Devuelve el error del ejemplo y acumula las derivadas en grads.
    static #backprop(network, inputs, targets, grads) {
        const outputs = NeuralNetwork.feedForward(inputs, network);
        const K = outputs.length;

        // Eslabón 1: error respecto a cada salida.
        // error = Σ (a - t)² / K   =>   d error / d a = 2 (a - t) / K
        let dA = outputs.map((a, k) => 2 * (a - targets[k]) / K);

        for (let l = network.levels.length - 1; l >= 0; l--) {
            const level = network.levels[l];
            const act = Act[level.activation];
            const g = grads[l];

            // Eslabón 2: a = act(z)   =>   d error / d z = d error / d a * act'(z)
            const dZ = level.outputs.map((a, j) => dA[j] * act.df(a));

            // Eslabón 3: z_j = Σ_i x_i * w_ij + b_j
            //   d z_j / d w_ij = x_i     =>  d error / d w_ij = x_i * dZ_j
            //   d z_j / d b_j  = 1       =>  d error / d b_j  = dZ_j
            //   d z_j / d x_i  = w_ij    =>  d error / d x_i  = Σ_j w_ij * dZ_j
            const dX = new Array(level.inputs.length).fill(0);
            for (let i = 0; i < level.inputs.length; i++) {
                for (let j = 0; j < level.outputs.length; j++) {
                    g.weights[i][j] += level.inputs[i] * dZ[j];
                    dX[i] += level.weights[i][j] * dZ[j];
                }
            }
            for (let j = 0; j < level.outputs.length; j++) {
                g.biases[j] += dZ[j];
            }

            // Las entradas de esta capa son las salidas de la anterior:
            // seguimos la cadena hacia atrás.
            dA = dX;
        }

        return NeuralNetwork.loss(outputs, targets);
    }

    static #zeroGrads(network) {
        return network.levels.map(level => ({
            weights: level.weights.map(row => row.map(() => 0)),
            biases: level.biases.map(() => 0),
        }));
    }

    // UN paso de descenso por gradiente con un lote de ejemplos.
    // batch = [{inputs, targets}, ...]
    // Devuelve el error medio del lote (antes de moverse).
    static train(network, batch, learningRate) {
        const grads = NeuralNetwork.#zeroGrads(network);
        let totalLoss = 0;
        for (const sample of batch) {
            totalLoss += NeuralNetwork.#backprop(
                network, sample.inputs, sample.targets, grads);
        }

        // Mover cada peso EN CONTRA de su derivada:
        //   derivada > 0  (subirlo empeora)  -> lo bajamos
        //   derivada < 0  (subirlo mejora)   -> lo subimos
        // Exactamente lo del ejercicio de la consola: peso = peso - lr * derivada
        const n = batch.length;
        network.levels.forEach((level, l) => {
            const g = grads[l];
            for (let i = 0; i < level.weights.length; i++) {
                for (let j = 0; j < level.weights[i].length; j++) {
                    level.weights[i][j] -= learningRate * g.weights[i][j] / n;
                }
            }
            for (let j = 0; j < level.biases.length; j++) {
                level.biases[j] -= learningRate * g.biases[j] / n;
            }
        });

        return totalLoss / n;
    }

    // Comprueba que backprop calcula bien las derivadas comparándolo con el
    // método "a lo bruto" del ejercicio: mover el peso un poquito y medir.
    //   derivada ≈ (error(w + h) - error(w - h)) / (2h)
    // Si los dos números coinciden, la regla de la cadena está bien aplicada.
    static gradientCheck(network, sample, checks = 5) {
        const grads = NeuralNetwork.#zeroGrads(network);
        NeuralNetwork.#backprop(network, sample.inputs, sample.targets, grads);

        const h = 1e-5;
        const errorNow = () => NeuralNetwork.loss(
            NeuralNetwork.feedForward(sample.inputs, network), sample.targets);

        const results = [];
        for (let c = 0; c < checks; c++) {
            const l = Math.floor(Math.random() * network.levels.length);
            const level = network.levels[l];
            const i = Math.floor(Math.random() * level.weights.length);
            const j = Math.floor(Math.random() * level.weights[i].length);

            const original = level.weights[i][j];
            level.weights[i][j] = original + h;
            const up = errorNow();
            level.weights[i][j] = original - h;
            const down = errorNow();
            level.weights[i][j] = original;

            results.push({
                peso: `capa ${l}, w[${i}][${j}]`,
                backprop: grads[l].weights[i][j],
                aLoBruto: (up - down) / (2 * h),
            });
        }
        NeuralNetwork.feedForward(sample.inputs, network); // deja el estado como estaba
        return results;
    }
}

class Level {
    constructor(inputCount, outputCount, activation) {
        this.activation = activation;
        this.inputs = new Array(inputCount).fill(0);
        this.outputs = new Array(outputCount).fill(0);
        this.biases = new Array(outputCount).fill(0);

        // Pesos pequeños y aleatorios (inicialización de Xavier).
        // Si son muy grandes, tanh/sigmoide se saturan en sus extremos,
        // donde la pendiente es casi 0 y la red no aprende.
        const scale = Math.sqrt(6 / (inputCount + outputCount));
        this.weights = [];
        for (let i = 0; i < inputCount; i++) {
            this.weights[i] = [];
            for (let j = 0; j < outputCount; j++) {
                this.weights[i][j] = (Math.random() * 2 - 1) * scale;
            }
        }
    }

    static feedForward(givenInputs, level) {
        const act = Act[level.activation];
        for (let i = 0; i < level.inputs.length; i++) {
            level.inputs[i] = givenInputs[i];
        }
        for (let j = 0; j < level.outputs.length; j++) {
            // z = Σ x_i * w_ij + b   (producto escalar + bias)
            let z = level.biases[j];
            for (let i = 0; i < level.inputs.length; i++) {
                z += level.inputs[i] * level.weights[i][j];
            }
            level.outputs[j] = act.f(z);
        }
        return level.outputs;
    }
}
