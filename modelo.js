// ===================== MODELO DA MIRA (v0) =====================
// Mesmo codigo roda na pagina e no Worker. Sem DOM aqui.
// v0: os fundos dos mapas sao SINTETICOS (paletas aproximadas). As notas sao demonstracao.

var VERSAO_MODELO = "v0.8";
var N_AMOSTRAS = 1000;         // pixels de fundo por mapa
var PESO_CONTORNO = 0.6;       // w: peso do contraste mira-contorno (calibrar no teste P1)
var GAMMA_NA_MIRA = false;     // medido em 22/11 (G2): a mira fica 255,255,0 com gamma 1.6, 2.2 e 3.5
var CR_POR_CU = [300, 1000, 3000, 10000, 1000000];

// ---------- mapas (paletas PROVISORIAS) ----------
// material: [r,g,b, peso]
var MAPAS = [
  { id: "ancient", nome: "Ancient", pool: "atual", mat: [[96,110,70,3],[150,140,115,3],[45,50,40,2],[70,100,95,1],[170,190,200,1]] },
  { id: "anubis", nome: "Anubis", pool: "atual", mat: [[196,168,120,4],[60,140,140,1.5],[70,60,45,2],[180,205,225,1],[150,120,85,1.5]] },
  { id: "cache", nome: "Cache", pool: "atual", mat: [[140,140,135,4],[70,100,70,2],[190,170,90,1],[50,50,50,2],[190,205,220,1]] },
  { id: "dust2", nome: "Dust II", pool: "atual", mat: [[215,190,145,4],[200,175,130,3],[175,200,230,1.5],[110,90,65,1.5],[120,85,55,1]] },
  { id: "inferno", nome: "Inferno", pool: "atual", mat: [[170,100,70,3],[205,185,150,3],[60,45,35,2],[110,75,50,1.5],[80,100,60,1]] },
  { id: "mirage", nome: "Mirage", pool: "atual", mat: [[210,190,150,4],[80,120,160,1],[90,75,60,2],[190,210,230,1],[130,95,60,1.5]] },
  { id: "nuke", nome: "Nuke", pool: "atual", mat: [[130,135,140,4],[70,110,150,2],[215,215,210,1.5],[40,42,45,2],[200,150,60,1]] }
];

// Distancia media dos duelos por mapa, em metros. PROVISORIO: 20 m em todos ate o
// gerar_cfg.py medir os duelos anotados (posicoes/distancias.json).
var DIST_PROVISORIA = true;
var DIST_MAPA = { ancient: 20, anubis: 20, cache: 20, dust2: 20, inferno: 20, mirage: 20, nuke: 20, overpass: 20, train: 20, vertigo: 20, cobblestone: 20 };

// pesos pelo ranking: o 1o vale n, o 2o vale n-1... Sem ranking, todos pesam igual.
function pesosRanking(ranking) {
  var p = MAPAS.map(function () { return 0; });
  if (!ranking || !ranking.length) { // sem ranking: so os mapas com prints reais pesam (os de fundo inventado ficam de fora)
    var reais = MAPAS.filter(function (m) { return fonteMapa(m) !== "sintetico"; }).length || MAPAS.length;
    return MAPAS.map(function (m) { return (fonteMapa(m) !== "sintetico" || reais === MAPAS.length) ? 1 / reais : 0; });
  }
  var n = ranking.length, tot = n * (n + 1) / 2;
  ranking.forEach(function (id, i) { var m = MAPAS.findIndex(function (x) { return x.id === id; }); if (m >= 0) p[m] = (n - i) / tot; });
  return p;
}
function distanciaMedia(pesos) { var d = 0; MAPAS.forEach(function (m, i) { d += pesos[i] * DIST_MAPA[m.id]; }); return d; }

