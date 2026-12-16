/////////////////////////////////////////////////////////////////////////////
//  Nom fichier: api.js                                                    //
//  Description: Appels à l'API du Worker Cloudflare (remplace Ajax*.php)  //
/////////////////////////////////////////////////////////////////////////////
const MAApi = {
    async request(path, { method = "GET", body } = {}) {
        const response = await fetch(path, {
            method,
            credentials: "same-origin",
            headers: body !== undefined ? { "content-type": "application/json" } : {},
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
        let data = null;
        try {
            data = await response.json();
        } catch (e) {
            data = null;
        }
        if (!response.ok) {
            const error = new Error((data && data.error) || `Erreur ${response.status}`);
            error.status = response.status;
            throw error;
        }
        return data;
    },

    // Retourne { user: {id, username} | null, database: bool } (jamais d'exception)
    async me() {
        try {
            return await MAApi.request("/api/me");
        } catch (e) {
            return { user: null, database: false };
        }
    },

    async logout() {
        try {
            await MAApi.request("/api/logout", { method: "POST" });
        } catch (e) { /* ignoré */ }
        localStorage.removeItem("username");
    }
};
