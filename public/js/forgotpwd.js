/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: forgotpwd.js                                              //
//  Auteur: Alexandre Homier                                               //
//  Description: Main JS pour la page forgotpwd.html                       //
//  Date: 25 mai 2022 (adapté pour Cloudflare Workers : le courriel est    //
//        maintenant envoyé par le Worker, avec un jeton à usage unique)   //
/////////////////////////////////////////////////////////////////////////////
let resetToken = null;

window.addEventListener("load", () => {
    getRecovery();
});

function showContainer(name) {
    document.querySelector(".mdp-container").style.display = name == "mdp" ? "flex" : "none";
    document.querySelector(".sent-container").style.display = name == "sent" ? "flex" : "none";
    document.querySelector(".rec-container").style.display = name == "rec" ? "flex" : "none";
}

function sendMail() {
    const username = document.querySelector(".mdp-input").value;
    if (!username) return;

    MAApi.request("/api/password/forgot", { method: "POST", body: { username: username } })
        .then(() => showContainer("sent"))
        .catch(err => {
            showContainer("sent");
            document.querySelector(".sent-title").textContent = "Impossible d'envoyer le courriel";
            document.querySelector(".sent-text").textContent = err.message;
        });
}

function getRecovery() {
    resetToken = new URLSearchParams(window.location.search).get("token");
    if (!resetToken) return;

    MAApi.request(`/api/password/check?token=${encodeURIComponent(resetToken)}`)
        .then(response => {
            if (response.valid) {
                showContainer("rec");
                document.querySelector(".rec-text").textContent = `${response.username}, veuillez changer votre mot de passe.`;
            } else {
                showContainer("mdp");
                document.querySelector(".mdp-text").textContent = "Ce lien est invalide ou expiré. Veuillez refaire une demande.";
            }
        })
        .catch(() => showContainer("mdp"));
}

function checkpwd() {
    let pwd1 = document.querySelector("#pwd1").value;
    let pwd2 = document.querySelector("#pwd2").value;

    if (pwd1 == pwd2) {
        changePwd();
    } else {
        errorMsg("Les mots de passe ne correspondes pas, veuillez réessayer.");
    }
}

function errorMsg(message) {
    let text = document.querySelector(".rec-text");
    text.textContent = message;
    text.style.border = "1px red solid";
    text.style.color = "red";
    text.style.padding = "5% 0%";
    text.style.width = "80%";
}

function changePwd() {
    let pwd = document.querySelector("#pwd1").value;

    MAApi.request("/api/password/reset", { method: "POST", body: { token: resetToken, password: pwd } })
        .then(() => {
            window.location.href = "/";
        })
        .catch(err => errorMsg(err.message));
}
