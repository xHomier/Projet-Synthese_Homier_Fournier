/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: engine.js                                                 //
//  Auteurs: Mathieu Fournier & Alexandre Homier (port JavaScript)         //
//  Description: Port JavaScript de l'algorithme Python (dev/dev_Python)   //
//               d'évacuation (Astar, Walls, Transform, Manipulateur).     //
//               Module ES sans dépendance au DOM : il est utilisé par le  //
//               Worker Cloudflare (/api/simulate) ET par le navigateur.   //
/////////////////////////////////////////////////////////////////////////////

const BLOCKED_VALUE = 1000;
const DEFAULT_MAX_MS = 20000;
const DEFAULT_MAX_ROUNDS = 5000;
const MAX_INDIVIDUS = 50;

export class SimulationError extends Error {
    constructor(message) {
        super(message);
        this.name = "SimulationError";
    }
}

// Générateur pseudo-aléatoire (mulberry32), permet une simulation reproductible avec un "seed".
function makeRandom(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let a = (Number(seed) >>> 0) || 1;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Équivalent du random.randrange(min, max) de Python (max exclu).
function randrange(random, min, max) {
    return min + Math.floor(random() * (max - min));
}

// File de priorité (équivalent de queue.PriorityQueue avec des tuples (priorité, compteur, item)).
class PriorityQueue {
    constructor() {
        this.heap = [];
    }

    static less(a, b) {
        return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    }

    put(entry) {
        const heap = this.heap;
        heap.push(entry);
        let i = heap.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!PriorityQueue.less(heap[i], heap[parent])) break;
            [heap[i], heap[parent]] = [heap[parent], heap[i]];
            i = parent;
        }
    }

    get() {
        const heap = this.heap;
        const top = heap[0];
        const last = heap.pop();
        if (heap.length > 0) {
            heap[0] = last;
            let i = 0;
            for (;;) {
                const l = 2 * i + 1;
                const r = l + 1;
                let smallest = i;
                if (l < heap.length && PriorityQueue.less(heap[l], heap[smallest])) smallest = l;
                if (r < heap.length && PriorityQueue.less(heap[r], heap[smallest])) smallest = r;
                if (smallest === i) break;
                [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
                i = smallest;
            }
        }
        return top;
    }

    empty() {
        return this.heap.length === 0;
    }
}

// Case.py
class Case {
    constructor(row, col, totalRows, type) {
        this.iden = null;
        this.type = type;
        this.row = row;
        this.col = col;
        this.totalRows = totalRows;
        this.voisins = [];
        this.cameFrom = [];
        this.end = null;
    }

    reset() {
        this.type = "Salle";
        this.voisins = [];
        this.cameFrom = [];
        this.end = null;
        this.iden = null;
    }

    addCameFrom(last) {
        for (const c of last.cameFrom) {
            if (!this.cameFrom.includes(c)) this.cameFrom.push(c);
        }
        this.cameFrom.push(last);
    }

    neighbours(grid) {
        const out = [];
        if (this.row < this.totalRows - 1) out.push(grid[this.row + 1][this.col]); // DOWN
        if (this.row > 0) out.push(grid[this.row - 1][this.col]); // UP
        if (this.col < this.totalRows - 1) out.push(grid[this.row][this.col + 1]); // RIGHT
        if (this.col > 0) out.push(grid[this.row][this.col - 1]); // LEFT
        return out;
    }

    updateVoisinsAlgo(grid) {
        this.voisins = this.neighbours(grid).filter(c =>
            c.type !== "Wall" && c.type !== "Individu" && !this.cameFrom.includes(c));
    }

    updateVoisinsClosest(grid) {
        this.voisins = this.neighbours(grid).filter(c => c.type !== "Wall");
    }
}