function prng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function escolherMaterial(mat, r) {
  var tot = 0, i; for (i = 0; i < mat.length; i++) tot += mat[i][3];
  var x = r * tot; for (i = 0; i < mat.length; i++) { x -= mat[i][3]; if (x <= 0) return mat[i]; }
  return mat[mat.length - 1];
}
function variar(m, rnd) {
  var luz = Math.exp((rnd() - 0.5) * 0.7);         // sombra/luz
  var out = [];
  for (var k = 0; k < 3; k++) {
    var v = m[k] * luz + (rnd() - 0.5) * 14;
    out.push(Math.max(0, Math.min(255, Math.round(v))));
  }
  return out;
}
function b64(s) {
  if (typeof atob === "function") { var t = atob(s), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }
  return new Uint8Array(Buffer.from(s, "base64"));
}
function fonteMapa(mapa) { return (typeof FUNDOS_REAIS !== "undefined" && FUNDOS_REAIS[mapa.id]) ? (FUNDOS_REAIS[mapa.id].fonte || "wiki") : "sintetico"; }
function amostrasMapa(mapa) {
  if (fonteMapa(mapa) !== "sintetico") return b64(FUNDOS_REAIS[mapa.id].a);
  var rnd = prng(hashStr(mapa.id));
  var a = new Uint8Array(N_AMOSTRAS * 3);
  for (var i = 0; i < N_AMOSTRAS; i++) {
    var c = variar(escolherMaterial(mapa.mat, rnd()), rnd);
    a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2];
  }
  return a;
}
// recorte sintetico N x N para previa (blocos de material com ruido)
function recorteMapa(mapa, N, variante) {
  if (fonteMapa(mapa) !== "sintetico") return b64(FUNDOS_REAIS[mapa.id].r);
  var rnd = prng(hashStr(mapa.id + ":" + (variante || 0)));
  var img = new Uint8Array(N * N * 3);
  var cortes = [];
  for (var k = 0; k < 4; k++) cortes.push({ x: rnd() * N, y: rnd() * N, ang: rnd() * Math.PI, m: escolherMaterial(mapa.mat, rnd()) });
  var base = escolherMaterial(mapa.mat, rnd());
  var grad = (rnd() - 0.5) * 0.6;
  for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
    var m = base;
    for (var c = 0; c < cortes.length; c++) {
      var ct = cortes[c];
      if ((x - ct.x) * Math.cos(ct.ang) + (y - ct.y) * Math.sin(ct.ang) > 0) m = ct.m;
    }
    var luz = 1 + grad * (y / N - 0.5) + (rnd() - 0.5) * 0.08;
    var i = (y * N + x) * 3;
    for (var k2 = 0; k2 < 3; k2++) img[i + k2] = Math.max(0, Math.min(255, Math.round(m[k2] * luz + (rnd() - 0.5) * 8)));
  }
  return img;
}

