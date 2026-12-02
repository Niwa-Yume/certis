// La vidéo du README : le parcours des écrans 1 à 7 (DEMO.md), filmé dans Chrome, avec cartons et sous-titres.
// Même enchaînement que e2e/demo.spec.ts, ralenti pour être regardé. Trois rôles dans une seule fenêtre filmée :
// on change simplement de session (jeton) entre la maison, le client et l'acheteur.
//
// Prérequis : `npm run dev` (WEB_URL si le port n'est pas 8090), `cd e2e && npm ci && npx playwright install chromium ffmpeg`.
//   node docs/demo/record.mjs
// Puis les commandes ffmpeg en fin de fichier.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = fileURLToPath(new URL('.', import.meta.url));
const { chromium } = createRequire(`${ROOT}e2e/`)('@playwright/test');
const API = process.env.API_URL ?? 'http://localhost:3001';
const WEB = process.env.WEB_URL ?? 'http://localhost:8090';
const SIZE = { width: 1280, height: 800 };

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} : ${res.status} ${await res.text()}`);
  return res.json();
}

// Hors caméra : la maison (compte émetteur, comme e2e/accounts.ts), une pièce en stock, et l'acheteur.
const [entry] = await call('GET', '/catalog');
const { source, photo, story, ...piece } = entry;
const houseEmail = `maison.${randomUUID()}@certis.local`;
const housePassword = randomUUID();
execFileSync('npm', ['--prefix', 'backend', 'run', '-s', 'issuer:grant', '--', houseEmail, entry.brand, 'Claire Vasseur', 'Conseillère horlogère'], {
  cwd: ROOT, stdio: 'ignore', env: { ...process.env, ISSUER_PASSWORD: housePassword },
});
const house = (await call('POST', '/auth/login', { email: houseEmail, password: housePassword })).accessToken;
const stock = () => call('POST', '/assets', { ...piece, ...photo, serial: `DEMO-${randomUUID().slice(0, 8)}` }, house);
const { id } = await stock();
const buyerEmail = `acheteur.${randomUUID().slice(0, 6)}@certis.local`;
const other = await stock();
const { token: buyerInvite } = await call('POST', `/assets/${other.id}/invitations`, { email: buyerEmail }, house);
const buyer = (await call('POST', `/invitations/${buyerInvite}/accept`, { password: randomUUID() })).accessToken;
const clientEmail = `client.${randomUUID().slice(0, 6)}@exemple.ch`;
let client;

const browser = await chromium.launch({ channel: 'chromium' });
const context = await browser.newContext({ viewport: SIZE, locale: 'fr-CH', recordVideo: { dir: OUT, size: SIZE } });
const page = await context.newPage();
const pause = (ms) => page.waitForTimeout(ms);

// Habillage incrusté dans la page filmée, pas dans l'application : carton plein écran, rôle, sous-titre.
const STYLE = `
  #demo-card{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
    background:#0B1430;color:#F4F1EA;text-align:center;transition:opacity .6s ease;font-family:Geist_400Regular,system-ui,sans-serif}
  #demo-card .k{font:500 14px/1 Geist_500Medium,system-ui;letter-spacing:.32em;text-transform:uppercase;color:#C9B27C}
  #demo-card .t{font:400 64px/1.1 Brygada1918_400Regular,Georgia,serif;max-width:980px}
  #demo-card .s{font:400 21px/1.5 Geist_400Regular,system-ui;max-width:760px;opacity:.82}
  #demo-role{position:fixed;top:18px;right:18px;z-index:99998;padding:8px 14px;border-radius:999px;background:#0B1430;color:#F4F1EA;
    font:500 13px/1 Geist_500Medium,system-ui;letter-spacing:.14em;text-transform:uppercase;box-shadow:0 6px 20px rgba(0,0,0,.25)}
  #demo-cap{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99998;max-width:820px;padding:14px 22px;border-radius:12px;
    background:rgba(11,20,48,.94);color:#F4F1EA;font:400 19px/1.45 Geist_400Regular,system-ui;text-align:center;box-shadow:0 12px 36px rgba(0,0,0,.35);transition:opacity .3s}
  #demo-cap:empty{opacity:0}`;