function h(a, b) {
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

// Astar.algorithm : retourne le dictionnaire "came_from" (Map) ou false.
function astar(start, end) {
    let count = 0;
    const openSet = new PriorityQueue();
    openSet.put([0, count, start]);
    const cameFrom = new Map();
    const gScore = new Map([[start, 0]]);
    const openSetHash = new Set([start]);

    while (!openSet.empty()) {
        const current = openSet.get()[2];
        openSetHash.delete(current);

        if (current === end) return cameFrom;

        const g = gScore.get(current) + 1;
        for (const voisin of current.voisins) {
            const old = gScore.has(voisin) ? gScore.get(voisin) : Infinity;
            if (g < old) {
                cameFrom.set(voisin, current);
                gScore.set(voisin, g);
                if (!openSetHash.has(voisin)) {
                    count += 1;
                    openSet.put([g + h(voisin, end), count, voisin]);
                    openSetHash.add(voisin);
                }
            }
        }
    }
    return false;
}

// Astar.single_algo : choisit la prochaine case d'un individu.
function singleStep(start, end) {
    const voisins = start.voisins;
    if (voisins.length === 1) {
        return [voisins[0].type === "End", voisins[0]];
    }
    if (voisins.length === 0) return false;

    const openSet = new PriorityQueue();
    let count = 0;
    for (const voisin of voisins) {
        count += 1;
        openSet.put([1 + h(voisin, end), count, voisin]);
    }
    const next = openSet.get()[2];
    // Correctif : dans la version Python, l'individu était considéré sorti dès qu'une
    // sortie était voisine, même s'il se déplaçait ailleurs.
    return [next.type === "End", next];
}

// Transform.Traduction
function traduction(grille, rows) {
    const grid = new Array(rows);
    for (let i = 0; i < rows; i++) {
        grid[i] = new Array(rows);
        for (let j = 0; j < rows; j++) {
            const state = grille[i] && grille[i][j] ? grille[i][j].state : null;
            const type = state === "Couloir" || state === "Salle" || state === "Porte" ? state : null;
            grid[i][j] = new Case(i, j, rows, type);
        }
    }
    return grid;
}

// Walls.checkWalls
function checkWall(x, y, size, grid) {
    if (grid[x][y].type !== "Salle") return false;
    const yUp = y === size - 1 ? 0 : 1;
    const yDown = y === 0 ? 0 : 1;
    const xUp = x === size - 1 ? 0 : 1;
    const xDown = x === 0 ? 0 : 1;
    const open = c => c.type === null || c.type === "Couloir";
    return open(grid[x][y + yUp]) || open(grid[x][y - yDown]) ||
        open(grid[x + xUp][y]) || open(grid[x - xDown][y]);
}

// Walls.GetWalls
function getWalls(grid, size, b) {
    const ends = [];
    for (let x = b.minX; x <= b.maxX; x++) {
        for (let y = b.minY; y <= b.maxY; y++) {
            if (checkWall(x, y, size, grid)) grid[x][y].type = "Wall";
            if ((x === b.minX || x === b.maxX || y === b.minY || y === b.maxY) && grid[x][y].type === "Porte") {
                grid[x][y].type = "End";
                ends.push(grid[x][y]);
            }
        }
    }
    return ends;
}

// Transform.PlaceIndividus
function placeIndividus(grid, nbMax, b, random) {
    const candidates = [];
    for (let x = b.minX; x < b.maxX; x++) {
        for (let y = b.minY; y < b.maxY; y++) {
            if (grid[x][y].type === "Salle") candidates.push(grid[x][y]);
        }
    }
    if (candidates.length === 0) {
        throw new SimulationError("Le plan ne contient aucune salle où placer des individus.");
    }
    const nb = Math.min(nbMax, candidates.length);
    const individus = [];
    let counter = 0;
    while (counter < nb) {
        const c = grid[randrange(random, b.minX, b.maxX)][randrange(random, b.minY, b.maxY)];
        if (c.type === "Salle") {
            c.type = "Individu";
            c.iden = counter;
            individus.push(c);
            counter += 1;
        }
    }
    return individus;
}

function updateVoisinGrille(grid, b) {
    for (let x = b.minX; x <= b.maxX; x++) {
        for (let y = b.minY; y <= b.maxY; y++) {
            grid[x][y].updateVoisinsClosest(grid);
        }
    }
}

// Transform.ChooseEnd
function chooseEnd(grid, ends, individus) {
    for (const ind of individus) {
        if (ind.end === null) {
            let count = 0;
            const queue = new PriorityQueue();
            ind.updateVoisinsClosest(grid);
            for (const sortie of ends) {
                const chemin = astar(ind, sortie);
                queue.put([chemin ? chemin.size : BLOCKED_VALUE + count, count, sortie]);
                count += 1;
            }
            ind.end = queue.get()[2];
        }
    }
}

// Transform.ClosestEnd
function closestEnd(individus, grid) {
    let count = 0;
    const queue = new PriorityQueue();
    for (const ind of individus) {
        ind.updateVoisinsClosest(grid);
        const chemin = astar(ind, ind.end);
        queue.put([chemin ? chemin.size : BLOCKED_VALUE + count, count, ind]);
        count += 1;
    }
    return queue;
}

function toInt(v, name) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) throw new SimulationError(`Valeur invalide pour ${name}.`);
    return n;
}

/**
 * Lance la simulation d'évacuation (équivalent de Manipulateur + DAO.py).
 * @param {object} payload { grille, IndParSalle, minX, minY, maxX, maxY }
 * @param {object} options { seed, maxMs, maxRounds }
 * @returns {object} { Grille, Individu: {individus}, Frames: {Frames}, Blocked: {Blocked} }
 */
