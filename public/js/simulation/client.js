/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: client.js                                                 //
//  Description: Lance la simulation. Essaie d'abord le Worker             //
//               (/api/simulate); si le Worker n'y arrive pas (limite CPU  //
//               du plan gratuit, hors-ligne...), l'algorithme roule       //
//               directement dans le navigateur avec le même code.         //
/////////////////////////////////////////////////////////////////////////////
import { simulate, demoPayload, SimulationError } from "./engine.js";

async function runSimulation(payload) {
    let response = null;
    try {
        response = await fetch("/api/simulate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload)
        });
    } catch (e) {
        response = null;
    }
    if (response && response.ok) {
        return response.json();
    }
    if (response && response.status === 400) {
        // Erreur de validation du plan : inutile de recommencer localement
        const data = await response.json().catch(() => ({}));
        throw new SimulationError(data.error || "Plan invalide.");
    }
    // Repli : calcul local (même moteur)
    await new Promise(resolve => setTimeout(resolve, 30)); // laisse l'écran de chargement s'afficher
    return simulate(payload);
}

window.MASimulation = { runSimulation, simulate, demoPayload, SimulationError };
window.dispatchEvent(new Event("masimulation-ready"));
