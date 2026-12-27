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
  '<title>Certis, le passeport de votre montre, signé par sa maison</title>',
  '<meta name="description" content="La maison signe le passeport à la vente, l’atelier y inscrit chaque révision, l’acheteur le vérifie en scannant un QR, sans compte." />',
  '<meta property="og:title" content="Certis, le passeport de votre montre, signé par sa maison" />',
  '<meta property="og:description" content="La maison signe le passeport à la vente, l’atelier y inscrit chaque révision, l’acheteur le vérifie en scannant un QR, sans compte." />',
  // Les aperçus de partage exigent une adresse absolue : RENDER_EXTERNAL_URL est fournie par Render au build.
  ...(process.env.RENDER_EXTERNAL_URL ? [`<meta property="og:image" content="${process.env.RENDER_EXTERNAL_URL}/partage.jpg" />`, '<meta name="twitter:card" content="summary_large_image" />'] : []),
  '<meta property="og:type" content="website" />',
  // Remplissage automatique : le navigateur ne doit pas peindre les champs en bleu, hors charte.
  '<style>' +
    // Anticrénelage du texte sur macOS : les graisses gardent leur dessin.
    'html{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}' +
    'input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus{-webkit-box-shadow:0 0 0 1000px #17191B inset;-webkit-text-fill-color:#E8ECEA;caret-color:#E8ECEA;transition:background-color 9999s ease-in-out 0s}' +
    '@media (prefers-color-scheme:light){input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus{-webkit-box-shadow:0 0 0 1000px #F6F8F7 inset;-webkit-text-fill-color:#121516;caret-color:#121516}}' +
    '</style>',
].join('\n    ');
html = html.replace(/<title>Certis<\/title>/, headMeta);

html = html.replace('</head>', spaScript + '\n  </head>');
fs.writeFileSync(indexPath, html, 'utf8');

console.log('✅ Script SPA injecté dans dist/index.html');