export function simulate(payload, options = {}) {
    if (!payload || !Array.isArray(payload.grille) || payload.grille.length === 0) {
        throw new SimulationError("Grille manquante.");
    }
    const size = payload.grille.length;
    const b = {
        minX: toInt(payload.minX, "minX"),
        maxX: toInt(payload.maxX, "maxX"),
        minY: toInt(payload.minY, "minY"),
        maxY: toInt(payload.maxY, "maxY")
    };
    if (b.minX < 0 || b.minY < 0 || b.maxX >= size || b.maxY >= size || b.minX >= b.maxX || b.minY >= b.maxY) {
        throw new SimulationError("Le plan est vide ou trop petit. Dessinez au moins une salle et un couloir.");
    }
    const nbIndividus = Math.max(1, Math.min(MAX_INDIVIDUS, toInt(payload.IndParSalle || 1, "IndParSalle")));
    const random = makeRandom(options.seed);
    const maxMs = options.maxMs || DEFAULT_MAX_MS;
    const maxRounds = options.maxRounds || DEFAULT_MAX_ROUNDS;

    const grid = traduction(payload.grille, size);
    const ends = getWalls(grid, size, b);
    if (ends.length === 0) {
        throw new SimulationError("Le plan doit contenir au moins une porte de sortie sur le contour du bâtiment.");
    }

    let individus = placeIndividus(grid, nbIndividus, b, random);
    const individusJson = individus.map(c => ({ id: c.iden, x: c.row, y: c.col }));

    const nbIn = individus.length;
    let nbOut = 0;
    let blocked = 0;
    let blockedArray = [];
    const frames = [];
    const start = Date.now();
    let rounds = 0;

    while (nbOut < nbIn && blocked < nbIn - nbOut && Date.now() - start < maxMs && rounds < maxRounds) {
        rounds += 1;
        updateVoisinGrille(grid, b);
        chooseEnd(grid, ends, individus);
        const queue = closestEnd(individus, grid);
        individus = [];
        blockedArray = [];
        blocked = 0;

        while (!queue.empty()) {
            const current = queue.get()[2];
            current.updateVoisinsAlgo(grid);

            if (current.voisins.length !== 0) {
                const result = singleStep(current, current.end);
                if (result) {
                    const [isDone, next] = result;
                    next.iden = current.iden;
                    next.addCameFrom(current);
                    current.reset();
                    if (isDone) {
                        next.type = "End";
                        nbOut += 1;
                    } else {
                        next.type = "Individu";
                        individus.push(next);
                    }
                    frames.push({ id: next.iden, x: next.row, y: next.col, isOut: isDone });
                } else {
                    individus.push(current);
                    frames.push({ id: current.iden, x: current.row, y: current.col, isOut: false });
                }
            } else {
                individus.push(current);
                frames.push({ id: current.iden, x: current.row, y: current.col, isOut: false });
                blockedArray.push(current);
                blocked += 1;
            }
        }
    }

    return {
        Grille: {
            grille: payload.grille.map(col => col.map(c => ({ id: c.id, state: c.state ?? null, category: null }))),
            IndParSalle: nbIndividus,
            minX: b.minX,
            minY: b.minY,
            maxX: b.maxX,
            maxY: b.maxY
        },
        Individu: { individus: individusJson },
        Frames: { Frames: frames },
        Blocked: { Blocked: blockedArray.map(c => ({ id: c.iden, x: c.row, y: c.col })) },
        Stats: { evacuated: nbOut, total: nbIn, rounds, ms: Date.now() - start }
    };
}

/**
 * Plan de démonstration : 4 salles, un couloir en croix et 4 sorties.
 * @returns {object} payload compatible avec simulate()
 */
export function demoPayload(nbIndividus = 30) {
    const size = 51;
    const min = 8;
    const max = 42;
    const grille = [];
    for (let x = 0; x < size; x++) {
        grille[x] = [];
        for (let y = 0; y < size; y++) {
            grille[x][y] = { id: [x, y], state: null, category: null };
        }
    }
    const set = (x, y, state) => { grille[x][y].state = state; };
    const inCorridor = v => v >= 24 && v <= 26;

    for (let x = min; x <= max; x++) {
        for (let y = min; y <= max; y++) {
            set(x, y, inCorridor(x) || inCorridor(y) ? "Couloir" : "Salle");
        }
    }
    // Portes des salles (vers le couloir)
    [
        [23, 15], [15, 23], // salle nord-ouest
        [23, 35], [15, 27], // salle nord-est
        [27, 15], [35, 23], // salle sud-ouest
        [27, 35], [35, 27]  // salle sud-est
    ].forEach(([x, y]) => set(x, y, "Porte"));
    // Sorties sur le contour
    [[min, 25], [max, 25], [25, min], [25, max]].forEach(([x, y]) => set(x, y, "Porte"));

    return { grille, IndParSalle: nbIndividus, minX: min, minY: min, maxX: max, maxY: max };
}
