/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: worker/index.js                                           //
//  Description: Point d'entrée du Worker Cloudflare. Remplace les pages   //
//               Ajax*.php / action/*.php et le serveur Flask (DAO.py).    //
//               Les pages HTML, CSS, JS et médias sont servis par les     //
//               "Static Assets" du Worker (dossier public/).              //
/////////////////////////////////////////////////////////////////////////////
import { simulate, SimulationError } from "../public/js/simulation/engine.js";
import { hashPassword, verifyPassword, randomToken } from "./crypto.js";

const SESSION_COOKIE = "ma_session";
const SESSION_TTL_S = 60 * 60 * 24 * 30; // 30 jours
const RESET_TTL_S = 60 * 60; // 1 heure
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const PAGE_SIZE = 5;

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function json(data, status = 200, headers = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
    });
}

async function readJson(request) {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_BODY_BYTES) throw new HttpError(413, "Requête trop volumineuse.");
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw new HttpError(413, "Requête trop volumineuse.");
    try {
        return text ? JSON.parse(text) : {};
    } catch {
        throw new HttpError(400, "JSON invalide.");
    }
}

function requireDb(env) {
    if (!env.DB) {
        throw new HttpError(503, "La base de données D1 n'est pas configurée sur ce Worker. Le mode invité reste disponible.");
    }
    return env.DB;
}

function getCookie(request, name) {
    const header = request.headers.get("cookie") || "";
    for (const part of header.split(";")) {
        const [k, ...v] = part.trim().split("=");
        if (k === name) return decodeURIComponent(v.join("="));
    }
    return null;
}

