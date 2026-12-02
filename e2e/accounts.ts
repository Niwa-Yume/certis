import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

// Pas d'inscription ouverte (ADR-0020) : les comptes des tests naissent comme en vrai, d'une invitation.
const API = process.env.API_URL ?? 'http://localhost:3001';

async function call<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    const res = await fetch(API + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`${method} ${path} : ${res.status} ${await res.text()}`);
    return res.json() as Promise<T>;
}

export type Account = { email: string; token: string };

// Une connexion par maison et par visage : /auth/login est limité à 10 par minute. La clé inclut
// le visage, sinon un test sans visage (client-path) servait sa maison à la démo, qui en attend un.
const houseCache = new Map<string, Promise<Account>>();

/** La maison : son compte est créé par issuer:grant, avec ISSUER_PASSWORD (ADR-0020). */
export function houseAccount(brand: string, face: string[] = []) {
    const key = [brand, ...face].join('|');
    if (!houseCache.has(key)) houseCache.set(key, makeHouse(brand, face));
    return houseCache.get(key)!;
}

async function makeHouse(brand: string, face: string[]): Promise<Account> {
    const email = `maison.${randomUUID()}@certis.local`;
    const password = randomUUID();
    execFileSync('npm', ['--prefix', '../backend', 'run', '-s', 'issuer:grant', '--', email, brand, ...face], {
        stdio: 'ignore',
        env: { ...process.env, ISSUER_PASSWORD: password },
    });
    const { accessToken } = await call<{ accessToken: string }>('POST', '/auth/login', { email, password });
    return { email, token: accessToken };
}

/** Un client naît d'une invitation : la maison invite son e-mail sur une pièce de son stock, puis il accepte. */
export async function invitedAccount(who: string, house: Account, entry: Record<string, unknown>): Promise<Account> {
    const email = `${who}.${randomUUID()}@certis.local`;
    const { source, photo, story, ...piece } = entry as { source: unknown; story: unknown; photo: object };
    void source; void story;
    const { id } = await call<{ id: string }>('POST', '/assets', { ...piece, ...photo, serial: `E2E-${randomUUID().slice(0, 8)}` }, house.token);
    const { token } = await call<{ token: string }>('POST', `/assets/${id}/invitations`, { email }, house.token);
    const { accessToken } = await call<{ accessToken: string }>('POST', `/invitations/${token}/accept`, { password: randomUUID() });
    return { email, token: accessToken };
}
