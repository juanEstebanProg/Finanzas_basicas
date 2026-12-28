// Copia los archivos web a la carpeta "www" que Capacitor empaqueta dentro del APK.
const fs = require('fs');
const path = require('path');
require('./unir'); // primero une las partes de src/

const files = ['index.html', 'app.js', 'styles.css', 'manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png'];
const dirs = ['libs'];
const out = path.join(__dirname, '..', 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

files.forEach(f => {
  const src = path.join(__dirname, '..', f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(out, f));
  else console.warn('Aviso: no existe ' + f + ' (se omite)');
});
dirs.forEach(d => fs.cpSync(path.join(__dirname, '..', d), path.join(out, d), { recursive: true }));
console.log('Archivos web copiados a www/');
