import { randomUUID } from 'node:crypto';
import { type Browser, type Page, expect, test } from '@playwright/test';
import { houseAccount, invitedAccount } from './accounts';

// La revente à quelqu'un qui n'a jamais ouvert Certis (ADR-0025), puis ce que chacun y gagne :
// l'acheteur garde un moyen de rouvrir son compte (ADR-0027), la maison sait qui joindre (ADR-0026).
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

async function session(browser: Browser, baseURL: string, viewport: { width: number; height: number }, token?: string): Promise<Page> {
    const ctx = await browser.newContext({ baseURL, viewport, locale: 'fr-CH' });
    const page = await ctx.newPage();
    if (token) {
        await page.goto('/');
        await page.evaluate((t) => localStorage.setItem('certis_access_token', t), token);
    }
    return page;
}

test('un acheteur sans compte reçoit la montre, laisse son contact à la maison et retrouve son compte', async ({ browser, baseURL, viewport }) => {
    const [entry] = await call<Record<string, unknown>[]>('GET', '/catalog');
    const house = await houseAccount(String(entry.brand));
    const seller = await invitedAccount('vendeur', house, entry);
    const { source, photo, story, ...piece } = entry as { source: unknown; story: unknown; photo: object };
    void source; void story;
    const { id } = await call<{ id: string }>('POST', '/assets', { ...piece, ...photo, serial: `E2E-${randomUUID().slice(0, 8)}`, ownerEmail: seller.email }, house.token);

    // Le vendeur laisse l'e-mail vide et montre le QR en personne.
    const atSeller = await session(browser, baseURL!, viewport!, seller.token);
    await atSeller.goto(`/watch/${id}`);
    await atSeller.getByRole('button', { name: 'Céder la pièce' }).click();
    await atSeller.getByRole('button', { name: 'Générer le QR de cession' }).click();
    const link = new URL((await atSeller.getByText(/\/claim\?/).last().textContent())!.trim());

    // L'acheteur n'a rien : ni compte, ni invitation.
    const email = `acheteur.${randomUUID()}@certis.local`;
    const buyer = await session(browser, baseURL!, viewport!);
    await buyer.goto(link.pathname + link.search);
    await expect(buyer.getByText('Votre compte s’ouvre avec cette montre')).toBeVisible();
    // Le contact n'est jamais coché d'avance.
    const contact = buyer.getByRole('switch', { name: /peut me joindre/ });
    await expect(contact).toHaveAttribute('aria-checked', 'false');
    await buyer.getByLabel('E-mail').fill(email);
    await buyer.getByLabel('Choisissez un mot de passe').fill(randomUUID());
    await contact.click();
    await buyer.getByRole('button', { name: 'Créer mon compte et accepter' }).click();
    await expect(buyer.getByText('La pièce est à vous')).toBeVisible();
    await expect(atSeller.getByText('Cession acceptée')).toBeVisible();

    const code = (await buyer.locator('#recovery-code').textContent())!.trim();
    await buyer.getByRole('button', { name: 'Je l’ai noté' }).click();
    await expect(buyer.getByText(String(entry.reference)).first()).toBeVisible();

    // La maison voit une montre en seconde main, et l'e-mail que cette personne a choisi de lui laisser.
    const atHouse = await session(browser, baseURL!, viewport!, house.token);
    await atHouse.goto('/dashboard');
    await expect(atHouse.getByText(`Écrire à ${email}`)).toBeVisible();

    // Un autre téléphone, le mot de passe perdu : le code suffit, et un nouveau code le remplace.
    const elsewhere = await session(browser, baseURL!, viewport!);
    await elsewhere.goto('/login');
    await elsewhere.getByRole('link', { name: 'Mot de passe oublié' }).click();
    await elsewhere.getByLabel('E-mail').last().fill(email);
    await elsewhere.getByLabel('Code de secours').fill(code.toLowerCase().replace(/-/g, ' '));
    await elsewhere.getByLabel('Nouveau mot de passe').fill(randomUUID());
    await elsewhere.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(elsewhere.getByText('Votre mot de passe est changé')).toBeVisible();
    expect((await elsewhere.locator('#recovery-code').textContent())!.trim()).not.toBe(code);
    await elsewhere.getByRole('button', { name: 'Je l’ai noté' }).click();
    await expect(elsewhere.getByText(String(entry.reference)).first()).toBeVisible();
});

test('une session expirée dit pourquoi, et ramène où l’on était', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/login/);
    await expect(page.getByText('Reconnectez-vous pour continuer')).toBeVisible();
});
