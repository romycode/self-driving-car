# 11. Descenso por gradiente

La red aprende con **derivadas** en vez de con mutaciones aleatorias. Un **profesor** (A*) dice en cada momento qué teclas serían las correctas, y la red aprende a imitarlo.

Para verlo, abre `index.html` en el navegador. No hace falta servidor.

---

## La idea en 5 frases

1. La red mira los sensores y da tres números entre 0 y 1: **acelerar, izquierda y derecha**.
2. El profesor mira la carretera y dice cuál sería la respuesta correcta, por ejemplo `[1, 0, 1]`.
3. El **error** mide lo lejos que está la red de esa respuesta.
4. Para cada peso, la **derivada** dice si subirlo un poquito hace que el error suba o baje.
5. Se mueve cada peso un poquito en la dirección que hace bajar el error. Se repite miles de veces.

Todo lo demás son detalles de esas cinco frases.

---

## Un paso completo, en orden

Esto es lo que pasa en cada fotograma, en `sim.js → step()`.

### 1. Qué ve la red (`car.js → getInputs`)

Recibe 13 números, todos aproximadamente entre -1 y 1:

| Entradas | Qué son |
|---|---|
| 7 rayos | 0 = no ven nada, 1 = obstáculo pegado |
| 3 radar | uno por carril: lo cerca que está el coche de delante en ese carril |
| velocidad | 1 = velocidad máxima |
| ángulo | 0 = recto |
| posición | -1 = borde izquierdo, +1 = borde derecho |

### 2. La red calcula (`network.js → Level.feedForward`)

Cada neurona hace esto:

```
z = entrada1·peso1 + entrada2·peso2 + ... + bias
salida = curva(z)
```

- **Capa oculta (24 neuronas):** la curva es `tanh`, que da un valor entre -1 y 1.
- **Capa de salida (3 neuronas):** la curva es la `sigmoide`, que da un valor entre 0 y 1. Se lee como "probabilidad de pulsar la tecla".

**Por qué ya no se usa el escalón (0 o 1) de la versión original:** un escalón es plano. Si mueves un peso un poquito, la salida no cambia, así que la derivada es 0 y no sabes hacia dónde moverlo. Las curvas suaves siempre tienen algo de pendiente.

### 3. El profesor decide (`teacher.js`)

Todo el tráfico va a la misma velocidad. Visto desde el tráfico, los coches están **quietos** y tú avanzas entre ellos. Eso convierte el problema en un laberinto fijo, perfecto para A*:

- **Casillas:** carril × distancia por delante, en pasos de 20 px.
- **Seguir recto** cuesta 1.
- **Cambiar de carril** cuesta 9. Ocupa 6 filas: la primera mitad necesita libre tu carril y la segunda, el carril de destino.
- **Meta:** llegar al horizonte, a 260 px por delante.
- **Heurística:** las filas que faltan. Nunca sobreestima, así que A* encuentra el camino más corto.

Con el camino calculado, el profesor gira hacia el centro del carril objetivo. Su respuesta es, por ejemplo, `[1, 0, 1]`: acelerar y girar a la derecha. Los puntos verdes en pantalla son su camino.

### 4. Se guarda el ejemplo

El par `(13 entradas, respuesta del profesor)` se guarda en una lista de hasta 30 000 ejemplos.

### 5. Alguien conduce

Lo decide el botón de modo:

- `profesor`: conduce siempre el profesor.
- `red`: conduce siempre la red.
- `auto`: al principio conduce el profesor y poco a poco la red, hasta que a los 6000 pasos conduce sola.

Cuando conduce la red, cada salida se usa como probabilidad: con 0,3 en "derecha", gira a la derecha el 30 % de las veces. Si se cortara en 0,5, ese 0,3 se convertiría en "no girar nunca" y el coche se iría poco a poco contra el borde. Eso pasaba en las pruebas.

### 6. Se calcula el error (`network.js → loss`)

```
error = ((red₁ − prof₁)² + (red₂ − prof₂)² + (red₃ − prof₃)²) / 3
```

Ejemplo: la red dice `[0.9, 0.2, 0.6]` y el profesor `[1, 0, 1]`.

```
((0.9−1)² + (0.2−0)² + (0.6−1)²) / 3 = (0.01 + 0.04 + 0.16) / 3 = 0.07
```

### 7. Las derivadas: backpropagation (`network.js → #backprop`)

Queremos saber, para cada peso, **"si lo subo un poquito, ¿el error sube o baja, y cuánto?"**

El error no depende del peso directamente, sino a través de una cadena:

```
peso → z → salida → error
```

La **regla de la cadena** dice que la derivada de algo encadenado es el producto de las derivadas de cada eslabón:

```
d error     d error     d salida     d z
-------  =  --------- · ---------- · ------
d peso      d salida      d z        d peso
```