// ---------- cor ----------
function s2l(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function l2s(v) { v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
var CVD = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
};
function oklab(r, g, b) {
  var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
}
// devolve funcao rgb255 -> {lin emitido (para previa), lab percebido}
function criarCaminho(cfg) {
  var g = cfg.gamma / 2.2, S = cfg.sat, Lb = 1 / CR_POR_CU[cfg.cu - 1];
  var visoes = cfg.visao === "naosei" ? ["normal", "deutan"] : [cfg.visao];
  function emitido(rgb, ehMira) {
    var out = [];
    for (var k = 0; k < 3; k++) {
      var v = rgb[k] / 255;
      if (!ehMira || GAMMA_NA_MIRA) v = Math.pow(v, g);
      out.push(s2l(v));
    }
    var Y = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
    for (k = 0; k < 3; k++) out[k] = Math.max(0, Math.min(1, Y + S * (out[k] - Y)));
    for (k = 0; k < 3; k++) out[k] = Lb + (1 - Lb) * out[k];
    return out;
  }
  function percebido(e, visao) {
    var r = e[0], gg = e[1], b = e[2];
    if (visao !== "normal") {
      var M = CVD[visao];
      var r2 = M[0] * r + M[1] * gg + M[2] * b, g2 = M[3] * r + M[4] * gg + M[5] * b, b2 = M[6] * r + M[7] * gg + M[8] * b;
      r = Math.max(0, Math.min(1, r2)); gg = Math.max(0, Math.min(1, g2)); b = Math.max(0, Math.min(1, b2));
    }
    return labDe(r, gg, b);
  }
  return { emitido: emitido, percebido: percebido, visoes: visoes };
}

// ---------- geometria ----------
function paridade(cfg) { return { x: cfg.w % 2, y: cfg.h % 2 }; }
function escalaTela(cfg) {
  if (cfg.modo === "nativa") return { sx: 1, sy: 1 };
  if (cfg.modo === "esticada") return { sx: cfg.W / cfg.w, sy: cfg.H / cfg.h };
  return { sx: cfg.H / cfg.h, sy: cfg.H / cfg.h };
}
function faixa(c, t) { var a = Math.floor(c - t / 2 + 1e-9); return [a, a + t]; }
// Medido nas prints C (1280x960 e 1279x959): o CS2 desenha a mira em volta do pixel floor(n/2).
// Em resolucao par esse e o centro real; em resolucao impar o centro real fica 0,5 px depois.
function centroJogo(n) { return Math.floor(n / 2); }
// Desvio de um eixo em pixels do jogo; negativo = para cima ou para a esquerda.
// tipo "linha": so a cor. "nenhum", "cheio" ou "meio": o desenho inteiro (linha + contorno).
function desvioEixo(n, T, tipo) {
  var f = faixa(centroJogo(n), T), a = f[0], b = f[1];
  if (tipo === "meio") a -= 1;   // meio contorno: 1 px so em cima e a esquerda (prints C)
  return (a + b) / 2 - n / 2;
}
var MRAD_MEIO_PX_1280 = 0.5 * 1500 / 960;   // 0,5 px na 1280x960 = 0,78 mrad
function desvioMira(cfg, T, tipo) {
  var e = escalaTela(cfg), mr = 1500 / cfg.h;   // mrad por pixel do jogo (o FOV vertical do CS2 e fixo)
  var dx = desvioEixo(cfg.w, T, tipo), dy = desvioEixo(cfg.h, T, tipo);
  var lx = desvioEixo(cfg.w, T, "linha"), ly = desvioEixo(cfg.h, T, "linha");
  var ang = Math.sqrt((dx * dx + dy * dy) / 2) * mr;
  // Headshots perdidos a cada 100 primeiros tiros, jogador pro: 0,8 com 0,5 px na 1280x960 (video 1),
  // crescendo com o quadrado do desvio (1 px = 3,2, como na simulacao do meio contorno).
  return { desenho: { x: dx, y: dy }, linha: { x: lx, y: ly }, tela: { x: dx * e.sx, y: dy * e.sy }, mrad: ang, hs: 0.8 * Math.pow(ang / MRAD_MEIO_PX_1280, 2) };
}
function nitidez(cfg, T) {
  var e = escalaTela(cfg);
  function eixo(n, s, N) {
    var f = faixa(centroJogo(n), T);
    var a = N / 2 + (f[0] - n / 2) * s, b = N / 2 + (f[1] - n / 2) * s;
    var puros = Math.max(0, Math.floor(b + 1e-9) - Math.ceil(a - 1e-9));
    var tocados = Math.ceil(b - 1e-9) - Math.floor(a + 1e-9);
    return tocados > 0 ? (puros + 0.5 * (tocados - puros)) / tocados : 1;
  }
  return (eixo(cfg.w, e.sx, cfg.W) + eixo(cfg.h, e.sy, cfg.H)) / 2;
}
function desvioTela(cfg, T) { return desvioMira(cfg, T, "nenhum").tela; }
var ESPESSURAS = [1, 2, 3, 4];
function escolherFormato(cfg) {
  var p = paridade(cfg);
  // espessuras com o menor desvio da linha nesta resolucao
  var lista = ESPESSURAS.map(function (t) { var d = desvioMira(cfg, t, "nenhum").desenho; return { t: t, d: Math.abs(d.x) + Math.abs(d.y) }; });
  var menor = Math.min.apply(null, lista.map(function (x) { return x.d; }));
  var opcoes = lista.filter(function (x) { return x.d < menor + 1e-9; }).map(function (x) { return x.t; });
  var aviso = "";
  if (p.x !== p.y) aviso = "Largura e altura com paridades diferentes: as linhas verticais e horizontais não centralizam com a mesma espessura.";
  else if (p.y === 1) aviso = "Resolução ímpar: o CS2 arredonda o centro para baixo, então nenhuma espessura fica no centro. O melhor possível aqui é 0,5 px torto; numa resolução par a mira fica no centro.";
  var esc = cfg.h / 1080;
  var auto = !cfg.espessura || cfg.espessura === "auto";
  var T = auto ? (cfg.tamanho === "grande" ? opcoes[opcoes.length - 1] : opcoes[0]) : +cfg.espessura;
  var Lbase = { pequena: 4, media: 6, grande: 9 }[cfg.tamanho];
  var Gbase = { fechado: 0, normal: 2, aberto: 4 }[cfg.gap];
  var L = Math.max(2, Math.round(Lbase * esc)), G = Math.round(Gbase * esc);
  var ponto = cfg.estilo === "ponto" || cfg.estilo === "cruzponto";
  if (cfg.estilo === "ponto") L = 0;
  return { T: T, L: L, G: G, ponto: ponto, tEstilo: cfg.estilo === "t", aviso: aviso, opcoes: opcoes, auto: auto };
}
// cx, cy = centro do jogo (centroJogo). Os bracos nascem G px depois da borda da linha,
// simetricos em volta dela, como nas prints.
function retangulos(f, cx, cy) {
  var r = [], ya = faixa(cy, f.T), xa = faixa(cx, f.T);
  if (f.L > 0) {
    r.push([xa[1] + f.G, ya[0], xa[1] + f.G + f.L, ya[1]]);
    r.push([xa[0] - f.G - f.L, ya[0], xa[0] - f.G, ya[1]]);
    r.push([xa[0], ya[1] + f.G, xa[1], ya[1] + f.G + f.L]);
    if (!f.tEstilo) r.push([xa[0], ya[0] - f.G - f.L, xa[1], ya[0] - f.G]);
  }
  if (f.ponto) r.push([xa[0], ya[0], xa[1], ya[1]]);
  return r;
}
// contorno: cheio = 1 px de cada lado; meio = 1 px so em cima e a esquerda (medido nas prints C)
function retangulosContorno(rets, tipo) {
  if (tipo === "cheio") return rets.map(function (q) { return [q[0] - 1, q[1] - 1, q[2] + 1, q[3] + 1]; });
  if (tipo === "meio") return rets.map(function (q) { return [q[0] - 1, q[1] - 1, q[2], q[3]]; });
  return [];
}
function diametroCabeca(h, distM) { return (h * 2 / 3) * 8 / (distM / 0.0254); }
function cobertura(cfg, f, tipo, distM) {
  var D = diametroCabeca(cfg.h, distM), r = D / 2;
  var cx = cfg.w / 2, cy = cfg.h / 2;
  var rets = retangulos(f, centroJogo(cfg.w), centroJogo(cfg.h)); rets = rets.concat(retangulosContorno(rets, tipo));
  var passo = Math.max(0.02, D / 200), dentro = 0, coberto = 0;
  for (var y = -r + passo / 2; y < r; y += passo) for (var x = -r + passo / 2; x < r; x += passo) {
    if (x * x + y * y > r * r) continue;
    dentro++;
    var px = cx + x, py = cy + y;
    for (var i = 0; i < rets.length; i++) { var q = rets[i]; if (px >= q[0] && px < q[2] && py >= q[1] && py < q[3]) { coberto++; break; } }
  }
  return dentro ? coberto / dentro : 0;
}

// ---------- metodo do video (o mesmo do mira_cs2.py) ----------
// Parada: Delta E2000 (mediana e pior 5%) + % de pixels com contraste WCAG >= 1,5.
// Movimento: flick de 250 ms, fundo borrado por 1 quadro na taxa de atualizacao da pessoa;
// a mira "apaga" quando o contraste fica abaixo de 1,5 por 1 quadro ou mais.
var LIMITE_CONTRASTE = 1.5, FLICK_MS = 250;
var ANCORA_MEDIANA = [30.9, 63.3], ANCORA_PIOR5 = [9.0, 39.9], ANCORA_CONTRASTE_OK = [45.8, 99.6];
var LIN_W = 120, LIN_N = 48;
var TIPOS_CONTORNO = ["nenhum", "meio", "cheio"];
var CORES_CONTORNO = [[0, 0, 0], [255, 255, 255], [50, 50, 50]];
var NOMES_CONTORNO = ["preto", "branco", "cinza escuro"];
function coresContorno() { return CORES_CONTORNO; }

function fLab(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
function labDe(r, g, b) { // RGB linear -> CIELAB D65 (igual ao mira_cs2)
  var X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  var Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  var Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  var fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz), Y];
}
var RAD = Math.PI / 180, P25 = Math.pow(25, 7);
function de2000(L1, a1, b1, L2, a2, b2) {
  var C1 = Math.sqrt(a1 * a1 + b1 * b1), C2 = Math.sqrt(a2 * a2 + b2 * b2), Cb = (C1 + C2) / 2, Cb7 = Math.pow(Cb, 7);
  var G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + P25)));
  var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  var C1p = Math.sqrt(a1p * a1p + b1 * b1), C2p = Math.sqrt(a2p * a2p + b2 * b2);
  var h1p = (Math.atan2(b1, a1p) / RAD + 360) % 360, h2p = (Math.atan2(b2, a2p) / RAD + 360) % 360;
  var dLp = L2 - L1, dCp = C2p - C1p, zero = C1p * C2p === 0, dhp = h2p - h1p;
  if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; if (zero) dhp = 0;
  var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * RAD / 2);
  var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2, soma = h1p + h2p, hbp;
  if (zero) hbp = soma; else if (Math.abs(h1p - h2p) > 180) hbp = soma < 360 ? (soma + 360) / 2 : (soma - 360) / 2; else hbp = soma / 2;
  var T = 1 - 0.17 * Math.cos((hbp - 30) * RAD) + 0.24 * Math.cos(2 * hbp * RAD) + 0.32 * Math.cos((3 * hbp + 6) * RAD) - 0.20 * Math.cos((4 * hbp - 63) * RAD);
  var dth = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2)), Cbp7 = Math.pow(Cbp, 7);
  var RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + P25)), SL = 1 + 0.015 * (Lbp - 50) * (Lbp - 50) / Math.sqrt(20 + (Lbp - 50) * (Lbp - 50));
  var SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T, RT = -Math.sin(2 * dth * RAD) * RC;
  return Math.sqrt(Math.pow(dLp / SL, 2) + Math.pow(dCp / SC, 2) + Math.pow(dHp / SH, 2) + RT * (dCp / SC) * (dHp / SH));
}
function razao(y1, y2) { return (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05); }
function percentil(ord, q) { var p = q * (ord.length - 1), lo = Math.floor(p), hi = Math.ceil(p); return ord[lo] + (ord[hi] - ord[lo]) * (p - lo); }
function norm(v, a) { return Math.max((v - a[0]) / (a[1] - a[0]), 0); }

