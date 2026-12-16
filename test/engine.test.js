import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, demoPayload, SimulationError } from "../public/js/simulation/engine.js";

test("le plan démo produit une simulation valide", () => {
    const result = simulate(demoPayload(20), { seed: 1 });
    assert.equal(result.Individu.individus.length, 20);
    assert.ok(result.Frames.Frames.length > 0);
    assert.ok(result.Stats.evacuated > 0);
    for (const f of result.Frames.Frames) {
        assert.equal(typeof f.id, "number");
        assert.equal(typeof f.isOut, "boolean");
    }
});

test("même seed => même résultat", () => {
    const a = simulate(demoPayload(10), { seed: 7 });
    const b = simulate(demoPayload(10), { seed: 7 });
    assert.deepEqual(a.Frames, b.Frames);
});

test("un plan sans sortie est refusé", () => {
    const payload = demoPayload(5);
    for (const col of payload.grille) {
        for (const c of col) {
            if (c.state === "Porte") c.state = "Couloir";
        }
    }
    assert.throws(() => simulate(payload), SimulationError);
});

test("un plan vide est refusé", () => {
    const payload = demoPayload(5);
    payload.minX = 50;
    payload.maxX = 0;
    assert.throws(() => simulate(payload), SimulationError);
});