let overlay = { role: '', cap: '' };
async function paint() {
  await page.evaluate(({ css, role, cap }) => {
    if (!document.getElementById('demo-style')) {
      const s = Object.assign(document.createElement('style'), { id: 'demo-style', textContent: css });
      const r = Object.assign(document.createElement('div'), { id: 'demo-role' });
      const c = Object.assign(document.createElement('div'), { id: 'demo-cap' });
      document.head.append(s); document.body.append(r, c);
    }
    document.getElementById('demo-role').textContent = role;
    document.getElementById('demo-role').style.display = role ? '' : 'none';
    document.getElementById('demo-cap').textContent = cap;
  }, { css: STYLE, ...overlay });
}
const caption = async (cap) => { overlay.cap = cap; await paint(); };
async function card(kicker, title, sub, ms = 3200) {
  await page.evaluate(({ kicker, title, sub }) => {
    const el = Object.assign(document.createElement('div'), { id: 'demo-card' });
    el.innerHTML = `<div class="k"></div><div class="t"></div><div class="s"></div>`;
    [kicker, title, sub].forEach((t, i) => { el.children[i].textContent = t; });
    document.getElementById('demo-card')?.remove();
    document.body.append(el);
  }, { kicker, title, sub });
  await pause(ms);
}
const uncard = async () => {
  await page.evaluate(() => { const el = document.getElementById('demo-card'); if (el) el.style.opacity = '0'; });
  await pause(600);
  await page.evaluate(() => document.getElementById('demo-card')?.remove());
};
/** Ouvre une route sous l'identité d'un rôle (null : visiteur sans compte). */
async function as(role, token, path) {
  await page.goto(WEB);
  await page.evaluate((t) => (t ? localStorage.setItem('certis_access_token', t) : localStorage.removeItem('certis_access_token')), token);
  await page.goto(WEB + path, { waitUntil: 'networkidle' });
  overlay = { role, cap: '' };
  await paint();
}
const type = (locator, text) => locator.pressSequentially(text, { delay: 45 });
const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.hover(); await pause(350); await locator.click(); };
async function scroll(px, steps = 12) { for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, px / steps); await pause(60); } }
const linkShown = async (route) => {
  const text = (await page.getByText(new RegExp(`/${route}\\?`)).last().textContent()).trim();
  return new URL(text).pathname + new URL(text).search;
};

// 0 · Ouverture
await page.goto(WEB, { waitUntil: 'networkidle' });
await card('Certis', 'Le passeport numérique d’une montre', 'Une seule pièce, de la remise en boutique à la revente. Trois personnes : la maison, son client, un acheteur.', 4500);

// 1 · Invitation
await as('La maison', house, `/watch/${id}`);
await card('Écran 1', 'Invitation', 'La maison vient de vendre cette montre et invite son client.', 2600);
await uncard();
await caption('La pièce est en stock, signée par la maison. On invite le client par son e-mail.');
await pause(2200);
await page.mouse.move(640, 400);
await type(page.getByLabel('E-mail du client'), clientEmail);
await click(page.getByRole('button', { name: 'Inviter le client' }));
await caption('Un QR à scanner en boutique : le client n’a rien à saisir, ni numéro de série, ni clé.');
await pause(3500);
const invitation = await linkShown('invite');

await as('Le client', null, invitation);
await caption('Le client voit sa montre et la personne qui l’a préparée. Un mot de passe, un bouton.');
await pause(3500);
await type(page.getByLabel('Choisissez un mot de passe'), 'Montre-2026-demo');
await click(page.getByRole('button', { name: 'Créer mon compte' }));
await page.waitForURL(/dashboard/);
client = await page.evaluate(() => localStorage.getItem('certis_access_token'));
await paint();
await caption('La pièce l’attend déjà dans sa collection, marquée « Attendue ».');
await pause(3500);

// 2 · Remise
await as('La maison', house, `/watch/${id}`);
await card('Écran 2', 'Remise', 'Le passeport devient actif devant le client.', 2400);
await uncard();
await type(page.getByLabel('E-mail du client'), clientEmail);
await click(page.getByRole('button', { name: 'Remettre la pièce' }));
await caption('La maison génère un QR de remise, réservé à ce client.');
await pause(3000);
const handover = await linkShown('claim');
await as('Le client', client, handover);
await caption('Le client accepte la pièce…');
await pause(2200);
await click(page.getByRole('button', { name: 'Accepter la pièce' }));
await page.getByText('Passeport actif', { exact: true }).waitFor();
await caption('… et le passeport s’active, en une seconde. Le seul geste animé de l’application.');
await pause(4500);

// 3 · Collection
await click(page.getByRole('button', { name: 'Voir ma collection' }));
await page.waitForURL(/dashboard/);
await paint();
await card('Écran 3', 'Collection', 'Chaque pièce en grand, avec son statut en un mot.', 2400);
await uncard();
await caption('La montre, son nom, son statut : « Active ».');
await pause(3500);