function linhasMapa(mapa) {
  if (fonteMapa(mapa) !== "sintetico") return b64(FUNDOS_REAIS[mapa.id].l);
  var rnd = prng(hashStr(mapa.id + ":linhas")), out = new Uint8Array(LIN_N * LIN_W * 3), i = 0;
  while (i < LIN_N * LIN_W) {
    var c = variar(escolherMaterial(mapa.mat, rnd()), rnd), n = 8 + Math.floor(rnd() * 32);
    for (var k = 0; k < n && i < LIN_N * LIN_W; k++, i++) { out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2]; }
  }
  return out;
}

function prepararFundos(cfg, caminho) {
  var quadroMs = 1000 / cfg.hz, dt = FLICK_MS / LIN_W;
  var borrao = Math.max(1, Math.round(LIN_W * quadroMs / FLICK_MS));
  return MAPAS.map(function (mapa) {
    var a = amostrasMapa(mapa), em = new Float64Array(N_AMOSTRAS * 3);
    for (var i = 0; i < N_AMOSTRAS; i++) { var e = caminho.emitido([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], false); em[i * 3] = e[0]; em[i * 3 + 1] = e[1]; em[i * 3 + 2] = e[2]; }
    var li = linhasMapa(mapa), lem = new Float64Array(LIN_N * LIN_W * 3);
    for (i = 0; i < LIN_N * LIN_W; i++) { var e2 = caminho.emitido([li[i * 3], li[i * 3 + 1], li[i * 3 + 2]], false); lem[i * 3] = e2[0]; lem[i * 3 + 1] = e2[1]; lem[i * 3 + 2] = e2[2]; }
    // borrao de 1 quadro (media dos ultimos `borrao` pontos de cada linha)
    var bl = new Float64Array(LIN_N * LIN_W * 3);
    for (var r = 0; r < LIN_N; r++) for (var x = 0; x < LIN_W; x++) {
      var ini = Math.max(0, x + 1 - borrao), n = x + 1 - ini;
      for (var k = 0; k < 3; k++) { var s = 0; for (var j = ini; j <= x; j++) s += lem[(r * LIN_W + j) * 3 + k]; bl[(r * LIN_W + x) * 3 + k] = s / n; }
    }
    var porVisao = caminho.visoes.map(function (v) {
      var lab = new Float64Array(N_AMOSTRAS * 4), yl = new Float64Array(LIN_N * LIN_W);
      for (var i = 0; i < N_AMOSTRAS; i++) { var p = caminho.percebido([em[i * 3], em[i * 3 + 1], em[i * 3 + 2]], v); lab[i * 4] = p[0]; lab[i * 4 + 1] = p[1]; lab[i * 4 + 2] = p[2]; lab[i * 4 + 3] = p[3]; }
      for (i = 0; i < LIN_N * LIN_W; i++) yl[i] = caminho.percebido([bl[i * 3], bl[i * 3 + 1], bl[i * 3 + 2]], v)[3];
      return { lab: lab, yl: yl };
    });
    return { em: em, porVisao: porVisao, quadro: Math.ceil((1000 / 60) / dt) }; // apagao fixo em 16,7 ms; o Hz muda so o borrao
  });
}