Cada eslabón es fácil por separado:

| Eslabón | Derivada | Por qué |
|---|---|---|
| error → salida | `2·(salida − objetivo) / 3` | derivada de x² es 2x |
| salida → z | `s·(1 − s)` (sigmoide) o `1 − a²` (tanh) | fórmula conocida de cada curva |
| z → peso | `la entrada de ese peso` | z = entrada·peso + …; si el peso sube 1, z sube "entrada" |

**Para la capa oculta** se hace lo mismo, pero primero hay que saber cuánto afecta cada neurona oculta al error. Una neurona oculta influye en las 3 salidas, así que se suman las 3 influencias:

```
d error / d oculta_i = Σ_j  peso_ij · (d error / d z_j)
```

Por eso se llama **back**propagation: se empieza por el final (el error) y se va hacia atrás, capa a capa, reutilizando lo ya calculado.

### 8. Se mueven los pesos (`network.js → train`)

```
peso = peso − tasa_de_aprendizaje · derivada
```

Es exactamente el ejercicio de la consola:

- **Derivada positiva** (subir el peso empeora): el peso baja.
- **Derivada negativa** (subir el peso mejora): el peso sube.

No se hace con un solo ejemplo, sino con un **lote de 32 ejemplos al azar**, haciendo la media de sus derivadas. Así no se aprende de memoria el último fotograma. Se hacen 3 lotes por fotograma.

---

## Cómo comprobar que las derivadas están bien

Pulsa **🔍 derivadas**. Para 4 pesos al azar compara dos números:

- **backprop:** lo calculado con la regla de la cadena.
- **a lo bruto:** mover el peso ±0,00001 y medir cuánto cambia el error. Es lo mismo que hiciste en la consola.

Si coinciden, backprop está bien hecho. Deberían coincidir en 5 o más cifras.

---

## Lo que se aprendió al construirlo

Los fallos fueron tan instructivos como lo que funcionó:

1. **Tráfico aleatorio.** En la versión original el tráfico siempre es el mismo, así que la red se aprende ese recorrido de memoria (sobreajuste). Aquí cada fila de coches es nueva.
2. **La red solo puede imitar lo que ve.** Con solo los rayos, el profesor reaccionaba a coches de otros carriles que los rayos no alcanzaban, y la red no podía saber por qué giraba. Añadir el **radar** por carril bajó mucho los choques.
3. **Probabilidad en vez de corte en 0,5.** Explicado en el paso 5.
4. **DAgger.** Si solo conduce el profesor, la red nunca ve situaciones raras. Cuando conduce ella y se desvía, el profesor sigue diciendo qué habría hecho, y eso también se guarda. Así aprende a corregir sus propios errores.

Resultado en pruebas: después de 12 000 pasos de entrenamiento, la red sola adelanta unos 45 coches y choca entre 4 y 10 veces en 10 000 pasos, según la ejecución. El profesor no choca casi nunca. La imitación nunca supera al profesor y además comete errores que él no comete. Para ir más allá hace falta aprendizaje por refuerzo.

---

## Ejercicios para entenderlo de verdad

1. **Rompe backprop.** En `#backprop`, cambia `act.df(a)` por `1` y pulsa 🔍. Los números dejarán de coincidir. Luego mira qué le pasa al coche.
2. **Tasa de aprendizaje.** En `sim.js`, pon `learningRate` a `5` y luego a `0.01`. Mira la gráfica del error.
3. **Quita el radar.** En `car.js → getInputs`, quita `...radar` y cambia `[13, 24, 3]` por `[10, 24, 3]` en `sim.js`. Cuenta los choques.
4. **Vuelve al corte en 0,5.** En `sim.js → step`, cambia `Math.random() < o` por `o > 0.5`. Mira si el coche acaba contra el borde.
5. **Escribe la derivada a mano.** Con una sola neurona sigmoide, una entrada `x = 1`, peso `w = 0`, bias `0` y objetivo `1`:
   - Calcula la salida, el error y `d error / d w` con la tabla del paso 7.
   - Solución: salida 0,5; error 0,25; derivada `2·(0,5 − 1) · 0,5·0,5 · 1 = −0,25`. Es negativa, así que el peso sube.

---

## Archivos

| Archivo | Qué hace |
|---|---|
| `network.js` | La red: feedForward, error, backprop, train y la comprobación de derivadas |
| `sim.js` | El bucle: mirar → preguntar al profesor → guardar → conducir → entrenar |
| `teacher.js` | A* sobre carril × distancia |
| `traffic.js` | Tráfico aleatorio infinito |
| `car.js` | Física del coche (como la original) y las entradas de la red |
| `main.js`, `visualizer.js` | Dibujo y botones |
| `sensor.js`, `road.js`, `utils.js` | Como la original. Los rayos pasan de 5 a 7 y son más largos |