function sessionCookie(request, token, maxAge) {
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function currentUser(request, env) {
    if (!env.DB) return null;
    const token = getCookie(request, SESSION_COOKIE);
    if (!token) return null;
    return env.DB.prepare(
        "SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ? AND sessions.expires_at > ?"
    ).bind(token, Math.floor(Date.now() / 1000)).first();
}

async function requireUser(request, env) {
    requireDb(env);
    const user = await currentUser(request, env);
    if (!user) throw new HttpError(401, "Vous devez être connecté pour effectuer cette action.");
    return user;
}

function validatePassword(password) {
    if (typeof password !== "string" || password.length < 8 || password.length > 100) {
        throw new HttpError(400, "Votre mot de passe doit contenir entre 8 et 100 caractères.");
    }
}

// ---------------------------------------------------------------- Comptes

async function signup(request, env) {
    const db = requireDb(env);
    const { username, password, mail } = await readJson(request);
    if (typeof username !== "string" || !/^[\w.\-]{3,30}$/.test(username)) {
        throw new HttpError(400, "Le nom d'utilisateur doit contenir de 3 à 30 caractères (lettres, chiffres, . _ -).");
    }
    if (typeof mail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || mail.length > 200) {
        throw new HttpError(400, "Veuillez ajouter une adresse mail valide.");
    }
    validatePassword(password);

    const existing = await db.prepare("SELECT id FROM users WHERE username = ? OR mail = ?").bind(username, mail).first();
    if (existing) {
        throw new HttpError(409, "Ce nom d'utilisateur ou ce courriel est déjà utilisé, veuillez réessayer.");
    }
    await db.prepare("INSERT INTO users (username, password, mail) VALUES (?, ?, ?)")
        .bind(username, await hashPassword(password), mail).run();
    return json({ ok: true });
}

async function login(request, env) {
    const db = requireDb(env);
    const { username, password } = await readJson(request);
    const user = typeof username === "string"
        ? await db.prepare("SELECT id, username, password FROM users WHERE username = ?").bind(username).first()
        : null;
    if (!user || !(await verifyPassword(String(password || ""), user.password))) {
        throw new HttpError(401, "Le nom d'utilisateur ou le mot de passe est incorrect, veuillez réessayer.");
    }
    const token = randomToken();
    const now = Math.floor(Date.now() / 1000);
    await db.batch([
        db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
        db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").bind(token, user.id, now + SESSION_TTL_S)
    ]);
    return json({ ok: true, user: { id: user.id, username: user.username } }, 200, {
        "set-cookie": sessionCookie(request, token, SESSION_TTL_S)
    });
}

async function logout(request, env) {
    const token = getCookie(request, SESSION_COOKIE);
    if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
}

async function me(request, env) {
    const user = await currentUser(request, env);
    return json({ user: user || null, database: Boolean(env.DB) });
}

// ---------------------------------------------------------------- Mot de passe oublié

async function forgotPassword(request, env) {
    const db = requireDb(env);
    if (!env.SMTP2GO_API_KEY || !env.MAIL_SENDER) {
        throw new HttpError(503, "L'envoi de courriels n'est pas configuré sur ce serveur.");
    }
    const { username } = await readJson(request);
    const user = typeof username === "string"
        ? await db.prepare("SELECT id, username, mail FROM users WHERE username = ?").bind(username).first()
        : null;
    // Réponse identique que l'utilisateur existe ou non.
    if (user) {
        const token = randomToken();
        const now = Math.floor(Date.now() / 1000);
        await db.batch([
            db.prepare("DELETE FROM password_resets WHERE user_id = ? OR expires_at <= ?").bind(user.id, now),
            db.prepare("INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)").bind(token, user.id, now + RESET_TTL_S)
        ]);
        const resetUrl = `${new URL(request.url).origin}/forgotpwd?token=${token}`;
        const res = await fetch("https://api.smtp2go.com/v3/email/send", {
            method: "POST",
            headers: { "content-type": "application/json", "X-Smtp2go-Api-Key": env.SMTP2GO_API_KEY },
            body: JSON.stringify({
                sender: env.MAIL_SENDER,
                to: [user.mail],
                subject: "M.A. Simulation | Réinitialisation du mot de passe",
                text_body: `Bonjour ${user.username},\n\nPour changer votre mot de passe, suivez ce lien (valide 1 heure) :\n${resetUrl}\n\nSi vous n'avez rien demandé, ignorez ce courriel.`
            })
        });
        if (!res.ok) throw new HttpError(502, "L'envoi du courriel a échoué, veuillez réessayer plus tard.");
    }
    return json({ ok: true });
}

async function findReset(db, token) {
    if (typeof token !== "string" || !token) return null;
    return db.prepare(
        "SELECT password_resets.user_id, users.username FROM password_resets JOIN users ON users.id = password_resets.user_id WHERE token = ? AND expires_at > ?"
    ).bind(token, Math.floor(Date.now() / 1000)).first();
}

async function checkReset(request, env) {
    const db = requireDb(env);
    const reset = await findReset(db, new URL(request.url).searchParams.get("token"));
    return json(reset ? { valid: true, username: reset.username } : { valid: false });
}

async function resetPassword(request, env) {
    const db = requireDb(env);
    const { token, password } = await readJson(request);
    const reset = await findReset(db, token);
    if (!reset) throw new HttpError(400, "Ce lien de réinitialisation est invalide ou expiré.");
    validatePassword(password);
    await db.batch([
        db.prepare("UPDATE users SET password = ? WHERE id = ?").bind(await hashPassword(password), reset.user_id),
        db.prepare("DELETE FROM password_resets WHERE user_id = ?").bind(reset.user_id),
        db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(reset.user_id)
    ]);
    return json({ ok: true });
}

// ---------------------------------------------------------------- Simulation

async function runSimulation(request) {
    const payload = await readJson(request);
    try {
        return json(simulate(payload, { maxMs: 25000 }));
    } catch (err) {
        if (err instanceof SimulationError) throw new HttpError(400, err.message);
        throw err;
    }
}

// ---------------------------------------------------------------- Plans et classement

async function saveLayout(request, env) {
    const user = await requireUser(request, env);
    const { layout } = await readJson(request);
    const text = typeof layout === "string" ? layout : JSON.stringify(layout);
    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch {
        throw new HttpError(400, "Plan invalide.");
    }
    if (!parsed || !parsed.Grille || !parsed.Frames || !parsed.Individu) throw new HttpError(400, "Plan invalide.");
    const row = await env.DB.prepare("INSERT INTO layout (iduser, layout) VALUES (?, ?) RETURNING id")
        .bind(user.id, text).first();
    return json({ ok: true, id: row.id });
}

async function getLayout(env, id) {
    const db = requireDb(env);
    const row = await db.prepare("SELECT layout FROM layout WHERE id = ?").bind(id).first();
    if (!row) throw new HttpError(404, "Plan introuvable.");
    return new Response(row.layout, { headers: { "content-type": "application/json; charset=utf-8" } });
}

async function leaderboard(request, env) {
    const db = requireDb(env);
    const params = new URL(request.url).searchParams;
    const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
    const offset = (page - 1) * PAGE_SIZE;
    let where = "";
    const binds = [];
    if (params.get("selection") === "moi") {
        const user = await currentUser(request, env);
        if (!user) return json({ lb: [], pageCount: 0, needLogin: true });
        where = "WHERE layout.iduser = ?";
        binds.push(user.id);
    }
    const [rows, count] = await db.batch([
        db.prepare(`SELECT layout.id, users.username, layout.vote FROM layout JOIN users ON users.id = layout.iduser ${where} ORDER BY layout.vote DESC, layout.id DESC LIMIT ? OFFSET ?`)
            .bind(...binds, PAGE_SIZE, offset),
        db.prepare(`SELECT count(*) AS count FROM layout ${where}`).bind(...binds)
    ]);
    return json({ lb: rows.results, pageCount: Math.ceil((count.results[0]?.count || 0) / PAGE_SIZE) });
}

async function vote(request, env) {
    const user = await requireUser(request, env);
    const { layoutId } = await readJson(request);
    const id = parseInt(layoutId, 10);
    const db = env.DB;
    const already = await db.prepare("SELECT id FROM vote WHERE iduser = ? AND time = date('now')").bind(user.id).first();
    if (already) return json({ ok: false, reason: "already" });
    const layout = await db.prepare("SELECT id FROM layout WHERE id = ?").bind(id).first();
    if (!layout) throw new HttpError(404, "Plan introuvable.");
    const [, updated] = await db.batch([
        db.prepare("INSERT INTO vote (idlayout, iduser) VALUES (?, ?)").bind(id, user.id),
        db.prepare("UPDATE layout SET vote = vote + 1 WHERE id = ? RETURNING vote").bind(id)
    ]);
    return json({ ok: true, vote: updated.results[0]?.vote });
}

// ---------------------------------------------------------------- Routeur

const routes = {
    "GET /api/me": me,
    "POST /api/signup": signup,
    "POST /api/login": login,
    "POST /api/logout": logout,
    "POST /api/password/forgot": forgotPassword,
    "GET /api/password/check": checkReset,
    "POST /api/password/reset": resetPassword,
    "POST /api/simulate": runSimulation,
    "POST /api/layouts": saveLayout,
    "GET /api/leaderboard": leaderboard,
    "POST /api/vote": vote
};

// Anciennes URL PHP -> nouvelles pages
const legacyRedirects = {
    "/index.php": "/",
    "/build.php": "/build",
    "/visualisation.php": "/visualisation",
    "/leaderboard.php": "/leaderboard",
    "/forgotpwd.php": "/forgotpwd"
};

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (legacyRedirects[url.pathname]) {
            return Response.redirect(new URL(legacyRedirects[url.pathname] + url.search, url).toString(), 301);
        }

        if (!url.pathname.startsWith("/api/")) {
            // Fichier statique inexistant
            return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
        }

        try {
            const layoutMatch = url.pathname.match(/^\/api\/layouts\/(\d+)$/);
            if (layoutMatch && request.method === "GET") return await getLayout(env, parseInt(layoutMatch[1], 10));

            const handler = routes[`${request.method} ${url.pathname}`];
            if (!handler) return json({ error: "Route introuvable." }, 404);
            return await handler(request, env);
        } catch (err) {
            if (err instanceof HttpError) return json({ error: err.message }, err.status);
            console.error(err);
            return json({ error: "Erreur interne du serveur." }, 500);
        }
    }
};
