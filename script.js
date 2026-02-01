/*
 * Bateria Computadorizada para Avaliação Executiva - Go/No-go Visual (GNG-Vis)
 * Versão web (HTML/JS) para rodar em navegador.
 *
 * Regras solicitadas:
 * 1) Depois de 4 erros no treino, passa-se à etapa principal.
 * 2) Se houver erro no treino, as instruções textuais são retransmitidas.
 * 3) Depois do treino, mostre novamente as instruções textuais, antes de começar a etapa principal.
 *
 * Salvamento: mesmo estilo da bateria original (summary + trials em CSV) e envio opcional ao OSF.
 */

// ----------------------------
// Configurações gerais
// ----------------------------
const RANDOM_SEED = 271828;

// Parâmetros temporais (ms) — baseados no arquivo original
const GNG_STIM_MS = 440;
const GNG_RESP_WINDOW_MS = 900;
const GNG_ITI_MS = 600;
const GNG_N_TRIALS = 48;
const GNG_GO_RATIO = 0.7;

// Treino: após 4 erros, vai para a etapa principal
const TRAIN_MAX_ERRORS = 4;

// OSF
let OSF_NODE_ID = '';
let OSF_TOKEN = '';

// Estado global
const summary = {};
const trials_log = [];

// ----------------------------
// Determinismo
// ----------------------------
if (typeof window.seedrandom === 'function') {
  window.seedrandom(RANDOM_SEED.toString(), { global: true });
} else {
  let _seed = RANDOM_SEED % 2147483647;
  if (_seed <= 0) _seed += 2147483646;
  Math.random = function () {
    _seed = (_seed * 16807) % 2147483647;
    return (_seed - 1) / 2147483646;
  };
}

// ----------------------------
// Utilidades
// ----------------------------
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function timestamp() {
  const d = new Date();
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  return (
    d.getFullYear().toString() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '_' +
    pad(d.getHours()) +
    pad(d.getMinutes())
  );
}

function fixedGngTypes(n, goRatio) {
  const nGo = Math.floor(n * goRatio);
  const lst = Array(nGo).fill('Go').concat(Array(n - nGo).fill('NoGo'));
  shuffle(lst);
  return lst;
}

const PRE = {
  GNG_train_types: fixedGngTypes(10, GNG_GO_RATIO),
  GNG_main_types: fixedGngTypes(GNG_N_TRIALS, GNG_GO_RATIO),
};

// ----------------------------
// DOM e UI
// ----------------------------
const display = document.getElementById('jspsych-target');
const statusFooter = document.getElementById('status-footer');

function setFooter(text) {
  if (statusFooter) statusFooter.textContent = text || '';
}

function clearDisplay() {
  display.innerHTML = '';
}

function renderCenter(node) {
  clearDisplay();
  const center = document.createElement('div');
  center.className = 'center';
  center.appendChild(node);
  display.appendChild(center);
}

async function showMessage(text, buttonLabel = 'Clique para continuar') {
  return new Promise((resolve) => {
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.alignItems = 'center';
    wrapper.style.gap = '14px';

    const msg = document.createElement('div');
    msg.className = 'msg';
    msg.textContent = text;

    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = buttonLabel;

    wrapper.appendChild(msg);
    wrapper.appendChild(btn);
    renderCenter(wrapper);

    btn.addEventListener('click', () => resolve());
  });
}

async function askCPF() {
  while (true) {
    clearDisplay();

    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.alignItems = 'center';
    wrapper.style.gap = '14px';

    const msg = document.createElement('div');
    msg.className = 'msg';
    msg.textContent = 'Informe o CPF (11 dígitos, pontos/hífen opcionais):';

    const row = document.createElement('div');
    row.className = 'row';

    const field = document.createElement('div');
    field.className = 'field';

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'CPF';
    input.autocomplete = 'off';
    input.inputMode = 'numeric';

    field.appendChild(input);
    row.appendChild(field);

    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = 'OK';

    wrapper.appendChild(msg);
    wrapper.appendChild(row);
    wrapper.appendChild(btn);

    renderCenter(wrapper);
    input.focus();

    const res = await new Promise((resolve) => {
      btn.addEventListener('click', () => {
        const raw = input.value.trim();
        const digits = raw.replace(/\D/g, '');
        if (digits.length === 11) resolve({ raw, digits });
        else alert('CPF inválido. Informe 11 dígitos.');
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') btn.click();
      });
    });

    if (res) return res;
  }
}

