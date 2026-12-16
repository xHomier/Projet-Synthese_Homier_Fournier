/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: leaderboard.js                                            //
//  Auteur: Alexandre Homier                                               //
//  Description: Main JS pour la page leaderboard.html                     //
//  Date: 25 mai 2022 (adapté pour Cloudflare Workers)                     //
/////////////////////////////////////////////////////////////////////////////
let spriteList = [];
let currentBoardSelection = "moi";
let currentPage = 1;
let maxPage = null;
let statePageArrowRight = null;
let statePageArrowLeft = null;
let template = null;
let currentUser = null;

window.addEventListener("load", () => {
    spriteList.push(new DateSelection());
    spriteList.push(new ErrorMSG());

    template = document.querySelector(".lb-score-item");
    template.remove();

    MAApi.me().then(info => {
        currentUser = info.user;
        if (currentUser) {
            document.querySelector(".lb-nav-login").style.display = "none";
        } else {
            // Invité : on affiche directement le classement de tout le monde
            currentBoardSelection = "all";
            spriteList[0].change();
        }
        getLeaderBoard();
    });

    tick();
});

function showMessage(message) {
    document.querySelector(".error-title").textContent = message;
    spriteList[1].run();
}

function addVote(element) {
    if (!currentUser) {
        showMessage("Connectez-vous pour voter pour un plan.");
        return;
    }
    let item = element.closest(".lb-score-item");
    let voteDOM = item.querySelector(".lb-score-vote");

    MAApi.request("/api/vote", {
            method: "POST",
            body: { layoutId: item.dataset.layoutId }
        })
        .then(response => {
            if (response.ok) {
                element.src = "/media/img/leaderboard/liked.png";
                voteDOM.textContent = response.vote;
            } else {
                showMessage("Malheureusement, vous avez déjà voté aujourd'hui. Revenez demain!");
            }
        })
        .catch(err => showMessage(err.message));
}

function changeBoardSelect() {
    spriteList[0].change();
    if (currentBoardSelection == "moi") {
        currentBoardSelection = "all";
    } else {
        currentBoardSelection = "moi";
    }
    currentPage = 1;
    updateBoardInfo();
}

function updateBoardInfo() {
    deleteCurrentLB();
    getLeaderBoard();
}

function deleteCurrentLB() {
    let parent = document.querySelector(".lb-score");
    while (parent.firstChild) {
        parent.removeChild(parent.lastChild);
    }
}

function getLeaderBoard() {
    const empty = document.querySelector(".lb-empty");
    empty.textContent = "";

    MAApi.request(`/api/leaderboard?page=${currentPage}&selection=${currentBoardSelection}`)
        .then(response => {
            deleteCurrentLB();
            maxPage = Math.max(1, response.pageCount);
            setPageArrow();
            if (response.needLogin) {
                empty.textContent = "Connectez-vous pour voir vos plans enregistrés.";
            } else if (response.lb.length == 0) {
                empty.textContent = "Aucun plan enregistré pour le moment.";
            }
            for (let i = 0; i < response.lb.length; i++) {
                addElementLB(i + 1 + ((currentPage - 1) * 5), response.lb[i]);
            }
        })
        .catch(err => {
            maxPage = 1;
            setPageArrow();
            empty.textContent = err.message;
        });
}

function setPageArrow() {
    let arrowLeft = document.querySelector(".page-arrow-left").style;
    let arrowRight = document.querySelector(".page-arrow-right").style;
    statePageArrowLeft = currentPage > 1;
    statePageArrowRight = currentPage < maxPage;
    arrowLeft.backgroundImage = statePageArrowLeft ?
        "url('/media/img/leaderboard/arrow-left.png')" :
        "url('/media/img/leaderboard/arrow-left-hover.png')";
    arrowRight.backgroundImage = statePageArrowRight ?
        "url('/media/img/leaderboard/arrow-right.png')" :
        "url('/media/img/leaderboard/arrow-right-hover.png')";
}

function turnPage(button) {
    if (button.className == "page-arrow-left" && statePageArrowLeft) {
        currentPage -= 1;
        updateBoardInfo();
    }
    if (button.className == "page-arrow-right" && statePageArrowRight) {
        currentPage += 1;
        updateBoardInfo();
    }
}

function addElementLB(posArr, row) {
    let parent = document.querySelector(".lb-score");
    let clone = template.cloneNode(true);
    clone.dataset.layoutId = row.id;
    clone.querySelector(".lb-score-number").textContent = `${posArr}.`;
    clone.querySelector(".lb-score-name").textContent = row.username;
    clone.querySelector(".lb-score-vote").textContent = row.vote;
    clone.style.display = "inline-flex";
    parent.appendChild(clone);
}

function goToVis(element) {
    let id = element.closest(".lb-score-item").dataset.layoutId;
    fetch(`/api/layouts/${id}`)
        .then(response => {
            if (!response.ok) throw new Error("Plan introuvable.");
            return response.text();
        })
        .then(layout => {
            localStorage.setItem("grille", layout);
            window.location.href = "/visualisation";
        })
        .catch(err => showMessage(err.message));
}

const tick = () => {
    for (let i = 0; i < spriteList.length; i++) {
        const sprite = spriteList[i];
        sprite.tick();
    }

    window.requestAnimationFrame(tick);
};