// 4 · Fiche de vie
await card('Écran 4', 'Fiche de vie', 'Qui l’a émise, son histoire, la prochaine révision. Les preuves, repliées.', 2600);
await uncard();
await click(page.getByRole('link').filter({ hasText: String(entry.reference) }).first());
await page.getByRole('heading', { name: 'Son histoire' }).waitFor();
await paint();
await caption('Un visage : la personne de la maison qui a émis le passeport.');
await pause(3500);
await caption('L’histoire de la pièce, en phrases. La cryptographie reste dans « Preuves ».');
await scroll(700);
await pause(3500);
await scroll(700);
await pause(2500);

// 5 · Révision
await card('Écran 5', 'Révision', 'Le propriétaire la demande, la maison la reçoit puis la rend.', 2400);
await uncard();
await click(page.getByRole('button', { name: 'Demander une révision' }));
await page.getByText('Demande envoyée').waitFor();
await caption('Demande envoyée. Chaque étape dit ce qui se passe et quand.');
await pause(3000);
await as('La maison', house, '/dashboard');
await caption('À l’atelier, la maison reçoit la pièce…');
await pause(2500);
await click(page.getByRole('button', { name: 'Recevoir en atelier' }).first());
await pause(1200);
await type(page.getByLabel('Ce qui a été fait').first(), 'Révision complète, étanchéité contrôlée');
await caption('… puis la rend, avec une note.');
await click(page.getByRole('button', { name: 'Rendre la pièce' }).first());
await pause(2500);
await as('Le client', client, `/watch/${id}`);
await page.getByText('Révision par la maison').first().scrollIntoViewIfNeeded();
await caption('La révision entre dans l’histoire, signée par la maison.');
await pause(4000);

// 6 · Partage
await card('Écran 6', 'Partage', 'Rien n’est public sans le propriétaire.', 2400);
await uncard();
await click(page.getByRole('button', { name: 'Créer le lien' }));
await caption('Un lien de 24 heures, sans l’histoire. Il peut l’arrêter à tout moment.');
await pause(3500);
const shared = await linkShown('share');
await as('Un visiteur', null, shared);
await page.getByText('Passeport vérifié', { exact: true }).waitFor();
await caption('Le visiteur, sans compte, ne voit que ce qui lui est montré : « Passeport vérifié ».');
await pause(4500);

// 7 · Vérification et cession
await card('Écran 7', 'Vérification et cession', 'Un acheteur vérifie, puis la pièce change de main.', 2600);
await as('Le client', client, `/watch/${id}`);
await click(page.getByRole('button', { name: 'Présenter pour vérification' }));
await caption('Le client présente un QR : 60 secondes, usage unique.');
await pause(3000);
const check = await linkShown('verify');
await as('L’acheteur', buyer, check);
await page.getByText('Passeport vérifié', { exact: true }).waitFor();
await caption(`Une réponse claire en trois secondes : passeport vérifié, émis par ${entry.brand}.`);
await pause(4500);
await as('Le client', client, `/watch/${id}`);
await click(page.getByRole('button', { name: 'Céder la pièce' }));
await type(page.getByLabel('E-mail du destinataire (recommandé)'), buyerEmail);
await click(page.getByRole('button', { name: 'Générer le QR de cession' }));
await caption('La cession est guidée, réservée à l’acheteur.');
await pause(3000);
const sale = await linkShown('claim');
await as('L’acheteur', buyer, sale);
await click(page.getByRole('button', { name: 'Accepter la pièce' }));
await page.getByText('La pièce est à vous').waitFor();
await caption('La pièce est à lui, avec toute son histoire.');
await pause(4000);
await click(page.getByRole('button', { name: 'Voir ma collection' }));
await page.waitForURL(/dashboard/);
await paint();
await pause(2500);

// Fin
await card('Certis', 'La maison reste présente, du premier jour à la revente.', 'Et tout se vérifie sans Certis : un outil libre refait la preuve avec la seule clé publique de la maison.', 5500);

await context.close();
await browser.close();
renameSync(await page.video().path(), `${OUT}certis-demo.webm`);
console.log(`Vidéo : ${OUT}certis-demo.webm`);

// Pour le README (ffmpeg), depuis docs/demo :
//   ffmpeg -y -i certis-demo.webm -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart certis-demo.mp4
//   ffmpeg -y -i certis-demo.webm -vf "setpts=PTS/6,fps=6,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle" certis-demo.gif
//   rm certis-demo.webm