var _de = new Float64Array(N_AMOSTRAS);
// nota de uma cor (mEm = luz emitida da mira) num mapa e numa visao
function avaliar(ctx, f, vi, mEm, tipo, oEm) {
  var cam = ctx.caminho, visao = cam.visoes[vi], fv = f.porVisao[vi], lab = fv.lab, w = PESO_CONTORNO, ef = ctx.ef, T = ctx.T, alfa = ctx.alfa;
  var k = tipo === "cheio" ? 2 : 1, m = cam.percebido(mEm, visao), o = null, oConst = null, xConst = null, deMoC = 0, crMoC = 1;
  if (tipo !== "nenhum") {
    o = cam.percebido(oEm, visao);
    if (alfa >= 1) {
      oConst = o; deMoC = de2000(m[0], m[1], m[2], o[0], o[1], o[2]); crMoC = razao(m[3], o[3]);
      xConst = cam.percebido([(T * mEm[0] + k * oEm[0]) / (T + k), (T * mEm[1] + k * oEm[1]) / (T + k), (T * mEm[2] + k * oEm[2]) / (T + k)], visao);
    }
  }
  var ok = 0;
  for (var i = 0; i < N_AMOSTRAS; i++) {
    var bL = lab[i * 4], ba = lab[i * 4 + 1], bb = lab[i * 4 + 2], bY = lab[i * 4 + 3];
    var de = de2000(m[0], m[1], m[2], bL, ba, bb), cr = razao(m[3], bY);
    if (tipo !== "nenhum") {
      var deMo = deMoC, crMo = crMoC, x = xConst;
      if (!oConst) {
        var e0 = f.em[i * 3], e1 = f.em[i * 3 + 1], e2 = f.em[i * 3 + 2];
        var op = [alfa * oEm[0] + (1 - alfa) * e0, alfa * oEm[1] + (1 - alfa) * e1, alfa * oEm[2] + (1 - alfa) * e2];
        var ol = cam.percebido(op, visao);
        deMo = de2000(m[0], m[1], m[2], ol[0], ol[1], ol[2]); crMo = razao(m[3], ol[3]);
        x = cam.percebido([(T * mEm[0] + k * op[0]) / (T + k), (T * mEm[1] + k * op[1]) / (T + k), (T * mEm[2] + k * op[2]) / (T + k)], visao);
      }
      var dX = Math.max(w * deMo, de2000(x[0], x[1], x[2], bL, ba, bb)), cX = Math.max(1 + w * (crMo - 1), razao(x[3], bY));
      if (tipo === "meio") { de = Math.max(de, dX); cr = Math.max(cr, cX); } else { de = dX; cr = cX; }
    }
    _de[i] = de * ef;
    if (1 + ef * (cr - 1) >= LIMITE_CONTRASTE) ok++;
  }
  var ord = Array.prototype.slice.call(_de).sort(function (p, q) { return p - q; });
  var parado = 100 * (norm(percentil(ord, 0.5), ANCORA_MEDIANA) + norm(percentil(ord, 0.05), ANCORA_PIOR5) + norm(100 * ok / N_AMOSTRAS, ANCORA_CONTRASTE_OK)) / 3;
  // movimento
  var yl = fv.yl, Ym = m[3], Yo = o ? o[3] : 0, comApagao = 0;
  for (var r = 0; r < LIN_N; r++) {
    var corrida = 0, maior = 0;
    for (var xx = 0; xx < LIN_W; xx++) {
      var yb = yl[r * LIN_W + xx], c = razao(Ym, yb);
      if (tipo !== "nenhum") {
        var yo = alfa * Yo + (1 - alfa) * yb, ymix = (T * Ym + k * yo) / (T + k);
        var cx2 = Math.max(1 + w * (razao(Ym, yo) - 1), razao(ymix, yb));
        c = tipo === "meio" ? Math.max(c, cx2) : cx2;
      }
      c = 1 + ef * (c - 1);
      if (c < LIMITE_CONTRASTE) { corrida++; if (corrida > maior) maior = corrida; } else corrida = 0;
    }
    if (maior >= f.quadro) comApagao++;
  }
  var mov = 100 - 100 * comApagao / LIN_N;
  return { parado: parado, mov: mov };
}
function pontuarCor(ctx, rgb, tipo, oIdx) {
  var mEm = ctx.caminho.emitido(rgb, true), oEm = tipo === "nenhum" ? null : ctx.caminho.emitido(CORES_CONTORNO[oIdx], true), res = [];
  for (var mi = 0; mi < MAPAS.length; mi++) {
    var p = 0, mv = 0, nv = ctx.caminho.visoes.length;
    for (var vi = 0; vi < nv; vi++) { var r = avaliar(ctx, ctx.fundos[mi], vi, mEm, tipo, oEm); p += r.parado; mv += r.mov; }
    p /= nv; mv /= nv;
    res.push({ parado: p, mov: mv, final: (p + mv) / 2 });
  }
  return res;
}
// nota da cor unica: 50% media ponderada pelo ranking + 50% pior mapa entre os que pesam
var _pesos = null;
function equilibrio(res) {
  var s = 0, pior = 1e9;
  for (var i = 0; i < res.length; i++) { if (_pesos[i] <= 0) continue; s += _pesos[i] * res[i].final; pior = Math.min(pior, res[i].final); }
  return 0.5 * s + 0.5 * pior;
}
var NIVEIS = [0, 51, 102, 153, 204, 255];
var VIZ = []; [-1, 0, 1].forEach(function (a) { [-1, 0, 1].forEach(function (b) { [-1, 0, 1].forEach(function (c) { if (a || b || c) VIZ.push([a, b, c]); }); }); });

