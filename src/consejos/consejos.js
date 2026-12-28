// ============================================================
//  CONSEJOS FINANCIEROS
// ============================================================
const TIPS_DATA = [
  {
    id: 't01', topic: 'Ahorro',
    icon: '🛡️', color: '#22c55e', title: 'Fondo de emergencia',
    body: 'La regla internacional recomendada es tener entre 3 y 6 meses de gastos fijos en una cuenta de ahorro líquida. En Colombia, el DANE reporta que más del 60% de los hogares no tienen este colchón. Comienza con un mes y auméntalo gradualmente.'
  },
  {
    id: 't02', topic: 'Presupuesto',
    icon: '📊', color: '#3b82f6', title: 'Regla 50/30/20',
    body: 'Divide tu ingreso neto en: 50% para necesidades (arriendo, servicios, alimentación), 30% para deseos (entretenimiento, ropa), y 20% para ahorro e inversión. Ajústala a tu contexto colombiano considerando el 4×1000 y el GMF.'
  },
  {
    id: 't03', topic: 'Deudas',
    icon: '💳', color: '#ef4444', title: 'Peligro de las tarjetas de crédito',
    body: 'Las tasas de interés de tarjetas en Colombia pueden superar el 28% EA. Paga siempre el total del extracto, no el mínimo. Pagar solo el mínimo puede triplicar el tiempo para saldar la deuda. Verifica que la tasa nunca supere la tasa de usura certificada por la Superfinanciera.'
  },
  {
    id: 't04', topic: 'Inversión',
    icon: '🏦', color: '#f59e0b', title: 'CDT vs cuenta de ahorros',
    body: 'Un CDT (Certificado de Depósito a Término) generalmente ofrece mejores rendimientos que una cuenta de ahorros normal. En Colombia, los CDT están protegidos por el Fondo de Garantías de Instituciones Financieras (FOGAFIN) hasta $50 millones por persona.'
  },
  {
    id: 't05', topic: 'Impuestos',
    icon: '📱', color: '#8b5cf6', title: 'Nequi y Daviplata: cuida el 4×1000',
    body: 'Las billeteras digitales en Colombia tienen exención del Gravamen a los Movimientos Financieros (GMF) hasta cierto límite mensual. Consulta con tu banco cuál es tu cuenta exenta para evitar pagar el 4×1000 en cada transacción.'
  },
  {
    id: 't06', topic: 'Impuestos',
    icon: '📈', color: '#14b8a6', title: 'Pensiones voluntarias y AFC',
    body: 'Los aportes voluntarios a fondos de pensiones y cuentas AFC (Ahorro para el Fomento de la Construcción) tienen beneficios tributarios en Colombia: puedes deducirlos de tu renta hasta el 30% de tu ingreso laboral o hasta 3.800 UVT al año (Estatuto Tributario Art. 126-1).'
  },
  {
    id: 't07', topic: 'Deudas',
    icon: '⚠️', color: '#f97316', title: 'Préstamos gota a gota: cuidado',
    body: 'Los préstamos informales "gota a gota" cobran tasas que pueden superar el 200% anual, muy por encima de la tasa de usura. Son ilegales en Colombia si superan la tasa certificada. Si necesitas crédito urgente, considera las cooperativas de ahorro y crédito vigiladas por la Supersolidaria.'
  },
  {
    id: 't08', topic: 'Vivienda',
    icon: '🏠', color: '#6366f1', title: 'Subsidios de vivienda VIS',
    body: 'En Colombia, las viviendas de Interés Social (VIS) tienen créditos con tasas subsidiadas por el gobierno a través del programa Mi Casa Ya. Los créditos se denominan en UVR (ajustados a inflación) o en pesos con tasa fija. Infórmate en el Ministerio de Vivienda antes de comprar.'
  },
  {
    id: 't09', topic: 'Deudas',
    icon: '🔄', color: '#ec4899', title: 'Portabilidad financiera',
    body: 'En Colombia puedes trasladar tu crédito hipotecario entre entidades financieras para conseguir mejor tasa (Ley 546 de 1999). Compara periódicamente usando el simulador del Banco de la República y refinancia si encuentras una diferencia significativa en la tasa EA.'
  },
  {
    id: 't10', topic: 'Inversión',
    icon: '📉', color: '#94a3b8', title: 'Inflación y poder adquisitivo',
    body: 'Si tu dinero está quieto en una cuenta corriente, pierde valor real con la inflación. En 2023 Colombia cerró con inflación cercana al 9%. Busca instrumentos que rindan al menos por encima del IPC para que tu ahorro no se erosione con el tiempo.'
  }
];

