// La vidéo du README : le parcours des écrans 1 à 7 (DEMO.md), filmé dans Chromium, avec cartons et sous-titres.
// Même enchaînement que e2e/demo.spec.ts, au rythme d'une présentation : chaque sous-titre reste le temps
// d'être lu, chaque clic est précédé d'un curseur visible, et les changements de personne passent par un fondu.
// Trois rôles dans une seule fenêtre filmée : on change de session (jeton) entre la maison, le client et l'acheteur.
//
// Prérequis : `npm run dev` (WEB_URL si le port n'est pas 8090), `cd e2e && npm ci && npx playwright install chromium ffmpeg`.
//   node docs/demo/record.mjs
// Puis les commandes ffmpeg en fin de fichier (les repères du GIF sont affichés à la fin de l'enregistrement).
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
// Bandeau du bas, réservé au rôle et au sous-titre : ils ne couvrent jamais l'application.
const BAND = 96;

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

// Habillage incrusté dans la page filmée, pas dans l'application. Il est posé dès le premier octet de chaque
// page (init script) : après une navigation, le rideau est déjà là, et rien d'intermédiaire n'est filmé.
const CSS = `
  html,body{background:#0B1430!important}
  #root{position:fixed!important;top:0;left:0;right:0;bottom:${BAND}px;height:auto!important;overflow:hidden}
  #demo-band{position:fixed;left:0;right:0;bottom:0;height:${BAND}px;z-index:99990;display:flex;align-items:center;gap:22px;
    padding:0 32px;background:#0B1430;border-top:1px solid rgba(201,178,124,.35);box-sizing:border-box}
  #demo-role{flex:none;font:500 12px/1 Geist_500Medium,system-ui;letter-spacing:.22em;text-transform:uppercase;color:#C9B27C;min-width:120px}
  #demo-cap{flex:1;font:400 20px/1.4 Geist_400Regular,system-ui;color:#F4F1EA;transition:opacity .35s ease}
  #demo-curtain,#demo-card{position:fixed;inset:0;z-index:99995;display:flex;flex-direction:column;align-items:center;justify-content:center;
    gap:18px;background:#0B1430;color:#F4F1EA;text-align:center;transition:opacity .5s ease;font-family:Geist_400Regular,system-ui,sans-serif}
  #demo-curtain{z-index:99994}
  #demo-curtain .k,#demo-card .k{font:500 14px/1 Geist_500Medium,system-ui;letter-spacing:.32em;text-transform:uppercase;color:#C9B27C}
  #demo-card .t{font:400 64px/1.1 Brygada1918_400Regular,Georgia,serif;max-width:980px}
  #demo-card .s{font:400 21px/1.5 Geist_400Regular,system-ui;max-width:760px;opacity:.82}
  #demo-cursor{position:fixed;z-index:99993;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;pointer-events:none;
    background:rgba(244,241,234,.9);border:2px solid #0B1430;box-shadow:0 2px 10px rgba(0,0,0,.35);
    transition:left .7s cubic-bezier(.2,.7,.2,1),top .7s cubic-bezier(.2,.7,.2,1),transform .15s ease}
  #demo-cursor.down{transform:scale(.7)}`;

function overlay(state) {
  const make = (id, parent) => {
    let el = document.getElementById(id);
    if (!el) { el = Object.assign(document.createElement('div'), { id }); parent.append(el); }
    return el;
  };
  const html = document.documentElement;
  if (!document.getElementById('demo-style')) html.append(Object.assign(document.createElement('style'), { id: 'demo-style', textContent: state.css }));
  const band = make('demo-band', html);
  const role = make('demo-role', band);
  const cap = make('demo-cap', band);
  role.textContent = state.role;
  cap.textContent = state.cap;
  const curtain = make('demo-curtain', html);
  curtain.innerHTML = '<div class="k"></div>';
  curtain.firstChild.textContent = state.role;
  curtain.style.opacity = state.curtain ? '1' : '0';
  curtain.style.pointerEvents = state.curtain ? 'auto' : 'none';
  const cursor = make('demo-cursor', html);
  cursor.style.left = `${state.x}px`;
  cursor.style.top = `${state.y}px`;
  sessionStorage.setItem('demo-overlay', JSON.stringify(state));
}

