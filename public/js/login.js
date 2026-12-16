/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: login.js                                                  //
//  Auteur: Alexandre Homier                                               //
//  Description: Main JS pour la page index.html                           //
//  Date: 25 mai 2022                                                      //
/////////////////////////////////////////////////////////////////////////////
let spriteList = [];
const PASSWORD_MIN_NBCHAR = 8;
const PASSWORD_MAX_NBCHAR = 30;

window.addEventListener("load", () => {
    spriteList.push(new Login());
    spriteList.push(new Header());

    loginClickedView();
    scrollEvent();
    updateHeaderForSession();

    tick();
});

function loginButton() {
    loginClickedView(); // set login to login
    spriteList[0].openCloseMenu();
}

function signupButton() {
    signupClickedView(); // set login to signup
    spriteList[0].openCloseMenu();
}

function loginClickedView() {
    let inputContainer = document.querySelector(".login-container-form-input");
    let button = document.querySelector(".login-form-button");
    let loginTitle = document.querySelector(".login-form-title-item-login");
    let signupTitle = document.querySelector(".login-form-title-item-signup");

    if (inputContainer) {
        while (inputContainer.firstChild) {
            inputContainer.removeChild(inputContainer.firstChild);
        }
    }
    document.querySelector(".login-error-container").style.display = "none";
    document.querySelector(".login-working-container").style.display = "none";
    document.querySelector(".login-form-forgetmdp").style.display = "block";

    let newInputUsername = document.createElement("input");
    let newInputPassword = document.createElement("input");

    newInputUsername.classList.add("login-form-input-decoration");
    newInputPassword.classList.add("login-form-input-decoration");

    newInputUsername.placeholder = "Nom d'utilisateur";
    newInputPassword.placeholder = "Mot de passe";

    newInputUsername.setAttribute("name", "username");
    newInputUsername.setAttribute("id", "usernameLogin");
    newInputPassword.setAttribute("name", "password");
    newInputPassword.setAttribute("type", "password");
    newInputPassword.setAttribute("id", "passwordLogin");

    newInputUsername.required = true;
    newInputPassword.required = true;

    inputContainer.appendChild(newInputUsername);
    inputContainer.appendChild(newInputPassword);

    signupTitle.style.color = "rgb(92, 92, 92)";
    signupTitle.style.borderBottom = "rgb(92, 92, 92) solid 1px";
    loginTitle.style.color = "white";
    loginTitle.style.borderBottom = "white solid 1px";

    button.innerHTML = "Se connecter";
    button.setAttribute("onclick", "login()");
}

function signupClickedView() {
    let inputContainer = document.querySelector(".login-container-form-input");
    let button = document.querySelector(".login-form-button");
    let loginTitle = document.querySelector(".login-form-title-item-login");
    let signupTitle = document.querySelector(".login-form-title-item-signup");

    if (inputContainer) {
        while (inputContainer.firstChild) {
            inputContainer.removeChild(inputContainer.firstChild);
        }
    }
    document.querySelector(".login-error-container").style.display = "none";
    document.querySelector(".login-working-container").style.display = "none";
    document.querySelector(".login-form-forgetmdp").style.display = "none";

    let newInputUsername = document.createElement("input");
    let newInputMail = document.createElement("input");
    let newInputPassword = document.createElement("input");
    let newInputPasswordConf = document.createElement("input");

    newInputUsername.classList.add("login-form-input-decoration");
    newInputMail.classList.add("login-form-input-decoration");
    newInputPassword.classList.add("login-form-input-decoration");
    newInputPasswordConf.classList.add("login-form-input-decoration");

    newInputUsername.placeholder = "Nom d'utilisateur";
    newInputMail.placeholder = "Courriel";
    newInputPassword.placeholder = "Mot de passe";
    newInputPasswordConf.placeholder = "Confirmez le mot de passe";

    newInputUsername.setAttribute("name", "username");
    newInputUsername.setAttribute("id", "usernameSignup");
    newInputMail.setAttribute("name", "mail");
    newInputMail.setAttribute("type", "email");
    newInputMail.setAttribute("id", "mail");
    newInputPassword.setAttribute("name", "password");
    newInputPassword.setAttribute("type", "password");
    newInputPassword.setAttribute("id", "passwordSignup");
    newInputPasswordConf.setAttribute("name", "passwordConf");
    newInputPasswordConf.setAttribute("type", "password");
    newInputPasswordConf.setAttribute("id", "passwordConfSignup");

    newInputUsername.required = true;
    newInputMail.required = true;
    newInputPassword.required = true;
    newInputPasswordConf.required = true;

    inputContainer.appendChild(newInputUsername);
    inputContainer.appendChild(newInputMail);
    inputContainer.appendChild(newInputPassword);
    inputContainer.appendChild(newInputPasswordConf);

    loginTitle.style.color = "rgb(92, 92, 92)";
    loginTitle.style.borderBottom = "rgb(92, 92, 92) solid 1px";
    signupTitle.style.color = "white";
    signupTitle.style.borderBottom = "white solid 1px";

    button.innerHTML = "Inscription";
    button.setAttribute("onclick", "signup()");
}