async function askOSFConfig() {
  clearDisplay();

  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.gap = '14px';

  const msg = document.createElement('div');
  msg.className = 'msg';
  msg.textContent = 'Opcional: informe os dados do OSF para salvar automaticamente.\nSe não quiser, deixe em branco e clique em Continuar.';

  const row = document.createElement('div');
  row.className = 'row';

  const field1 = document.createElement('div');
  field1.className = 'field';
  const lab1 = document.createElement('label');
  lab1.textContent = 'OSF Node ID (component)';
  const in1 = document.createElement('input');
  in1.type = 'text';
  in1.placeholder = 'ex.: ab12c';
  field1.appendChild(lab1);
  field1.appendChild(in1);

  const field2 = document.createElement('div');
  field2.className = 'field';
  const lab2 = document.createElement('label');
  lab2.textContent = 'OSF Token (Personal Access Token)';
  const in2 = document.createElement('input');
  in2.type = 'password';
  in2.placeholder = 'cole o token aqui';
  field2.appendChild(lab2);
  field2.appendChild(in2);

  row.appendChild(field1);
  row.appendChild(field2);

  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.gap = '12px';
  btnRow.style.flexWrap = 'wrap';
  btnRow.style.justifyContent = 'center';

  const cont = document.createElement('button');
  cont.className = 'btn';
  cont.textContent = 'Continuar';

  const skip = document.createElement('button');
  skip.className = 'btn secondary';
  skip.textContent = 'Pular';

  btnRow.appendChild(skip);
  btnRow.appendChild(cont);

  wrapper.appendChild(msg);
  wrapper.appendChild(row);
  wrapper.appendChild(btnRow);
  renderCenter(wrapper);

  await new Promise((resolve) => {
    function go() {
      OSF_NODE_ID = (in1.value || '').trim();
      OSF_TOKEN = (in2.value || '').trim();
      resolve();
    }
    cont.addEventListener('click', go);
    skip.addEventListener('click', () => {
      in1.value = '';
      in2.value = '';
      go();
    });
  });
}

