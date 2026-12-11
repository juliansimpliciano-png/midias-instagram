/**
 * Automação de Posts para Instagram (v7 - Carrossel HQ Vitrine da Esquerda via Arte Impasto + HTML/CSS GitHub Actions)
 * Aba esperada na planilha: "Cronograma"
 *
 * COMO FUNCIONA O CARROSSEL HQ (5 SLIDES 1080x1350):
 * 1. Gemini traduz o tema em 1 das 16 emoções, define "Nº XX", textos curtos (máx. 5 palavras por balão),
 *    caixa de data (Slide 4), faixa de CTA (Slide 5) e 7 prompts visuais SEM TEXTO (pintura a óleo impasto
 *    estilo Van Gogh + nanquim, paleta #E04338 / #2E2E32 / #F4EFE6, traços físicos reais).
 * 2. Cloudflare FLUX.1 gera as 7 artes limpas dos quadros e sobe em posts/raw_*.png no GitHub.
 * 3. O Apps Script dispara o GitHub Actions (render_hq.yml), que renderiza os 5 PNGs finais 1080x1350
 *    com molduras HQ, calhas creme, corner box, título 3D inclinado e balões nítidos em português!
 */

const NOME_ABA = "Cronograma";
const GRAPH_API_VERSION = "v21.0";
const GEMINI_TEXT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_DRIVE_BACKUP_FOLDER_ID = "1MOtNh94SpHSByGyGNPbLLTbLuWZk1gPI";

const IDENTIDADE_HQ = {
  estiloBase: "post-impressionist impasto oil painting in the style of Van Gogh fused with bold comic book ink contours, dynamic comic book framing, visible thick brushstrokes",
  paleta: "scarlet crimson red (#E04338), soft pastel graphite (#2E2E32, never pure black), aged cream paper (#F4EFE6, never pure white)",
  travaZeroTexto: "STRICT RULE: absolutely ZERO text, ZERO letters, ZERO numbers, ZERO words, ZERO speech bubbles, ZERO signs, flags or screens with writing anywhere in the image"
};

const ESTILOS_REELS = {
  "Motion Vetorial": [
    "ESTILO: Motion Design 2D vetorial e tipográfico limpo (estilo After Effects / SVG animado, SEM aparência de vídeo realista de IA e SEM pessoas)",
    "ABERTURA: linhas finas se desenhando na tela (stroke animation) até formar ícones e o logotipo da marca, seguido de zoom-out e revelação de título em slide-up",
    "TRANSIÇÕES: cortinas horizontais com faixas da paleta de cores da marca (wipe), ícones surgindo em cascata (stagger) até virarem padrão de fundo e limpeza por linhas verticais",
    "CORPO: janela/moldura central arredondada trocando cards ou dados em sequência rápida, recuando para revelar um grid completo e fechando no logotipo com frase final de posicionamento"
  ].join("; "),
  "Storytelling Editorial": [
    "ESTILO: Vídeo de storytelling 100% sem pessoas ou rostos (strictly faceless, no people, no faces)",
    "ESTRUTURA: narrativa ABT (Contexto -> Conflito/Quebra -> Virada/Solução) em cortes dinâmicos de 2 a 3 segundos",
    "ESTÉTICA: híbrida minimalista editorial com fundo preto profundo ou creme papel, motion graphics geométricos luminosos e objetos táteis em câmera top-down/macro (caneta no papel, recibo imprimindo, post-it, cursor em tela)",
    "TRANSIÇÕES: contínuas e fluidas entre cenas (match cut de formas, zoom-in atravessando objetos, whip pan suave e morphing geométrico)"
  ].join("; "),
  "Explicativo Vox": [
    "ESTILO: Explicativo em HTML/Motion estilo Vox (colagem em papel envelhecido, gravuras/fotos P&B recortadas como adesivo com borda branca)",
    "ELEMENTOS VISUAIS: carimbos vermelhos de data/marco batendo na cena, legendas datilografadas em fita adesiva, palavras-chave em letras recortadas de jornal e anotações à mão com círculo vermelho",
    "TRANSIÇÕES E CÂMERA: cada capítulo entra como papel na mesa, a gravura cai na mesa, o carimbo bate, câmera em chicote (whip pan) entre os capítulos",
    "FECHAMENTO: no final, a câmera se afasta (zoom-out) revelando todos os capítulos organizados como uma página completa de jornal com manchete principal e carimbo final"
  ].join("; "),
  "Arquivo Retrô": [
    "ESTILO: Montagem documental de arquivo histórico/vintage (estética filme 16mm/VHS dos anos 1950-1980, granulação analógica, cores lavadas de película antiga)",
    "CONTEÚDO: seleção de cenas reais de acervo de domínio público, trechos históricos, ilustrações educativas antigas e experimentos/reportagens de época em cortes secos",
    "ÁUDIO E RITMO: locução documental ou trechos de áudio vintage original sobre trilha ambiente sutil, sem efeitos de motion moderno nem estética de IA"
  ].join("; ")
};