function buscar(cfg, progresso) {
  var caminho = criarCaminho(cfg);
  var formato = escolherFormato(cfg);
  _pesos = pesosRanking(cfg.ranking);
  var ctx = { caminho: caminho, fundos: prepararFundos(cfg, caminho), T: formato.T, alfa: cfg.alfa, ef: nitidez(cfg, formato.T) };
  var tipos = cfg.contorno === "auto" ? TIPOS_CONTORNO : [cfg.contorno];
  var porTipo = {}, total = tipos.length, feito = 0;
  tipos.forEach(function (tipo) {
    var nO = tipo === "nenhum" ? 1 : CORES_CONTORNO.length, cache = {};
    function notas(rgb, o) { var key = rgb.join(",") + "|" + o; if (!cache[key]) cache[key] = pontuarCor(ctx, rgb, tipo, o); return cache[key]; }
    var melhorMapa = MAPAS.map(function () { return null; }), melhorEq = null;
    for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) for (var c = 0; c < 6; c++) {
      var rgb = [NIVEIS[a], NIVEIS[b], NIVEIS[c]];
      for (var o = 0; o < nO; o++) {
        var res = notas(rgb, o);
        for (var m = 0; m < MAPAS.length; m++) if (!melhorMapa[m] || res[m].final > melhorMapa[m].final) melhorMapa[m] = { rgb: rgb, o: o, final: res[m].final, parado: res[m].parado, mov: res[m].mov };
        var eq = equilibrio(res);
        if (!melhorEq || eq > melhorEq.eq) melhorEq = { rgb: rgb, o: o, eq: eq, res: res };
      }
    }
    // refino local, como no cor_v2.py: passos 16, 8, 4 nos 26 vizinhos
    function refinar(base, alvo) {
      var atual = base;
      [16, 8, 4].forEach(function (passo) {
        var melhorou = true;
        while (melhorou) {
          melhorou = false;
          for (var v = 0; v < VIZ.length; v++) {
            var rgb = [0, 1, 2].map(function (i) { return Math.max(0, Math.min(255, atual.rgb[i] + VIZ[v][i] * passo)); });
            var res = notas(rgb, atual.o);
            if (alvo >= 0) { if (res[alvo].final > atual.final + 1e-9) { atual = { rgb: rgb, o: atual.o, final: res[alvo].final, parado: res[alvo].parado, mov: res[alvo].mov }; melhorou = true; } }
            else { var e = equilibrio(res); if (e > atual.eq + 1e-9) { atual = { rgb: rgb, o: atual.o, eq: e, res: res }; melhorou = true; } }
          }
        }
      });
      return atual;
    }
    melhorMapa = melhorMapa.map(function (bm, m) { return _pesos[m] > 0 || !cfg.ranking || !cfg.ranking.length ? refinar(bm, m) : bm; });
    melhorEq = refinar(melhorEq, -1);
    porTipo[tipo] = { mapas: melhorMapa, eq: melhorEq };
    feito++; if (progresso) progresso(feito / total);
  });
  // escolha do contorno: visibilidade x cobertura da cabeca
  var dist = distanciaMedia(_pesos);
  var escolhas = tipos.map(function (tipo) {
    var vis = porTipo[tipo].eq.eq, cov = cobertura(cfg, formato, tipo, dist);
    var dm = desvioMira(cfg, formato.T, tipo);
    // a mira torta entra no custo: 0,5 px na 1280x960 pesa como 12% de visibilidade
    return { tipo: tipo, vis: vis, cov: cov, hs: dm.hs, custo: (1 - cfg.prioridade) * (1 - Math.min(vis, 100) / 100) + cfg.prioridade * cov + 0.15 * dm.hs };
  });
  escolhas.sort(function (x, y) { return x.custo - y.custo; });
  var tipo = escolhas[0].tipo;
  var coberturas = [15, 20, 25, 30].map(function (d) { return { d: d, cab: diametroCabeca(cfg.h, d), cov: cobertura(cfg, formato, tipo, d) }; });
  return {
    versao: VERSAO_MODELO, formato: formato, pesos: _pesos, distancia: dist, distProvisoria: DIST_PROVISORIA, tipo: tipo, escolhas: escolhas, coberturas: coberturas,
    nitidez: ctx.ef, centro: desvioMira(cfg, formato.T, tipo),
    mapas: porTipo[tipo].mapas.map(function (bm, m) { return { id: MAPAS[m].id, nome: MAPAS[m].nome, pool: MAPAS[m].pool, fonte: fonteMapa(MAPAS[m]), rgb: bm.rgb, contorno: tipo === "nenhum" ? null : CORES_CONTORNO[bm.o], contornoNome: tipo === "nenhum" ? "" : NOMES_CONTORNO[bm.o], final: bm.final, parado: bm.parado, mov: bm.mov }; }),
    eq: (function () { var e = porTipo[tipo].eq; return { rgb: e.rgb, contorno: tipo === "nenhum" ? null : CORES_CONTORNO[e.o], contornoNome: tipo === "nenhum" ? "" : NOMES_CONTORNO[e.o], nota: e.eq, res: e.res }; })()
  };
}