// ----------------------------
// Salvamento (OSF + CSV)
// ----------------------------
async function uploadToOSF(fileName, content) {
  if (!OSF_NODE_ID || !OSF_TOKEN) {
    console.warn('OSF não configurado. Arquivo não será enviado:', fileName);
    return;
  }

  const url = `https://files.osf.io/v1/resources/${OSF_NODE_ID}/providers/osfstorage/?kind=file&name=${encodeURIComponent(
    fileName
  )}`;

  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${OSF_TOKEN}`,
        'Content-Type': 'text/csv',
      },
      body: content,
    });

    if (!response.ok) console.error('Erro ao enviar arquivo para OSF:', response.statusText);
    else console.log('Arquivo enviado ao OSF com sucesso:', fileName);
  } catch (err) {
    console.error('Erro ao enviar para OSF', err);
  }
}

function dictToCsv(dictList) {
  if (!dictList || dictList.length === 0) return '';
  const cols = Object.keys(dictList[0]);
  const lines = [cols.join(',')];

  for (const row of dictList) {
    const line = cols
      .map((c) => {
        const val = row[c] !== undefined && row[c] !== null ? row[c] : '';
        const str = String(val).replace(/"/g, '""');
        return '"' + str + '"';
      })
      .join(',');
    lines.push(line);
  }
  return lines.join('\n');
}

// ----------------------------
// Go/No-go Visual (GNG-Vis)
// ----------------------------
function createGngScene() {
  clearDisplay();

  const area = document.createElement('div');
  area.className = 'gng-area';

  const container = document.createElement('div');
  container.className = 'gng-container';

  const stim = document.createElement('div');
  stim.className = 'gng-stim';

  container.appendChild(stim);
  area.appendChild(container);
  display.appendChild(area);

  return { container, stim };
}

async function runGngTrial(ttype) {
  // Retorna: { responded, rt, correct, impulso, omissao }
  const { container, stim } = createGngScene();

  // Estímulo visível inicialmente
  if (ttype === 'Go') {
    stim.innerHTML = '<span style="color:white">○</span>';
  } else {
    stim.innerHTML = '<span style="color:red">X</span>';
  }

  let responded = false;
  let rt = null;

  const onset = performance.now();

  const pointerHandler = (e) => {
    // Apenas 1ª resposta
    if (responded) return;
    // Evita seleção/zoom duplo no mobile
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    responded = true;
    rt = (performance.now() - onset) / 1000.0;
    // feedback visual rápido (não informa acerto/erro)
    container.style.outline = '3px solid rgba(80,160,255,.55)';
    setTimeout(() => (container.style.outline = ''), 120);
  };

  const keyHandler = (e) => {
    if (responded) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      responded = true;
      rt = (performance.now() - onset) / 1000.0;
    // feedback visual rápido (não informa acerto/erro)
    container.style.outline = '3px solid rgba(80,160,255,.55)';
    setTimeout(() => (container.style.outline = ''), 120);
    }
  };

  // Captura no window para não depender do elemento (evita "buracos" em alguns navegadores)
  window.addEventListener('pointerdown', pointerHandler, { capture: true, passive: false });
  window.addEventListener('keydown', keyHandler, { capture: true });

  // Mantém estímulo por GNG_STIM_MS, mas janela total de resposta é GNG_RESP_WINDOW_MS
  await sleep(GNG_STIM_MS);
  stim.innerHTML = '<span style="color: rgba(255,255,255,.45); font-size: 44px; line-height: 1">+</span>'; // fixação

  const remaining = Math.max(0, GNG_RESP_WINDOW_MS - GNG_STIM_MS);
  if (remaining > 0) await sleep(remaining);

  window.removeEventListener('pointerdown', pointerHandler, { capture: true });
  window.removeEventListener('keydown', keyHandler, { capture: true });

  // ITI (mantém a mesma cena para não parecer "reinício")
  // Mostra um marcador de fixação discreto durante o intervalo
  stim.innerHTML = '<span style="color: rgba(255,255,255,.45); font-size: 44px; line-height: 1">+</span>';
  await sleep(GNG_ITI_MS);
// Avalia
  let correct = false;
  let impulso = 0;
  let omissao = 0;

  if (ttype === 'Go') {
    if (responded) {
      correct = true;
    } else {
      omissao = 1;
    }
  } else {
    if (responded) {
      impulso = 1;
    } else {
      correct = true;
    }
  }

  return { responded, rt, correct, impulso, omissao };
}

async function runGngVis() {
  const instrTraining = [
    'Go/No-go Visual - GNG-Vis',
    '',
    'Você verá alguns estímulos na tela.',
    'Toda vez que aparecer um CÍRCULO (○), clique (em qualquer lugar).',
    'Quando aparecer um X, NÃO clique.',
    '',
    'CÍRCULO = CLIQUE',
    'X = NÃO CLIQUE',
    '',
    'Vamos fazer um treino.'
  ].join('\n');

  const instrMain = [
    'Go/No-go Visual - GNG-Vis',
    '',
    'Toda vez que aparecer um CÍRCULO (○), clique (em qualquer lugar).',
    'Quando aparecer um X, NÃO clique.',
    '',
    'CÍRCULO = CLIQUE',
    'X = NÃO CLIQUE',
    '',
    'Agora é a parte principal.'
  ].join('\n');

  await showMessage(instrTraining);

  // -------- Treino --------
  let trainErrors = 0;
  let trainTrial = 1;

  for (const ttype of PRE.GNG_train_types) {
    setFooter(`Treino • ${trainTrial}/10`);
    const res = await runGngTrial(ttype);

    // Log (mesmo formato de colunas)
    trials_log.push({
      Teste: 'GNG-Vis',
      Fase: 'Treino',
      Trial: trainTrial,
      Tipo: ttype,
      Resposta: res.responded ? 1 : 0,
      TR: res.rt !== null ? res.rt : '',
      Acerto: res.correct ? 1 : 0,
    });

    if (!res.correct) {
      trainErrors++;
      await showMessage('Vamos revisar as instruções do treino.');
      await showMessage(instrTraining);
      if (trainErrors >= TRAIN_MAX_ERRORS) {
        await showMessage('Seguiremos para a etapa principal.');
        break;
      }
    }

    trainTrial++;
  }

  // Depois do treino, exibe novamente as instruções antes da etapa principal
  setFooter('');
  await showMessage(instrMain);

  // -------- Principal --------
  let nCorrect = 0;
  let nImpulso = 0;
  let nOmissao = 0;
  const rtList = [];

  let trialIndex = 1;
  for (const ttype of PRE.GNG_main_types) {
    setFooter(`Principal • ${trialIndex}/${GNG_N_TRIALS}`);
    const res = await runGngTrial(ttype);

    if (res.responded && res.rt !== null) rtList.push(res.rt);
    nCorrect += res.correct ? 1 : 0;
    nImpulso += res.impulso;
    nOmissao += res.omissao;

    trials_log.push({
      Teste: 'GNG-Vis',
      Fase: 'Principal',
      Trial: trialIndex,
      Tipo: ttype,
      Resposta: res.responded ? 1 : 0,
      TR: res.rt !== null ? res.rt : '',
      Acerto: res.correct ? 1 : 0,
    });

    trialIndex++;
  }

  const tempoMedio = rtList.length > 0 ? rtList.reduce((a, b) => a + b, 0) / rtList.length : 0.0;
  const total = nCorrect - (nImpulso + nOmissao);

  summary['GNG-Vis_Acertos'] = nCorrect;
  summary['GNG-Vis_Impulso'] = nImpulso;
  summary['GNG-Vis_Omissao'] = nOmissao;
  summary['GNG-Vis_Tempo'] = tempoMedio;
  summary['GNG-Vis_Total'] = total;

  setFooter('');
  await showMessage(
    `Fim do GNG-Vis\n\nAcertos: ${nCorrect}\nImpulso: ${nImpulso}\nOmissão: ${nOmissao}\nTempo médio: ${tempoMedio.toFixed(3)}s\nTotal: ${total}`
  );
}

// ----------------------------
// Experimento completo (apenas GNG-Vis)
// ----------------------------
async function runExperiment() {
  setFooter('');
  await showMessage('Bem-vindo à Bateria Computadorizada para Avaliação Executiva\n\nGo/No-go Visual (GNG-Vis).');

  // CPF
  const cpfInfo = await askCPF();
  summary.CPF = cpfInfo.raw;
  summary.CPF_digits = cpfInfo.digits;

  // OSF (opcional)
  await askOSFConfig();

  await showMessage('Iniciando o teste.');

  await runGngVis();

  // Salvamento
  const ts = timestamp();
  const cpfDigits = summary.CPF_digits;
  const summaryFile = `GNG-Vis_${cpfDigits}_${ts}_summary.csv`;
  const trialsFile = `GNG-Vis_${cpfDigits}_${ts}_trials.csv`;

  const summaryCsv = dictToCsv([summary]);
  const trialsCsv = dictToCsv(trials_log);

  await uploadToOSF(summaryFile, summaryCsv);
  await uploadToOSF(trialsFile, trialsCsv);

  await showMessage(
    'Fim do Teste GNG-Vis. Obrigado por participar!\n\n' +
      `GNG-Vis_Total: ${summary['GNG-Vis_Total']}\n\n` +
      'Se o OSF estiver configurado, os CSVs foram enviados.\n' +
      'Caso contrário, você pode copiar os dados do console do navegador (F12).\n\n' +
      'Clique para encerrar.'
  );

  clearDisplay();
  setFooter('Encerrado');
}

window.addEventListener('load', () => {
  runExperiment();
});