const CONFIG_ESTILO = {
  tomLegenda: "direto, crítico no campo progressista/esquerda, analítico e envolvente, com acentuação correta em português do Brasil",
  cta: "inclua uma pergunta forte para gerar debate nos comentários no final",
  hashtags: "adicione de 6 a 8 hashtags relevantes no final, obrigatoriamente começando com # (ex: #economia #brasil)",
  restricoesLegenda: "Não use markdown ou asteriscos."
};

// ============================================================================
// API JSON PARA GITHUB PAGES PWA
// ============================================================================

function validarPin_(pinRecebido) {
  const pinSalvo = (PropertiesService.getScriptProperties().getProperty("APP_PIN") || "1234").trim();
  if (String(pinRecebido || "").trim() !== pinSalvo) {
    throw new Error("PIN inválido.");
  }
}

function responderJson_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    validarPin_(params.pin);
    return responderJson_({ ok: true, data: obterDadosCRM() });
  } catch (erro) {
    return responderJson_({ ok: false, error: erro.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    validarPin_(body.pin);

    let data;
    if (body.action === "save") {
      data = salvarPostCRM(body.post || {});
    } else if (body.action === "delete") {
      data = excluirPostCRM(body.linha);
    } else if (body.action === "process") {
      data = executarProcessamentoCRM();
    } else if (body.action === "upload") {
      data = uploadMidiaCRM(body.file || {});
    } else {
      data = obterDadosCRM();
    }

    return responderJson_({ ok: true, data: data });
  } catch (erro) {
    return responderJson_({ ok: false, error: erro.message });
  }
}

function uploadMidiaCRM(file) {
  if (!file || !file.base64) {
    throw new Error("Arquivo inválido para upload.");
  }

  const props = PropertiesService.getScriptProperties();
  const GH_USER = props.getProperty("GH_USER");
  const GH_REPO = props.getProperty("GH_REPO");
  const GH_TOKEN = props.getProperty("GH_TOKEN");
  const GH_BRANCH = props.getProperty("GH_BRANCH") || "main";
  const DRIVE_FOLDER_ID = props.getProperty("DRIVE_FOLDER_ID") || DEFAULT_DRIVE_BACKUP_FOLDER_ID;

  if (!GH_USER || !GH_REPO || !GH_TOKEN) {
    throw new Error("Configure GH_USER, GH_REPO e GH_TOKEN nas Propriedades do script.");
  }

  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");
  const originalName = String(file.name || "midia.png")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  const nomeArquivo = `upload_${timestamp}_${originalName}`;
  const mimeType = file.mimeType || "image/png";

  const blob = Utilities.newBlob(
    Utilities.base64Decode(file.base64),
    mimeType,
    nomeArquivo
  );

  salvarBackupDrive(blob, DRIVE_FOLDER_ID);

  const rawUrl = enviarParaGitHub(
    GH_USER.trim(),
    GH_REPO.trim(),
    GH_TOKEN.trim(),
    GH_BRANCH.trim(),
    `posts/${nomeArquivo}`,
    file.base64,
    `Upload ${nomeArquivo}`
  );

  return { url: rawUrl };
}

function obterDadosCRM() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_ABA);
  if (!sheet) throw new Error(`Aba "${NOME_ABA}" não encontrada.`);

  const dados = sheet.getDataRange().getValues();
  const tz = Session.getScriptTimeZone();
  const posts = [];

  const stats = {
    total: 0, gerar: 0, revisar: 0, agendado: 0, publicado: 0, erro: 0,
    porTipo: { IMAGEM: 0, CARROSSEL: 0, REELS: 0, TEXTO: 0 }
  };

  for (let i = 1; i < dados.length; i++) {
    const linha = i + 1;
    const tema = String(dados[i][1] || "").trim();
    const statusRaw = String(dados[i][4] || "").trim();
    if (!tema && !statusRaw && !dados[i][0]) continue;

    let dataIso = "";
    let dataBr = "";
    const valorData = dados[i][0];
    if (valorData instanceof Date && !isNaN(valorData.getTime())) {
      dataIso = Utilities.formatDate(valorData, tz, "yyyy-MM-dd'T'HH:mm");
      dataBr = Utilities.formatDate(valorData, tz, "dd/MM/yyyy HH:mm");
    } else if (valorData) {
      const parsed = new Date(valorData);
      if (!isNaN(parsed.getTime())) {
        dataIso = Utilities.formatDate(parsed, tz, "yyyy-MM-dd'T'HH:mm");
        dataBr = Utilities.formatDate(parsed, tz, "dd/MM/yyyy HH:mm");
      } else {
        dataBr = String(valorData);
      }
    }

    const tipo = String(dados[i][6] || "IMAGEM").trim().toUpperCase();
    const statusUpper = statusRaw.toUpperCase();

    stats.total++;
    if (statusUpper === "GERAR") stats.gerar++;
    else if (statusUpper === "REVISAR") stats.revisar++;
    else if (statusUpper === "AGENDADO") stats.agendado++;
    else if (statusUpper === "PUBLICADO") stats.publicado++;
    else if (statusUpper.startsWith("ERRO")) stats.erro++;

    const tipoNorm = (tipo === "CARROSSEL_HQ") ? "CARROSSEL" : tipo;
    if (stats.porTipo.hasOwnProperty(tipoNorm)) stats.porTipo[tipoNorm]++;
    else stats.porTipo.TEXTO++;

    posts.push({
      linha: linha,
      dataIso: dataIso,
      dataBr: dataBr,
      tema: tema,
      urlImagem: String(dados[i][2] || "").trim(),
      legenda: String(dados[i][3] || "").trim(),
      status: statusRaw || "GERAR",
      idPost: String(dados[i][5] || "").trim(),
      tipo: tipo,
      promptFlow: String(dados[i][7] || "").trim(),
      estiloReels: String(dados[i][8] || "Motion Vetorial").trim(),
      estiloCarrossel: String(dados[i][9] || "HQ Vitrine da Esquerda").trim()
    });
  }

  return { posts: posts.reverse(), stats: stats };
}