function renderTipsClassic() { // v2: se conserva; la vista nueva (juego + colección) es renderTips() más abajo
  const el = document.getElementById('tipsContent');
  if (!el) return;
  el.innerHTML = TIPS_DATA.map(t => `
    <div class="card" style="border-left:4px solid ${t.color};margin-bottom:0.8rem;">
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem;">
        <span style="font-size:1.4rem;">${t.icon}</span>
        <span style="font-weight:700;color:#f1f5f9;font-size:0.95rem;">${t.title}</span>
      </div>
      <p style="color:#94a3b8;font-size:0.85rem;line-height:1.6;margin:0;">${t.body}</p>
    </div>`).join('');
}

// ============================================================
//  CONSEJOS — nuevos consejos + juego de la máquina
// ============================================================
const TIPS_EXTRA = [
  {
    id: 't11', topic: 'Deudas', icon: '⚖️', color: '#ef4444', title: 'Declararse en "bancarrota": la insolvencia de persona natural',
    body: 'En Colombia, las personas naturales no comerciantes tienen un régimen de insolvencia en el Código General del Proceso. Permite negociar las deudas con los acreedores, validar acuerdos privados o, si no hay acuerdo, liquidar el patrimonio. Para acogerte debes estar en "cesación de pagos": por ejemplo, incumplir dos o más obligaciones con dos o más acreedores por más de 90 días. El trámite se hace ante centros de conciliación o notarías. Es una salida legal y seria, no un atajo para evadir pagos: tiene requisitos y consecuencias, así que conviene asesorarte con un conciliador o abogado antes. Información educativa, no asesoría legal.',
    source: 'Ley 1564 de 2012 (Código General del Proceso), arts. 531 a 576.'
  },
  {
    id: 't12', topic: 'Deudas', icon: '📏', color: '#f97316', title: 'Cuánto de tu ingreso puede ir a deudas',
    body: 'Una referencia habitual en educación financiera es que la suma de las cuotas mensuales de tus deudas no supere cerca del 30% de tus ingresos mensuales. Por encima de ese nivel, cualquier imprevisto (una incapacidad, un mes con menos ingresos) puede dejarte sin margen para pagar. La app te avisa cuando una deuda nueva haría que superes ese porcentaje. Es una guía, no una ley: si tus ingresos son variables, conviene ser aún más prudente.',
    source: 'Referencia práctica de educación financiera (no es una norma legal).'
  },
  {
    id: 't13', topic: 'Presupuesto', icon: '🧾', color: '#3b82f6', title: '¿Qué es un presupuesto?',
    body: 'Un presupuesto es un resumen de los ingresos estimados y de cómo serán gastados en un tiempo definido (por ejemplo, un mes). Su valor está en decidir antes de gastar, no en revisar después a dónde se fue el dinero. Empieza simple: ingresos esperados, gastos fijos, gastos variables y una parte para ahorrar.',
    source: 'Concepto básico de educación financiera.'
  },
  {
    id: 't14', topic: 'Presupuesto', icon: '⚖️', color: '#22c55e', title: 'Superávit y déficit',
    body: 'Hay superávit cuando entra más dinero del que se gasta; hay déficit cuando falta dinero (se gasta más de lo que entra y se cubre con ahorros o deudas). Un superávit pequeño pero constante vale más que uno grande ocasional: destínalo a tu fondo de emergencia o a tus metas de ahorro. Un déficit repetido es la señal para revisar gastos o ingresos antes de que crezca la deuda.',
    source: 'Concepto básico de educación financiera.'
  },
  {
    id: 't15', topic: 'Deudas', icon: '🧩', color: '#8b5cf6', title: 'Reestructurar y consolidar deudas',
    body: 'Es sano intentar reestructurar tus deudas siempre que se pueda. La consolidación consiste en juntar varias deudas en una sola, idealmente con menor tasa o un plazo que sí puedas pagar: tienes una sola cuota y más orden. Cuidado: alargar mucho el plazo puede hacerte pagar más intereses en total, así que compara la tasa efectiva anual y el costo total antes de decidir. Si ya vas atrasado, habla con tu entidad antes de dejar de pagar: algunas ofrecen alternativas de reestructuración.',
    source: 'Concepto de educación financiera. Compara siempre el costo total antes de consolidar.'
  },
  {
    id: 't16', topic: 'Ahorro', icon: '🏺', color: '#14b8a6', title: 'Págate primero a ti mismo',
    body: 'En "El hombre más rico de Babilonia", Clason propone apartar una parte de todo lo que ganas (sugiere una décima parte) antes de gastar en cualquier otra cosa. Hoy se conoce como "págate primero": programa tu ahorro apenas recibas el ingreso, en lugar de ahorrar lo que sobre al final del mes. Es la lógica detrás de las metas de ahorro de esta app.',
    source: 'George S. Clason, "El hombre más rico de Babilonia" (1926).'
  },
  {
    id: 't17', topic: 'Hábitos', icon: '🧠', color: '#ec4899', title: 'Contabilidad mental: ponle nombre a tu ahorro',
    body: 'El economista Richard Thaler (Nobel de Economía 2017) describió la "contabilidad mental": tendemos a tratar el dinero de forma distinta según el destino que le asignamos en la cabeza. Puedes usarlo a tu favor: darle un nombre y un propósito a cada ahorro (vacaciones, emergencias, moto) hace más difícil gastarlo en otra cosa. Por eso cada meta de la app tiene nombre propio.',
    source: 'R. Thaler (1999), "Mental accounting matters", Journal of Behavioral Decision Making, 12(3), 183-206.'
  },
  {
    id: 't18', topic: 'Inversión', icon: '✌️', color: '#0ea5e9', title: 'La regla del 72',
    body: 'Divide 72 entre la tasa de interés anual (en %) y obtendrás, de forma aproximada, los años que tarda en duplicarse un dinero con interés compuesto. Con 8% anual: 72 ÷ 8 = 9 años. Funciona también al revés con las deudas: una deuda que crece a 36% anual y no pagas se duplica en cerca de 2 años (72 ÷ 36). Es una aproximación, no un cálculo exacto.',
    source: 'Regla tradicional; su primera mención escrita conocida se atribuye a L. Pacioli, "Summa de arithmetica" (1494).'
  },
  {
    id: 't19', topic: 'Hábitos', icon: '📚', color: '#84cc16', title: 'Aprender de finanzas sí paga',
    body: 'Una revisión de la evidencia encontró que las personas con más conocimientos financieros (interés compuesto, inflación, riesgo) suelen planificar mejor su retiro y acumular más patrimonio. Entender estos conceptos básicos no te hace rico de la noche a la mañana, pero mejora las decisiones que tomas cada mes. Estás haciendo justo eso al usar esta sección.',
    source: 'A. Lusardi y O. Mitchell (2014), "The Economic Importance of Financial Literacy", Journal of Economic Literature, 52(1), 5-44.'
  },
  {
    id: 't20', topic: 'Deudas', icon: '⛄', color: '#6366f1', title: 'Bola de nieve: empieza por la deuda más pequeña',
    body: 'En un estudio con casi 6.000 personas con deudas de tarjeta en un programa de arreglo de deudas, cerrar cuentas pequeñas aumentó la probabilidad de terminar eliminando toda la deuda: cada "pequeña victoria" da motivación. Es el método "bola de nieve". Matemáticamente, pagar primero la deuda de mayor tasa (método "avalancha") suele costar menos intereses; elige el que te ayude a no rendirte.',
    source: 'D. Gal y B. McShane (2012), "Can Fighting Small Battles Help Win the War? Evidence from Consumer Debt Management", Journal of Marketing Research, 49(4), 487-501.'
  }
];
TIPS_DATA.push(...TIPS_EXTRA);