function showLoginError(message) {
    document.querySelector(".login-working-container").style.display = "none";
    document.querySelector(".login-error-container").style.display = "inline-flex";
    document.querySelector(".login-error-text").textContent = message;
}

function login() {
    const usernameLogin = document.querySelector("#usernameLogin").value;
    const passwordLogin = document.querySelector("#passwordLogin").value;

    MAApi.request("/api/login", {
            method: "POST",
            body: { username: usernameLogin, password: passwordLogin }
        })
        .then(response => {
            localStorage.setItem("username", response.user.username);
            window.location.href = "/build";
        })
        .catch(err => showLoginError(err.message));
}

function signup() {
    const username = document.querySelector("#usernameSignup").value;
    const password = document.querySelector("#passwordSignup").value;
    const mail = document.querySelector("#mail").value;
    const passwordConf = document.querySelector("#passwordConfSignup").value;

    if (!passwordSecured(password)) {
        showLoginError(`Votre mot de passe doit contenir au moins ${PASSWORD_MIN_NBCHAR} et au maximum ${PASSWORD_MAX_NBCHAR} caractères (lettres, chiffres ou !@#$%^&*).`);
    } else if (!emailValid(mail)) {
        showLoginError("Veuillez ajouter une adresse mail valide.");
    } else if (password != passwordConf) {
        showLoginError("Les mots de passe ne correspondes pas, veuillez réessayer.");
    } else {
        MAApi.request("/api/signup", {
                method: "POST",
                body: { username: username, password: password, mail: mail }
            })
            .then(() => {
                loginClickedView();
                document.querySelector(".login-working-container").style.display = "inline-flex";
                document.querySelector(".login-working-text").textContent = "Inscription terminée, veuillez-vous connecter.";
            })
            .catch(err => showLoginError(err.message));
    }
}

// Si l'utilisateur est déjà connecté, les boutons "Connexion" mènent à la création.
function updateHeaderForSession() {
    MAApi.me().then(info => {
        if (info.user) {
            localStorage.setItem("username", info.user.username);
            document.querySelectorAll(".header-item-login-decoration:not(.header-item-guest), .header-item-login-decoration-pres").forEach(el => {
                el.setAttribute("onclick", "window.location.href='/build'");
                const title = el.querySelector("h2");
                if (title) title.textContent = "Mon espace";
            });
        } else {
            localStorage.removeItem("username");
        }
    });
}

function passwordSecured(password) {
    let regex = /^[a-zA-Z0-9!@#$%^&*]{6,50}$/;
    let passwordValid = true;

    if (password.length < PASSWORD_MIN_NBCHAR || password.length > PASSWORD_MAX_NBCHAR) {
        passwordValid = false;
    }
    if (!regex.test(password)) {
        passwordValid = false;
    }
    return passwordValid;
}

function emailValid(mail) {
    let regex = /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
    let emailValid = true;

    if (!regex.test(mail)) {
        emailValid = false;
    }
    return emailValid;
}

function scrollEvent() {
    document.addEventListener("scroll", event => {
        if (window.scrollY > 100) {
            spriteList[1].openHeader();
        } else {
            spriteList[1].closeHeader();
        }

    }, { passive: true });
}

const tick = () => {
    for (let i = 0; i < spriteList.length; i++) {
        const sprite = spriteList[i];
        sprite.tick();
    }

    window.requestAnimationFrame(tick);
};