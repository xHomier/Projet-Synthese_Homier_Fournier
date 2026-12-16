/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: DAOGrille.js                                              //
//  Auteur: Alexandre Homier                                               //
//  Description: Envoie de la grille à l'algorithme (Worker Cloudflare,    //
//               ou calcul local si le Worker n'est pas disponible)        //
//  Date: 25 mai 2022 (adapté pour Cloudflare Workers)                     //
/////////////////////////////////////////////////////////////////////////////
class DAOGrille {
    constructor(valuesToSend) {
        const grilleJSON = valuesToSend.grille.map(col => col.map(c => ({ id: c.id, state: c.state, category: null })));
        this.dictValues = { "grille": grilleJSON, "IndParSalle": valuesToSend.indBySalle, "minX": valuesToSend.minX, "minY": valuesToSend.minY, "maxX": valuesToSend.maxX, "maxY": valuesToSend.maxY };
        this.isSave = false;
    }

    async sendToPy(isSave = false) {
        this.isSave = isSave;

        // La sauvegarde (classement) nécessite un compte; la simulation non.
        if (this.isSave) {
            const info = await MAApi.me();
            if (!info.user) {
                if (confirm("Vous devez être connecté pour enregistrer votre plan dans le classement.\nAller à la page de connexion? (Votre plan est conservé)")) {
                    saveBuildLocally();
                    window.location.href = "/";
                }
                return;
            }
        }

        const loadingDiv = document.querySelector(".loading");
        loadingDiv.style.display = "flex";
        let loading = document.querySelector(".loading-title");
        if (this.isSave) {
            loading.innerHTML = "Sauvegarde en cours...";
        } else {
            loading.innerHTML = "Chargement de la simulation en cours...";
        }

        try {
            const result = await window.MASimulation.runSimulation(this.dictValues);
            localStorage.setItem("grille", JSON.stringify(result));
            saveBuildLocally();
            if (this.isSave) {
                await this.saveGridBD(result);
                window.location.href = "/leaderboard";
            } else {
                window.location.href = "/visualisation";
            }
        } catch (err) {
            loadingDiv.style.display = "none";
            alert(err.message || "La simulation a échoué.");
        }
    }

    saveGridBD(grille) {
        return MAApi.request("/api/layouts", {
            method: "POST",
            body: { layout: grille }
        });
    }
}