const SLOT_SYMBOLS = ['💰', '🏦', '📈', '🪙', '💳', '🎯', '🛡️', '📊', '🧾', '🔑'];
let tipsTab = 'found';
let tipsSpinning = false;

function tipCardHTML(t) {
  return `
    <div class="card" style="border-left:4px solid ${t.color};margin-bottom:0.8rem;">
      <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem;">
        <span style="font-size:1.4rem;">${t.icon}</span>
        <span style="font-weight:700;color:#f1f5f9;font-size:0.95rem;">${t.title}</span>
      </div>
      <p style="color:#94a3b8;font-size:0.85rem;line-height:1.6;margin:0;">${t.body}</p>
      ${t.source ? `<p class="tip-source">Fuente: ${t.source}</p>` : ''}
    </div>`;
}

function tipsSpinStatusText() {
  const missing = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  if (!missing.length) return { text: `🏆 ¡Descubriste los ${TIPS_DATA.length} consejos! Vuelve cuando agreguemos nuevos.`, disabled: true };
  if (db.tips.lastSpin === todayLocalISO()) return { text: 'Ya giraste hoy. Vuelve mañana por un consejo nuevo.', disabled: true };
  return { text: 'Tienes 1 giro disponible hoy.', disabled: false };
}

function renderTips() {
  const el = document.getElementById('tipsContent');
  if (!el || tipsSpinning) return;
  const st = tipsSpinStatusText();
  el.innerHTML = `
    <div class="card slot-card">
      <h3 style="margin-top:0;">🎰 Máquina de consejos</h3>
      <p class="slot-sub">Gira una vez al día y descubre un consejo nuevo. Aquí no se apuesta dinero: siempre ganas algo para aprender.</p>
      <div class="slot-machine" aria-hidden="true">
        <div class="slot-reel" id="reel0">❔</div>
        <div class="slot-reel" id="reel1">❔</div>
        <div class="slot-reel" id="reel2">❔</div>
      </div>
      <button id="spinBtn" class="primary" onclick="spinTipsMachine()" ${st.disabled ? 'disabled' : ''}>Girar</button>
      <div id="spinStatus" class="slot-status" role="status" aria-live="polite">${st.text}</div>
      <div id="spinResult"></div>
    </div>
    <div id="tipsCollection"></div>`;
  renderTipsCollection();
}