function salvarPostCRM(post) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_ABA);
  if (!sheet) throw new Error(`Aba "${NOME_ABA}" não encontrada.`);

  let dataValor = "";
  if (post.dataIso) {
    const partes = String(post.dataIso).split("T");
    if (partes.length === 2) {
      const [ano, mes, dia] = partes[0].split("-").map(Number);
      const [hora, min] = partes[1].split(":").map(Number);
      dataValor = new Date(ano, mes - 1, dia, hora, min);
    } else {
      dataValor = new Date(post.dataIso);
    }
  }

  const linhaAlvo = post.linha && Number(post.linha) >= 2 ? Number(post.linha) : sheet.getLastRow() + 1;

  sheet.getRange(linhaAlvo, 1).setValue(dataValor);
  sheet.getRange(linhaAlvo, 2).setValue(String(post.tema || "").trim());
  sheet.getRange(linhaAlvo, 3).setValue(String(post.urlImagem || "").trim());
  sheet.getRange(linhaAlvo, 4).setValue(String(post.legenda || "").trim());
  sheet.getRange(linhaAlvo, 5).setValue(String(post.status || "GERAR").trim());
  sheet.getRange(linhaAlvo, 7).setValue(String(post.tipo || "IMAGEM").trim().toUpperCase());
  sheet.getRange(linhaAlvo, 8).setValue(String(post.promptFlow || "").trim());
  sheet.getRange(linhaAlvo, 9).setValue(String(post.estiloReels || "Motion Vetorial").trim());
  sheet.getRange(linhaAlvo, 10).setValue(String(post.estiloCarrossel || "HQ Vitrine da Esquerda").trim());

  return obterDadosCRM();
}

