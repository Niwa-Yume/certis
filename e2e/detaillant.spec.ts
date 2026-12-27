import { randomUUID } from 'node:crypto';
import { type Browser, type Page, expect, test } from '@playwright/test';
import { houseAccount } from './accounts';

// Le parcours d'un détaillant (ADR-0029) : la maison lui ouvre un accès et lui confie deux montres d'une même
// référence ; il retrouve la bonne par son numéro gravé, la remet à un client sans compte, et n'en garde rien.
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

async function session(browser: Browser, baseURL: string, viewport: { width: number; height: number }, token?: string) {
    const page = await (await browser.newContext({ baseURL, viewport, locale: 'fr-CH' })).newPage();
    if (token) {
        await page.goto('/');
        await page.evaluate((t) => localStorage.setItem('certis_access_token', t), token);
    }
    return page;
}

/** Le lien affiché sous un QR : sur ordinateur, on ne scanne pas son propre écran. */
const linkShown = async (page: Page, route: string) => {
    const url = new URL((await page.getByText(new RegExp(`/${route}\\?`)).last().textContent())!.trim());
    return url.pathname + url.search;
};

test('un détaillant remet la pièce que la maison lui confie', async ({ browser, baseURL, viewport }) => {
    const size = viewport!;
    const [entry] = await call<Record<string, unknown>[]>('GET', '/catalog');
    // Une maison à part : son stock ne contient que les pièces de ce test.
    const brand = `Maison ${randomUUID().slice(0, 6)}`;
    const house = await houseAccount(brand);
    const { source, photo, story, ...piece } = entry as { source: unknown; story: unknown; photo: object };
    void source; void story;
    const serials = [0, 1].map(() => `E2E-${randomUUID().slice(0, 8)}`);
    const ids: string[] = [];
    for (const serial of serials) ids.push((await call<{ id: string }>('POST', '/assets', { ...piece, ...photo, brand, serial }, house.token)).id);

    // La maison ouvre l'accès : un nom, une adresse, un lien à transmettre.
    const atHouse = await session(browser, baseURL!, size, house.token);
    await atHouse.goto('/dashboard');
    await atHouse.getByRole('button', { name: 'Ajouter un détaillant' }).click();
    await atHouse.getByLabel('Nom de la boutique').fill('Boutique du Lac');
    await atHouse.getByLabel('E-mail de la boutique').fill(`boutique.${randomUUID()}@certis.local`);
    await atHouse.getByRole('button', { name: 'Créer le lien d’accès' }).click();
    await expect(atHouse.getByText('Accès pas encore ouvert')).toBeVisible();
    const access = await linkShown(atHouse, 'retailer');

    // La boutique choisit son mot de passe, garde son code de secours, et ne voit encore rien.
    const shop = await session(browser, baseURL!, size);
    await shop.goto(access);
    await shop.getByLabel('Choisissez un mot de passe').fill(randomUUID());
    await shop.getByRole('button', { name: 'Ouvrir l’accès' }).click();
    await shop.getByRole('button', { name: 'Je l’ai noté' }).click();
    await expect(shop.getByText('Aucune pièce confiée')).toBeVisible();

    // La maison lui confie les deux montres.
    await atHouse.goto('/dashboard');
    await atHouse.getByRole('button', { name: 'Choisir les pièces confiées' }).click();
    for (const box of await atHouse.getByRole('switch').all()) await box.click();
    await atHouse.getByRole('button', { name: 'Enregistrer', exact: true }).first().click();
    await expect(atHouse.getByText('2 pièces confiées')).toBeVisible();
    await expect(atHouse.getByText('Confiée à Boutique du Lac')).toHaveCount(2);

    // Deux montres de la même référence : le numéro gravé ouvre la bonne fiche.
    await shop.goto('/dashboard');
    await expect(shop.getByText('2 pièces à remettre')).toBeVisible();
    await shop.getByLabel('Numéro gravé sur la montre').fill(serials[1].toLowerCase());
    await shop.getByRole('button', { name: 'Trouver sa fiche' }).click();
    await expect(shop).toHaveURL(new RegExp(`/watch/${ids[1]}`));
    // Elle n'est pas à lui : ni cession, ni partage, ni déclaration de vol.
    await expect(shop.getByText('À remettre', { exact: true }).last()).toBeVisible();
    await expect(shop.getByRole('button', { name: 'Céder la pièce' })).toHaveCount(0);
    await expect(shop.getByText('Partager', { exact: true })).toHaveCount(0);

    // La remise, à un client sans compte. La boutique voit la réponse arriver sur son écran.
    await shop.getByRole('button', { name: 'Remettre la pièce' }).click();
    const handover = await linkShown(shop, 'claim');
    const client = await session(browser, baseURL!, size);
    await client.goto(handover);
    await expect(client.getByText(`Boutique du Lac, détaillant ${brand}, vous la remet.`, { exact: false })).toBeVisible();
    await client.getByLabel('E-mail', { exact: true }).fill(`client.${randomUUID()}@certis.local`);
    await client.getByLabel('Choisissez un mot de passe').fill(randomUUID());
    await client.getByRole('button', { name: 'Créer mon compte et accepter' }).click();
    await expect(client.getByText('Votre passeport est actif')).toBeVisible();
    await expect(shop.getByText('La pièce est remise')).toBeVisible();
    await expect(shop.getByRole('button', { name: 'Présenter pour vérification' })).toHaveCount(0);

    // Il lui reste l'autre montre ; la maison lit la remise, sans lire le client.
    await shop.getByRole('button', { name: 'Pièces confiées' }).last().click();
    await expect(shop.getByText('1 pièce à remettre')).toBeVisible();
    await atHouse.goto('/dashboard');
    await expect(atHouse.getByText('1 pièce confiée')).toBeVisible();
    await expect(atHouse.getByText(/^1 pièce remise, le /)).toBeVisible();
    await expect(atHouse.getByText(/client\./)).toHaveCount(0);

    // L'accès retiré vaut tout de suite : la boutique n'a plus rien.
    await atHouse.getByRole('link', { name: 'Retirer l’accès' }).click();
    await atHouse.getByRole('button', { name: 'Retirer l’accès' }).click();
    await expect(atHouse.getByText('Boutique du Lac')).toHaveCount(0);
    expect(await call<unknown[]>('GET', '/entrusted', undefined, await shop.evaluate(() => localStorage.getItem('certis_access_token')!))).toEqual([]);
});