// modo "linhas": um comando por linha, cada um terminado em ";" (cola no console ou no autoexec.cfg)
// modo "uma": tudo numa linha so, separado por "; "
function comandos(cfg, r, rgb, contorno, modo) {
  var f = r.formato, L = [];
  L.push("cl_crosshairstyle 4");
  L.push("cl_crosshair_thickness " + f.T);
  L.push("cl_crosshair_length " + f.L);
  L.push("cl_crosshair_gap " + f.G);
  L.push("cl_crosshairdot " + (f.ponto ? 1 : 0));
  L.push("cl_crosshair_t " + (f.tEstilo ? 1 : 0));
  L.push("cl_crosshaircolor_r " + rgb[0]); L.push("cl_crosshaircolor_g " + rgb[1]); L.push("cl_crosshaircolor_b " + rgb[2]);
  L.push("cl_crosshair_drawoutline " + ({ nenhum: 0, cheio: 1, meio: 2 }[r.tipo]));
  if (contorno) {
    L.push("cl_crosshairoutline_r " + contorno[0]); L.push("cl_crosshairoutline_g " + contorno[1]); L.push("cl_crosshairoutline_b " + contorno[2]);
    L.push("cl_crosshairoutline_a " + Math.round(cfg.alfa * 255));
  }
  L.push("r_fullscreen_gamma " + cfg.gamma.toFixed(1));
  if (cfg.awp) {
    L.push("cl_crosshair_sniper_width " + (cfg.h % 2 === 0 ? 2 : 1));
    L.push("cl_sniper_show_inaccuracy " + (cfg.imprecisao === "treino" ? 1 : 0));
  }
  if (cfg.aug) {
    L.push("cl_ironsight_usecrosshaircolor 1");
    L.push("cl_ironsight_dot_scale 1");
  }
  return modo === "uma" ? L.join("; ") + ";" : L.map(function (c) { return c + ";"; }).join("\n");
}

if (typeof module !== "undefined") module.exports = { buscar: buscar, comandos: comandos, MAPAS: MAPAS, cobertura: cobertura, escolherFormato: escolherFormato, nitidez: nitidez, desvioTela: desvioTela, desvioMira: desvioMira };