function excluirPostCRM(linha) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_ABA);
  if (!sheet) throw new Error(`Aba "${NOME_ABA}" não encontrada.`);
  const numLinha = Number(linha);
  if (numLinha < 2 || numLinha > sheet.getLastRow()) {
    throw new Error("Linha inválida para exclusão.");
  }
  sheet.deleteRow(numLinha);
  return obterDadosCRM();
}

function executarProcessamentoCRM() {
  processarPosts();
  return obterDadosCRM();
}

// ============================================================================
// AUTOMAÇÃO DE POSTS (PLANILHA + ACIONADOR)
// ============================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Automação Instagram")
    .addItem("Processar Posts Agora", "processarPosts")
    .addItem("Renovar Token do Instagram", "renovarTokenInstagram")
    .addToUi();
}

function processarPosts() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_ABA);
  if (!sheet) throw new Error(`Aba "${NOME_ABA}" não encontrada na planilha.`);

  const dados = sheet.getDataRange().getValues();
  if (dados.length < 2) return;

  const agora = new Date();
  const props = PropertiesService.getScriptProperties();
  const GEMINI_KEY = props.getProperty("GEMINI_KEY");
  const CF_ACCOUNT_ID = props.getProperty("CF_ACCOUNT_ID");
  const CF_API_TOKEN = props.getProperty("CF_API_TOKEN");
  const IG_TOKEN = props.getProperty("IG_TOKEN");
  const IG_USER_ID = props.getProperty("IG_USER_ID");
  const GH_USER = props.getProperty("GH_USER");
  const GH_REPO = props.getProperty("GH_REPO");
  const GH_TOKEN = props.getProperty("GH_TOKEN");
  const GH_BRANCH = props.getProperty("GH_BRANCH") || "main";
  const DRIVE_FOLDER_ID = props.getProperty("DRIVE_FOLDER_ID") || DEFAULT_DRIVE_BACKUP_FOLDER_ID;

  for (let i = 1; i < dados.length; i++) {
    const linha = i + 1;
    const valorData = dados[i][0];
    const tema = String(dados[i][1] || "").trim();
    const urlMidia = String(dados[i][2] || "").trim();
    const legenda = String(dados[i][3] || "").trim();
    const status = String(dados[i][4] || "").trim();
    const tipoPost = String(dados[i][6] || "TEXTO").trim().toUpperCase();
    const estiloReels = String(dados[i][8] || "Motion Vetorial").trim();

    if (status === "GERAR" && tema !== "") {
      if (tipoPost === "CARROSSEL" || tipoPost === "CARROSSEL_HQ") {
        // Carrosséis são gerados pelo Nano Banana 3 no Gemini (não usar Cloudflare/Playwright)
        continue;
      }
      try {
        if (!GEMINI_KEY) throw new Error("GEMINI_KEY não configurada.");

        const pacote = gerarConteudo(tema, tipoPost, GEMINI_KEY, estiloReels);
        sheet.getRange(linha, 4).setValue(pacote.legenda);

        if (tipoPost === "REELS") {
          sheet.getRange(linha, 8).setValue(pacote.prompt_flow || "");
          sheet.getRange(linha, 5).setValue("REVISAR");
        } else if (tipoPost === "CARROSSEL" || tipoPost === "CARROSSEL_HQ") {
          if (!CF_ACCOUNT_ID || !CF_API_TOKEN) throw new Error("Configure CF_ACCOUNT_ID e CF_API_TOKEN.");
          if (!GH_USER || !GH_REPO || !GH_TOKEN) throw new Error("Configure GH_USER, GH_REPO e GH_TOKEN.");

          const hq = pacote.hq;
          if (!hq || !Array.isArray(hq.paineis_prompt) || hq.paineis_prompt.length < 7) {
            throw new Error("Gemini não retornou os 7 painéis do Carrossel HQ.");
          }

          const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");
          const rawUrls = [];

          for (let p = 0; p < 7; p++) {
            const promptLimpo = `${hq.paineis_prompt[p]}, ${IDENTIDADE_HQ.estiloBase}, colors ${IDENTIDADE_HQ.paleta}, ${IDENTIDADE_HQ.travaZeroTexto}`;
            const imgResult = gerarImagemCloudflare(promptLimpo, CF_ACCOUNT_ID, CF_API_TOKEN);
            const nomeRaw = `raw_L${linha}_${timestamp}_${p + 1}.png`;
            const urlRaw = enviarParaGitHub(
              GH_USER.trim(),
              GH_REPO.trim(),
              GH_TOKEN.trim(),
              GH_BRANCH.trim(),
              `posts/raw/${nomeRaw}`,
              imgResult.base64,
              `Raw HQ panel ${p + 1}`
            );
            rawUrls.push(urlRaw);
          }

          const slidesPayload = [
            { tipo: 1, filename: `hq_L${linha}_${timestamp}_1.png`, edicao: hq.edicao || `Nº ${linha}`, titulo: hq.titulo_capa || "", balao: hq.baloes[0] || "", img1: rawUrls[0] },
            { tipo: 2, filename: `hq_L${linha}_${timestamp}_2.png`, balao: hq.baloes[1] || "", img1: rawUrls[1], img2: rawUrls[2] },
            { tipo: 3, filename: `hq_L${linha}_${timestamp}_3.png`, balao: hq.baloes[2] || "", img1: rawUrls[3], img2: rawUrls[4] },
            { tipo: 4, filename: `hq_L${linha}_${timestamp}_4.png`, dataCaixa: hq.data_caixa || "VIRADA", balao: hq.baloes[3] || "", img1: rawUrls[5] },
            { tipo: 5, filename: `hq_L${linha}_${timestamp}_5.png`, balao: hq.baloes[4] || "", cta: hq.cta_rodape || "COMENTE SUA OPINIÃO!", img1: rawUrls[6] }
          ];

          dispararGitHubActionsHQ_(GH_USER.trim(), GH_REPO.trim(), GH_TOKEN.trim(), { slides: slidesPayload });

          const finais = slidesPayload.map(s => `https://raw.githubusercontent.com/${GH_USER.trim()}/${GH_REPO.trim()}/${GH_BRANCH.trim()}/posts/${s.filename}`);
          sheet.getRange(linha, 3).setValue(finais.join("\n"));
          sheet.getRange(linha, 5).setValue("REVISAR");
        } else if (tipoPost === "IMAGEM") {
          if (!CF_ACCOUNT_ID || !CF_API_TOKEN) throw new Error("Configure CF_ACCOUNT_ID e CF_API_TOKEN.");
          if (!GH_USER || !GH_REPO || !GH_TOKEN) throw new Error("Configure GH_USER, GH_REPO e GH_TOKEN.");

          const prompts = Array.isArray(pacote.prompts_imagem) ? pacote.prompts_imagem : [];
          if (prompts.length === 0) throw new Error("Gemini não retornou prompt de imagem.");

          const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");
          const promptFinal = `${prompts[0]}, ${IDENTIDADE_HQ.estiloBase}, colors ${IDENTIDADE_HQ.paleta}, ${IDENTIDADE_HQ.travaZeroTexto}`;
          const imgResult = gerarImagemCloudflare(promptFinal, CF_ACCOUNT_ID, CF_API_TOKEN);
          const nomeArquivo = `post_L${linha}_${timestamp}_1.png`;
          const blob = Utilities.newBlob(
            Utilities.base64Decode(imgResult.base64),
            imgResult.mimeType || "image/png",
            nomeArquivo
          );

          salvarBackupDrive(blob, DRIVE_FOLDER_ID);

          const rawUrl = enviarParaGitHub(
            GH_USER.trim(), GH_REPO.trim(), GH_TOKEN.trim(), GH_BRANCH.trim(),
            `posts/${nomeArquivo}`, imgResult.base64, `Add ${nomeArquivo}`
          );

          sheet.getRange(linha, 3).setValue(rawUrl);
          sheet.getRange(linha, 5).setValue("REVISAR");
        } else {
          sheet.getRange(linha, 5).setValue("REVISAR");
        }
      } catch (erro) {
        sheet.getRange(linha, 5).setValue("ERRO: " + erro.message);
      }
      continue;
    }

    let urlMidiaAtual = urlMidia;
    if (urlMidiaAtual && urlMidiaAtual.indexOf("drive.google.com") !== -1 && GH_USER && GH_REPO && GH_TOKEN) {
      try {
        urlMidiaAtual = sincronizarDriveParaGitHub_(
          sheet, linha, urlMidiaAtual,
          GH_USER.trim(), GH_REPO.trim(), GH_TOKEN.trim(), GH_BRANCH.trim()
        );
      } catch (erroSync) {
        sheet.getRange(linha, 5).setValue("ERRO: " + erroSync.message);
        continue;
      }
    }

    if (status === "AGENDADO" && urlMidiaAtual !== "" && legenda !== "") {
      const dataAgendada = valorData instanceof Date ? valorData : new Date(valorData);
      if (isNaN(dataAgendada.getTime())) {
        sheet.getRange(linha, 5).setValue("ERRO: Data_Hora inválida.");
        continue;
      }

      if (dataAgendada <= agora) {
        try {
          if (!IG_TOKEN || !IG_USER_ID) throw new Error("IG_TOKEN ou IG_USER_ID não configurados.");
          const postId = publicarNoInstagram(urlMidiaAtual, legenda, IG_USER_ID.trim(), IG_TOKEN.trim());
          sheet.getRange(linha, 5).setValue("PUBLICADO");
          sheet.getRange(linha, 6).setValue(postId);
        } catch (erro) {
          sheet.getRange(linha, 5).setValue("ERRO: " + erro.message);
        }
      }
    }
  }
}

