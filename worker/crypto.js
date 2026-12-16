// Hachage des mots de passe (PBKDF2-SHA256 via WebCrypto) et jetons aléatoires.
const ITERATIONS = 100000; // maximum supporté par les Workers
const encoder = new TextEncoder();

function toHex(buffer) {
    return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
}

async function derive(password, salt, iterations) {
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, ITERATIONS);
    return `pbkdf2$${ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

export async function verifyPassword(password, stored) {
    if (typeof stored !== "string") return false;
    const [scheme, iter, saltHex, hashHex] = stored.split("$");
    if (scheme !== "pbkdf2" || !iter || !saltHex || !hashHex) return false;
    const hash = new Uint8Array(await derive(password, fromHex(saltHex), parseInt(iter, 10)));
    const expected = fromHex(hashHex);
    if (hash.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= hash[i] ^ expected[i];
    return diff === 0;
}

export function randomToken(bytes = 32) {
    return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
