/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: vis.js                                                    //
//  Auteur: Alexandre Homier                                               //
//  Description: Main JS pour la page visualisation.html                   //
//  Date: 25 mai 2022                                                      //
/////////////////////////////////////////////////////////////////////////////
let spriteList = [];
let grille;
let currentFrame;
let currentFrameCount = 0;
let play = false;

window.addEventListener("load", () => {
    if (window.MASimulation) {
        start();
    } else {
        window.addEventListener("masimulation-ready", start, { once: true });
    }
});

// Aucune connexion n'est requise : si aucune simulation n'est en mémoire
// (ou si ?demo=1), on calcule une simulation sur le plan de démonstration.
async function start() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") || !localStorage.getItem("grille") || !getGrille()) {
        const ok = await computeAndStore(window.MASimulation.demoPayload());
        if (!ok) return;
        if (params.get("demo")) {
            history.replaceState(null, "", "/visualisation");
        }
    }
    init();
}

async function computeAndStore(payload) {
    const loading = document.querySelector(".vis-loading");
    loading.style.display = "flex";
    try {
        const result = await window.MASimulation.runSimulation(payload);
        localStorage.setItem("grille", JSON.stringify(result));
        return true;
    } catch (err) {
        loading.textContent = err.message || "La simulation a échoué.";
        return false;
    }
}

async function restartSimulation() {
    const infos = getGrille();
    if (!infos) return;
    onClickPause();
    if (await computeAndStore(infos.grille)) {
        window.location.reload();
    }
}

function init() {
    document.querySelector(".vis-loading").style.display = "none";
    const canvas = document.getElementById("canvas");

    spriteList.push(new Scene(canvas));
    spriteList.push(new IndAnimation());
    grille = new Grille(getGrille(), spriteList[0].getPackImport(), spriteList[1]);
    grille.start()
        .then(() => {
            currentFrame = getFirstFrame();
        })
        .catch(err => console.error(err));

    getCompatibility();
    tick();
}

function getCompatibility() {
    if (window.innerWidth <= 1000 || window.innerHeight <= 600) {
        console.warn("Écran petit : l'interface de visualisation est optimisée pour un ordinateur.");
    }
}

function onClickPlay() {
    document.querySelector('.control-command-play').style.display = "none";
    document.querySelector('.control-command-pause').style.display = "inline-flex";
    play = true;
}

function onClickPause() {
    document.querySelector('.control-command-play').style.display = "inline-flex";
    document.querySelector('.control-command-pause').style.display = "none";
    play = false;
}

function getFirstFrame() {
    currentFrameCount = 0;
    return grille.getFirstFrame();
}

function getNextFrame() {
    let nextFrame = grille.getNextFrame(currentFrame);
    if (nextFrame) {
        currentFrame = nextFrame;
        ++currentFrameCount;
        return currentFrame;
    } else {
        // fin de la simulation
        return false;
    }
}

function getPrevFrame() {
    let prevFrame = grille.getPrevFrame(currentFrame);
    if (prevFrame) {
        currentFrame = prevFrame;
        --currentFrameCount;
        return currentFrame;
    } else {
        // Début de la simulation
        return false;
    }
}

function parseMaybe(value) {
    return typeof value === "string" ? JSON.parse(value) : value;
}

function getGrille() {
    try {
        let jsonLoad = JSON.parse(localStorage.getItem("grille"));
        if (typeof jsonLoad === "string") {
            jsonLoad = JSON.parse(jsonLoad); // ancien format (chaîne JSON encodée deux fois)
        }
        if (!jsonLoad || !jsonLoad.Grille) return null;
        return {
            grille: jsonLoad.Grille,
            individus: parseMaybe(jsonLoad.Individu).individus,
            blocked: parseMaybe(jsonLoad.Blocked).Blocked,
            frames: parseMaybe(jsonLoad.Frames).Frames
        };
    } catch (e) {
        return null;
    }
}

const tick = () => {
    for (let i = 0; i < spriteList.length; i++) {
        const sprite = spriteList[i];
        sprite.tick();
    }

    if (play) {
        let nextFrame = getNextFrame();
        if (!nextFrame) {
            onClickPause();
        }
    }
    document.querySelector("#indEvac").innerHTML = `Individus évacués : ${grille.getEvacInd()}`;
    document.querySelector("#currentFrameCount").innerHTML = `Position de la simulation : ${currentFrameCount}`;
    requestAnimationFrame(tick);
};