function dispararGitHubActionsHQ_(owner, repo, token, clientPayload) {
  const url = `https://api.github.com/repos/${owner}/${repo}/dispatches`;
  const res = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    },
    payload: JSON.stringify({
      event_type: "render-hq",
      client_payload: clientPayload
    }),
    muteHttpExceptions: true
  });

  const code = res.getResponseCode();
  if (code !== 204 && (code < 200 || code >= 300)) {
    throw new Error(`GitHub Actions Dispatch (${code}): ${res.getContentText()}`);
  }
}

function gerarConteudo(tema, tipoPost, apiKey, estiloReels) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent?key=${apiKey.trim()}`;

  let formatoJson = `{"legenda": "...", "prompts_imagem": ["..."], "prompt_flow": "..."}`;
  let instrucaoMidia = "";

  if (tipoPost === "IMAGEM") {
    instrucaoMidia = `Gere exatamente 1 prompt visual em inglês em "prompts_imagem" descrevendo uma cena de HQ impasto sem nenhum texto ou placa.`;
  } else if (tipoPost === "CARROSSEL" || tipoPost === "CARROSSEL_HQ") {
    formatoJson = `{"legenda": "...", "hq": {"emocao": "...", "edicao": "Nº 01", "titulo_capa": "...", "data_caixa": "...", "cta_rodape": "...", "baloes": ["...", "...", "...", "...", "..."], "paineis_prompt": ["...", "...", "...", "...", "...", "...", "..."]}}`;
    instrucaoMidia = [
      `Para "hq", crie um roteiro de 5 slides seguindo a identidade Carrossel HQ Vitrine da Esquerda:`,
      `- "emocao": escolha 1 das 16 emoções que melhor traduz o tema e ajuste a expressão facial, direção das pinceladas e peso do vermelho vs grafite nos prompts.`,
      `- "edicao": "Nº 01" (ou número apropriado).`,
      `- "titulo_capa": título curto e forte em PT-BR (2 a 4 palavras).`,
      `- "data_caixa": data ou marco curto do clímax para o Slide 4 (ex: "NOV • 2026").`,
      `- "cta_rodape": chamada de ação curta para o rodapé do Slide 5 (ex: "COMENTE E COMPARTILHE!").`,
      `- "baloes": EXATAMENTE 5 falas curtas em Português do Brasil (MÁXIMO 4 a 5 palavras cada balão, para os slides 1, 2, 3, 4 e 5).`,
      `- "paineis_prompt": EXATAMENTE 7 prompts em INGLÊS (SEM NENHUM TEXTO, letra ou número) descrevendo:`,
      `  [0] Slide 1 Capa: pose em perspectiva heroica com traços físicos reais (se for Lula, mão esquerda com 4 dedos sem mindinho);`,
      `  [1] Slide 2 Painel Topo: plano aberto contextual;`,
      `  [2] Slide 2 Painel Base: close-up expressivo;`,
      `  [3] Slide 3 Painel Topo: plano aberto de conflito;`,
      `  [4] Slide 3 Painel Base: close-up expressivo de reação;`,
      `  [5] Slide 4 Clímax: quadro único épico em ângulo baixo;`,
      `  [6] Slide 5 Fechamento: quadro único simbólico/acolhedor.`
    ].join(" ");
  } else if (tipoPost === "REELS") {
    const nomeEstilo = estiloReels && ESTILOS_REELS[estiloReels] ? estiloReels : "Motion Vetorial";
    const regraEstilo = ESTILOS_REELS[nomeEstilo];
    instrucaoMidia = [
      `Gere em "prompt_flow" um roteiro completo para Reel vertical (9:16, 20s a 45s) seguindo EXCLUSIVAMENTE o estilo selecionado "${nomeEstilo}": ${regraEstilo}.`,
      `Inclua NARRAÇÃO (PT-BR) + CENAS detalhadas mantendo todo texto na tela em português do Brasil.`
    ].join(" ");
  }

  const prompt = [
    `Crie um conteúdo para Instagram sobre o tema: "${tema}".`,
    `Responda APENAS com um JSON válido (sem blocos de código markdown) no formato:`,
    formatoJson,
    `Regras para "legenda": em português do Brasil com acentuação correta, tom ${CONFIG_ESTILO.tomLegenda}, ${CONFIG_ESTILO.cta}, ${CONFIG_ESTILO.hashtags}. ${CONFIG_ESTILO.restricoesLegenda}`,
    instrucaoMidia
  ].join("\n");

  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  const json = JSON.parse(response.getContentText());

  if (code !== 200 || !json.candidates || !json.candidates[0]?.content?.parts) {
    const msg = json.error?.message || `HTTP ${code}`;
    throw new Error(`Gemini Texto: ${msg}`);
  }

  const textoBruto = json.candidates[0].content.parts.map(p => p.text || "").join("").trim();
  const limpo = textoBruto.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();

  try {
    return JSON.parse(limpo);
  } catch (e) {
    throw new Error("Gemini não retornou JSON válido. Tente novamente.");
  }
}

function gerarImagemCloudflare(promptVisual, accountId, apiToken) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId.trim()}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: `Bearer ${apiToken.trim()}` },
    payload: JSON.stringify({ prompt: String(promptVisual).slice(0, 2000), steps: 6 }),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  const json = JSON.parse(response.getContentText());
  if (code !== 200 || !json.success || !json.result?.image) {
    throw new Error(`Cloudflare AI: ${json.errors?.[0]?.message || `HTTP ${code}`}`);
  }

  return { base64: json.result.image, mimeType: "image/png" };
}

function salvarBackupDrive(blob, folderId) {
  DriveApp.getFolderById(folderId).createFile(blob);
}

function extrairIdDrive_(url) {
  const m1 = String(url).match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function sincronizarDriveParaGitHub_(sheet, linha, urlMidia, owner, repo, token, branch) {
  const urls = String(urlMidia).split(/[\n,]+/).map(u => u.trim()).filter(Boolean);
  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");
  let alterou = false;

  const novasUrls = urls.map((u, idx) => {
    if (u.indexOf("drive.google.com") === -1) return u;
    const fileId = extrairIdDrive_(u);
    if (!fileId) return u;

    const file = DriveApp.getFileById(fileId);
    const blob = file.getBlob();
    const mime = blob.getContentType() || "image/jpeg";
    const ext = mime.indexOf("png") !== -1 ? "png" : (mime.indexOf("mp4") !== -1 ? "mp4" : "jpg");
    const nomeArquivo = `slide_L${linha}_${timestamp}_${idx + 1}.${ext}`;
    const base64 = Utilities.base64Encode(blob.getBytes());

    const rawUrl = enviarParaGitHub(
      owner, repo, token, branch,
      `posts/${nomeArquivo}`,
      base64,
      `Sync Drive -> GitHub (${nomeArquivo})`
    );
    alterou = true;
    return rawUrl;
  });

  const resultado = novasUrls.join("\n");
  if (alterou) {
    sheet.getRange(linha, 3).setValue(resultado);
  }
  return resultado;
}

function enviarParaGitHub(owner, repo, token, branch, path, base64Content, commitMessage) {
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const response = UrlFetchApp.fetch(apiUrl, {
    method: "put",
    contentType: "application/json",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    },
    payload: JSON.stringify({ message: commitMessage, content: base64Content, branch: branch }),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    const err = JSON.parse(response.getContentText() || "{}");
    throw new Error(`GitHub (${code}): ${err.message || "Falha no upload"}`);
  }
  return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
}

function publicarNoInstagram(urlMidia, caption, igUserId, accessToken) {
  const urls = urlMidia.split(/[\n,]+/).map(u => u.trim()).filter(u => u !== "");
  if (urls.length === 0) throw new Error("Nenhuma URL de mídia válida encontrada.");

  let creationId;
  if (urls.length > 1) {
    const childrenIds = urls.map(u => criarContainerMidia(igUserId, accessToken, u, null, true));
    childrenIds.forEach(id => aguardarProcessamentoMidia(id, accessToken));
    const carouselRes = requisitarGraphApi(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${igUserId}/media`,
      { media_type: "CAROUSEL", children: childrenIds.join(","), caption: caption, access_token: accessToken }
    );
    creationId = carouselRes.id;
  } else {
    creationId = criarContainerMidia(igUserId, accessToken, urls[0], caption, false);
  }

  aguardarProcessamentoMidia(creationId, accessToken);
  const publishData = requisitarGraphApi(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${igUserId}/media_publish`,
    { creation_id: creationId, access_token: accessToken }
  );
  return publishData.id;
}

function criarContainerMidia(igUserId, accessToken, url, caption, isCarouselItem) {
  const ehVideo = /\.(mp4|mov)(\?.*)?$/i.test(url);
  const payload = { access_token: accessToken };
  if (ehVideo) {
    payload.media_type = isCarouselItem ? "VIDEO" : "REELS";
    payload.video_url = url;
  } else {
    payload.image_url = url;
  }
  if (isCarouselItem) payload.is_carousel_item = true;
  else if (caption) payload.caption = caption;

  return requisitarGraphApi(`https://graph.facebook.com/${GRAPH_API_VERSION}/${igUserId}/media`, payload).id;
}

