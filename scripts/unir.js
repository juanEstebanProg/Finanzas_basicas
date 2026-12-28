// Une los archivos de src/ y genera index.html, app.js y styles.css en la raíz.
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, 'src', f), 'utf8');

// El orden importa. Si creas una página nueva, agrégala antes de 'comun/arranque'.
const js = ['comun/base', 'resumen/resumen', 'calendario/calendario', 'deudas/deudas',
  'filtros/filtros', 'metas-ahorro/metas-ahorro', 'reportes/reportes', 'consejos/consejos',
  'proyecciones/proyecciones', 'deudas/avisos', 'deudas/cuotas', 'comun/descripcion', 'personas/personas', 'estadisticas/estadisticas', 'comun/arranque'];

const html = leer('index.html').replace(/<!-- incluir: (\S+) -->\r?\n/g, (_, f) => leer(f));
fs.writeFileSync(path.join(raiz, 'index.html'), html);
fs.writeFileSync(path.join(raiz, 'app.js'), js.map(f => leer(f + '.js')).join(''));
fs.writeFileSync(path.join(raiz, 'styles.css'), leer('styles.css'));
console.log('index.html, app.js y styles.css generados');