const browser = await chromium.launch({ channel: 'chromium' });
const context = await browser.newContext({ viewport: SIZE, locale: 'fr-CH', recordVideo: { dir: OUT, size: SIZE } });
await context.addInitScript(`(${overlay})(JSON.parse(sessionStorage.getItem('demo-overlay') || 'null') || { css: ${JSON.stringify(CSS)}, role: '', cap: '', curtain: true, x: 640, y: 360 });`);
const page = await context.newPage();
const t0 = Date.now();
const marks = {};
const mark = (name) => { marks[name] = Math.round((Date.now() - t0) / 100) / 10; };
const pause = (ms) => page.waitForTimeout(ms);

let state = { css: CSS, role: '', cap: '', curtain: true, x: 640, y: 360 };
const apply = (patch) => { state = { ...state, ...patch }; return page.evaluate(overlay, state); };

/** Un sous-titre, tenu le temps d'être lu (environ 15 caractères par seconde, 3,5 s au moins). */
async function say(cap, { hold = true } = {}) {
  await apply({ cap });
  if (hold) await pause(Math.max(3500, 1500 + cap.length * 65));
}

async function card(kicker, title, sub, ms = 4500) {
  await apply({ cap: '' });
  await page.evaluate(({ kicker, title, sub }) => {
    const el = Object.assign(document.createElement('div'), { id: 'demo-card' });
    el.innerHTML = '<div class="k"></div><div class="t"></div><div class="s"></div>';
    [kicker, title, sub].forEach((t, i) => { el.children[i].textContent = t; });
    document.getElementById('demo-card')?.remove();
    document.documentElement.append(el);
  }, { kicker, title, sub });
  await pause(ms);
}
async function uncard() {
  await page.evaluate(() => { const el = document.getElementById('demo-card'); if (el) el.style.opacity = '0'; });
  await pause(600);
  await page.evaluate(() => document.getElementById('demo-card')?.remove());
}

/** Attend que l'écran soit prêt : réseau calme, plus d'écran « Un instant », images posées. */
async function settle() {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.getByText('Un instant', { exact: true }).waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
  await pause(700);
}

/** Change de personne derrière un rideau : on ne filme ni l'accueil, ni une page blanche, ni un chargement. */
async function as(role, token, path) {
  await apply({ curtain: true, role, cap: '' });
  await pause(900);
  await page.evaluate((t) => (t ? localStorage.setItem('certis_access_token', t) : localStorage.removeItem('certis_access_token')), token);
  await page.goto(WEB + path);
  await settle();
  await apply({ curtain: false });
  await pause(800);
}

/** Le curseur glisse vers la cible, marque l'appui, puis clique. */
async function click(locator) {
  await locator.scrollIntoViewIfNeeded();
  await pause(300);
  const box = await locator.boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await apply({ x, y });
  await page.mouse.move(x, y, { steps: 12 });
  await pause(900);
  await page.evaluate(() => document.getElementById('demo-cursor')?.classList.add('down'));
  await pause(160);
  await locator.click();
  await page.evaluate(() => document.getElementById('demo-cursor')?.classList.remove('down'));
  await pause(500);
}
async function type(locator, text) {
  await click(locator);
  await locator.pressSequentially(text, { delay: 75 });
  await pause(600);
}
async function scroll(px, steps = 24) {
  await page.mouse.move(state.x, state.y);
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, px / steps); await pause(40); }
  await pause(500);
}
const linkShown = async (route) => {
  const text = (await page.getByText(new RegExp(`/${route}\\?`)).last().textContent()).trim();
  return new URL(text).pathname + new URL(text).search;
};