function aguardarProcessamentoMidia(creationId, accessToken) {
  const checkUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`;
  for (let i = 0; i < 12; i++) {
    const data = JSON.parse(UrlFetchApp.fetch(checkUrl, { muteHttpExceptions: true }).getContentText());
    if (data.status_code === "FINISHED") return;
    if (data.status_code === "ERROR" || data.status_code === "EXPIRED") {
      throw new Error(`Processamento Meta (${data.status_code}): ${data.status || "falha no arquivo"}`);
    }
    Utilities.sleep(5000);
  }
  throw new Error("Tempo limite excedido aguardando processamento da mídia na Meta.");
}

function requisitarGraphApi(url, payload) {
  const res = UrlFetchApp.fetch(url, { method: "post", payload: payload, muteHttpExceptions: true });
  const code = res.getResponseCode();
  const data = JSON.parse(res.getContentText());
  if (code < 200 || code >= 300 || data.error) {
    throw new Error(`Instagram API: ${data.error?.message || `HTTP ${code}`}`);
  }
  return data;
}

function renovarTokenInstagram() {
  const props = PropertiesService.getScriptProperties();
  const tokenAtual = props.getProperty("IG_TOKEN");
  const appId = props.getProperty("FB_APP_ID");
  const appSecret = props.getProperty("FB_APP_SECRET");
  if (!tokenAtual || !appId || !appSecret) throw new Error("Configure IG_TOKEN, FB_APP_ID e FB_APP_SECRET.");

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(tokenAtual)}`;
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const data = JSON.parse(res.getContentText());
  if (!data.access_token) throw new Error(`Falha ao renovar token: ${data.error?.message || res.getContentText()}`);

  props.setProperty("IG_TOKEN", data.access_token);
  SpreadsheetApp.getUi().alert("Token do Instagram renovado com sucesso por mais 60 dias!");
}