function renderTipsCollection() {
  const box = document.getElementById('tipsCollection');
  if (!box) return;
  const found = TIPS_DATA.filter(t => db.tips.discovered.includes(t.id));
  const missing = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  const pct = TIPS_DATA.length ? (found.length / TIPS_DATA.length) * 100 : 0;
  let list = '';
  if (tipsTab === 'found') {
    list = found.length
      ? found.map(tipCardHTML).join('')
      : '<p style="color:#64748b;font-size:0.88rem;">Aún no has descubierto consejos. ¡Gira la máquina!</p>';
  } else {
    list = missing.length
      ? missing.map(t => `
          <div class="card tip-locked">
            <span style="font-size:1.3rem;">🔒</span>
            <strong>Consejo #${TIPS_DATA.indexOf(t) + 1}</strong>
            <span class="cat-badge">${t.topic || 'General'}</span>
            <p>Gira la máquina para descubrirlo.</p>
          </div>`).join('')
      : '<p style="color:#22c55e;font-size:0.88rem;">¡No te falta ninguno!</p>';
  }
  box.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
        <h3 style="margin:0;">📖 Mi colección</h3>
        <span style="color:#94a3b8;font-size:0.85rem;">${found.length} de ${TIPS_DATA.length}</span>
      </div>
      <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
      <div class="tips-tabs" role="tablist">
        <button role="tab" aria-selected="${tipsTab === 'found'}" class="${tipsTab === 'found' ? 'on' : ''}" onclick="setTipsTab('found')">Descubiertos (${found.length})</button>
        <button role="tab" aria-selected="${tipsTab === 'missing'}" class="${tipsTab === 'missing' ? 'on' : ''}" onclick="setTipsTab('missing')">Por descubrir (${missing.length})</button>
      </div>
    </div>
    ${list}`;
}

function setTipsTab(tab) { tipsTab = tab; renderTipsCollection(); }

function spinTipsMachine() {
  if (tipsSpinning) return;
  const pending = TIPS_DATA.filter(t => !db.tips.discovered.includes(t.id));
  if (!pending.length) { showToast('Ya descubriste todos los consejos.', 'info'); return; }
  const today = todayLocalISO();
  if (db.tips.lastSpin === today) { showToast('Ya giraste hoy. Vuelve mañana por un consejo nuevo.', 'info'); return; }

  const tip = pending[Math.floor(Math.random() * pending.length)];
  // Se guarda de una vez: si cierras la app a mitad del giro, el consejo no se pierde.
  db.tips.discovered.push(tip.id);
  db.tips.lastSpin = today;
  persistDB();

  tipsSpinning = true;
  const btn = document.getElementById('spinBtn');
  if (btn) btn.disabled = true;
  const result = document.getElementById('spinResult');
  if (result) result.innerHTML = '';
  const reels = [0, 1, 2].map(i => document.getElementById('reel' + i));

  const finish = () => {
    tipsSpinning = false;
    const status = document.getElementById('spinStatus');
    const st = tipsSpinStatusText();
    if (status) status.textContent = st.text;
    if (btn) btn.disabled = st.disabled;
    const res = document.getElementById('spinResult');
    if (res) res.innerHTML = `<div class="spin-win">🎉 ¡Nuevo consejo descubierto!</div>${tipCardHTML(tip)}`;
    renderTipsCollection();
  };

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || reels.some(r => !r)) {
    reels.forEach(r => { if (r) r.textContent = tip.icon; });
    finish();
    return;
  }
  reels.forEach(r => { r.classList.remove('landed'); r.classList.add('spinning'); });
  const timers = reels.map(r => setInterval(() => {
    r.textContent = SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
  }, 90));
  [1000, 1600, 2200].forEach((ms, i) => setTimeout(() => {
    clearInterval(timers[i]);
    reels[i].textContent = tip.icon;
    reels[i].classList.remove('spinning');
    reels[i].classList.add('landed');
    if (i === 2) finish();
  }, ms));
}