// 0 · Ouverture
await page.goto(WEB);
await settle();
await card('Certis', 'Le passeport numérique d’une montre', 'Une seule pièce, de la remise en boutique à la revente. Trois personnes : la maison, son client, un acheteur.', 6000);

// 1 · Invitation
await card('Écran 1', 'Invitation', 'La maison vient de vendre cette montre et invite son client.');
await as('La maison', house, `/watch/${id}`);
await uncard();
await say('La pièce est en stock, signée par la maison. On invite le client par son e-mail.');
await type(page.getByLabel('E-mail du client'), clientEmail);
await click(page.getByRole('button', { name: 'Inviter le client' }));
await say('Un QR à scanner en boutique : le client n’a rien à saisir, ni numéro de série, ni clé.');
const invitation = await linkShown('invite');

await as('Le client', null, invitation);
await say('Le client voit sa montre et la personne qui l’a préparée.');
await say('Un mot de passe, un bouton.', { hold: false });
await type(page.getByLabel('Choisissez un mot de passe'), 'Montre-2026-demo');
await click(page.getByRole('button', { name: 'Créer mon compte' }));
await apply({ cap: '' });
await page.waitForURL(/dashboard/);
await settle();
client = await page.evaluate(() => localStorage.getItem('certis_access_token'));
await say('La pièce l’attend déjà dans sa collection, marquée « Attendue ».');

// 2 · Remise
await card('Écran 2', 'Remise', 'Le passeport devient actif devant le client.');
await as('La maison', house, `/watch/${id}`);
await uncard();
await type(page.getByLabel('E-mail du client'), clientEmail);
await click(page.getByRole('button', { name: 'Remettre la pièce' }));
await say('La maison génère un QR de remise, réservé à ce client.');
const handover = await linkShown('claim');
await as('Le client', client, handover);
await say('Le client accepte la pièce…', { hold: false });
await pause(1500);
await apply({ cap: '' });
await click(page.getByRole('button', { name: 'Accepter la pièce' }));
mark('activation');
await page.getByText('Passeport actif', { exact: true }).waitFor();
await say('… et le passeport s’active devant lui, en une seconde.');
await pause(1500);

// 3 · Collection
await card('Écran 3', 'Collection', 'Chaque pièce en grand, avec son statut en un mot.');
await page.evaluate(() => document.getElementById('demo-card')?.remove());
await as('Le client', client, '/dashboard');
await say('La montre, son nom, son statut : « Active ».');
mark('collection');

// 4 · Fiche de vie
await card('Écran 4', 'Fiche de vie', 'Qui l’a émise, son histoire, la prochaine révision. Les preuves, repliées.');
await uncard();
await click(page.getByRole('link').filter({ hasText: String(entry.reference) }).first());
await page.getByRole('heading', { name: 'Son histoire' }).waitFor();
await settle();
await say('Un visage : la personne de la maison qui a émis le passeport.');
await scroll(600);
await say('L’histoire de la pièce, en phrases. La cryptographie reste dans « Preuves », repliée.');
await scroll(600);
await pause(2500);

// 5 · Révision
await card('Écran 5', 'Révision', 'Le propriétaire la demande, la maison la reçoit puis la rend.');
await uncard();
await click(page.getByRole('button', { name: 'Demander une révision' }));
await page.getByText('Demande envoyée').waitFor();
await say('Demande envoyée. Chaque étape dit ce qui se passe et quand.');
await as('La maison', house, '/dashboard');
await say('À l’atelier, la maison reçoit la pièce…', { hold: false });
await click(page.getByRole('button', { name: 'Recevoir en atelier' }).first());
await pause(1200);
await say('… puis la rend, avec une note.', { hold: false });
await type(page.getByLabel('Ce qui a été fait').first(), 'Révision complète, étanchéité contrôlée');
await click(page.getByRole('button', { name: 'Rendre la pièce' }).first());
await apply({ cap: '' });
await pause(2000);
await as('Le client', client, `/watch/${id}`);
await page.getByText('Révision par la maison').first().scrollIntoViewIfNeeded();
await pause(600);
await say('La révision entre dans l’histoire, signée par la maison.');

