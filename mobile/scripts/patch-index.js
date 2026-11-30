#!/usr/bin/env node
/**
 * Post-build : injecte le script de restauration SPA dans dist/index.html.
 *
 * Fonctionnement :
 *   1. L'utilisateur navigue directement vers /dashboard
 *   2. Render ne trouve pas le fichier → sert dist/404.html
 *   3. 404.html stocke "/dashboard" dans sessionStorage et redirige vers /
 *   4. index.html charge → ce script lit sessionStorage et remet l'URL correcte
 *      AVANT qu'Expo Router commence à rendre → Expo Router affiche /dashboard
 */
const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'dist', 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('❌ dist/index.html introuvable — le build Expo a-t-il réussi ?');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

const spaScript = `<script>(function(){var r=sessionStorage.getItem('spa_redirect');if(r){sessionStorage.removeItem('spa_redirect');window.history.replaceState(null,null,r);}})()</script>`;

if (html.includes('spa_redirect')) {
  console.log('ℹ️  Script SPA déjà présent dans index.html, rien à faire.');
  process.exit(0);
}

// Métadonnées dans le HTML livré (et non après rendu JS) : le titre et la description doivent être lisibles
// par les aperçus de partage. output « single » ignore app/+html.tsx, d'où l'injection ici.
const headMeta = [
  '<title>Certis, passeport vérifiable pour montres de collection</title>',
  '<meta name="description" content="Certis inscrit chaque montre de collection dans un registre : un passeport signé, transférable et vérifiable sans compte." />',
  '<meta property="og:title" content="Certis, passeport vérifiable pour montres de collection" />',
  '<meta property="og:description" content="Un passeport signé, transférable et vérifiable sans compte, rattaché à une pièce précise." />',
  '<meta property="og:type" content="website" />',
].join('\n    ');
html = html.replace(/<title>Certis<\/title>/, headMeta);

html = html.replace('</head>', spaScript + '\n  </head>');
fs.writeFileSync(indexPath, html, 'utf8');

console.log('✅ Script SPA injecté dans dist/index.html');