// 6 · Partage
await card('Écran 6', 'Partage', 'Rien n’est public sans le propriétaire.');
await uncard();
await click(page.getByRole('button', { name: 'Créer le lien' }));
await say('Un lien de 24 heures, sans l’histoire. Il peut l’arrêter à tout moment.');
const shared = await linkShown('share');
await as('Un visiteur', null, shared);
await page.getByText('Passeport vérifié', { exact: true }).waitFor();
await say('Le visiteur, sans compte, ne voit que ce qui lui est montré : « Passeport vérifié ».');

// 7 · Vérification et cession
await card('Écran 7', 'Vérification et cession', 'Un acheteur vérifie, puis la pièce change de main.');
await as('Le client', client, `/watch/${id}`);
await uncard();
await click(page.getByRole('button', { name: 'Présenter pour vérification' }));
await say('Le client présente un QR : 60 secondes, usage unique.');
const check = await linkShown('verify');
await as('L’acheteur', buyer, check);
mark('verdict');
await page.getByText('Passeport vérifié', { exact: true }).waitFor();
await say(`Une réponse claire en trois secondes : passeport vérifié, émis par ${entry.brand}. Le sceau se pose.`);
await as('Le client', client, `/watch/${id}`);
await click(page.getByRole('button', { name: 'Céder la pièce' }));
await type(page.getByLabel('E-mail du destinataire (recommandé)'), buyerEmail);
await click(page.getByRole('button', { name: 'Générer le QR de cession' }));
await say('La cession est réservée à l’acheteur. Le vendeur voit qu’elle est en attente.');
const sale = await linkShown('claim');
await as('L’acheteur', buyer, sale);
await say('L’acheteur peut accepter ou refuser ; le vendeur voit sa réponse.', { hold: false });
await pause(2500);
await click(page.getByRole('button', { name: 'Accepter la pièce' }));
await page.getByText('La pièce est à vous').waitFor();
await say('La pièce est à lui, avec toute son histoire.');
await apply({ cap: '' });
await click(page.getByRole('button', { name: 'Voir ma collection' }));
await page.waitForURL(/dashboard/);
await settle();
await pause(2500);

// Fin
await card('Certis', 'La maison reste présente, du premier jour à la revente.', 'Et tout se vérifie sans Certis : un outil libre refait la preuve avec la seule clé publique de la maison.', 7000);

await context.close();
await browser.close();
renameSync(await page.video().path(), `${OUT}certis-demo.webm`);
console.log(`Vidéo : ${OUT}certis-demo.webm`);
console.log(`Repères (s) : ${JSON.stringify(marks)}`);

// Pour le README (ffmpeg), depuis docs/demo :
//   ffmpeg -y -i certis-demo.webm -c:v libx264 -crf 22 -preset slow -pix_fmt yuv420p -movflags +faststart certis-demo.mp4
// Le GIF est un aperçu à vitesse réelle de trois moments, pas le film accéléré. Avec les repères affichés
// (activation A, collection C, verdict V), les coupes sont A+1 à A+7, C à C+3,5 et V+7 à V+14 :
// le verdict n'apparaît qu'après le rideau de changement de personne.
//   ffmpeg -y -i certis-demo.mp4 -filter_complex "[0]trim=84:90,setpts=PTS-STARTPTS[a];[0]trim=101.8:105.3,setpts=PTS-STARTPTS[c];[0]trim=213:220,setpts=PTS-STARTPTS[v];[a][c][v]concat=n=3,fps=10,scale=720:-1:flags=lanczos,split[x][y];[x]palettegen=max_colors=96:stats_mode=diff[p];[y][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle" certis-demo.gif
//   rm certis-demo.webm
