"use strict";

(() => {

    /* ==================================================
       CASA CONTABIL
       ARQUIVO: checkout.js
       VERSAO: 3.4.0

       DEPENDENCIAS:
       config.js
       atendimento.js
       checkout.html
       checkout.css
       pagamento.js

       REGRAS:
       - Valores validados pelo servidor.
       - Pagamentos mediante autorizacao financeira.
       - Pix conforme configuracao operacional.
       - Separacao entre teste e producao.
       - Cancelamento conforme legislacao aplicavel.
       ================================================== */

    const CONFIG = window.CC_CONFIG || null;

    const $ = id => document.getElementById(id);

    const VERSAO = "3.4.0";

    const AMBIENTE = CONFIG?.ambiente;

    const CHAVE_CARRINHO =
        CONFIG?.armazenamento?.carrinho;

    const CHAVE_METADADOS =
        CONFIG?.armazenamento?.carrinhoMetadados;

    const CHAVE_PAGAMENTO =
        CONFIG?.armazenamento?.sessaoPagamento;

    const WHATSAPP =
        CONFIG?.empresa?.whatsapp || "5569993842735";

    const LIMITE_SERVICOS =
        CONFIG?.checkout?.limiteServicos || 28;

    const LIMITE_VALOR = 1000000000;

    const ETAPAS = [
        "cadastro",
        "revisao",
        "pagamento",
        "confirmacao"
    ];

    const PERFIS = Object.freeze({
        pf: "Pessoa física",
        pj: "Pessoa jurídica",
        mei: "Microempreendedor Individual",
        rural: "Produtor rural"
    });

    const TIPOS = new Set([
        "gratuito",
        "fixo",
        "variavel",
        "sessao",
        "diagnostico",
        "mensal",
        "orcamento"
    ]);

    const CODIGOS = new Set([
        "mei-abertura",
        "mei-alteracao",
        "mei-baixa",
        "dasn",
        "dirpf",
        "ditr",
        "nfse",
        "nfe",
        "cnd",
        "consultoria",
        "tributaria",
        "planejamento",
        "rescisao",
        "abertura-sn",
        "abertura-lp",
        "abertura-lr",
        "alteracao",
        "baixa",
        "mensal",
        "regularizacao",
        "recuperacao-creditos",
        "balanco-retroativo",
        "escrituracao-retroativa",
        "revisao-fiscal",
        "diagnostico-endividamento",
        "reestruturacao"
    ]);

    /* ==================================================
       01. ESTADO DO CHECKOUT
       ================================================== */

    let itens = [];

    let dadosCliente = null;

    let etapaAtual = "cadastro";

    let assinaturaCarrinho = "";

    let carrinhoValido = false;

    let inicializado = false;

    let ambienteValido = false;

    let enviando = false;

    let concluido = false;

    let protocolo = null;

    let chaveIdempotencia = null;

    let assinaturaSolicitacao = null;

    let solicitacaoPendente = null;

    let resultadoIncerto = false;

    let aguardarAte = 0;

    /* ESTADO FINANCEIRO */

    let autorizacaoFinanceira = null;

    let redirecionandoPagamento = false;

    /* ESTADO DO TURNSTILE */

    let widgetId = null;

    let tokenCaptcha = null;

    let tokenGeradoEm = 0;

    let promessaScript = null;

    let geracaoWidget = 0;

    let temporizadorCaptcha = null;

    /* ==================================================
       02. FUNCOES AUXILIARES
       ================================================== */

    function moeda(centavos) {

        const valor = Number.isSafeInteger(centavos)
            ? centavos
            : 0;

        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL"
        }).format(valor / 100);

    }

    function textoSeguro(valor, limite = 200) {

        if (typeof valor !== "string") {
            return "";
        }

        return valor
            .trim()
            .replace(/[\u0000-\u001F\u007F]/g, " ")
            .slice(0, limite);

    }

    function elemento(tag, texto = "", classe = "") {

        const el = document.createElement(tag);

        if (texto !== "") {
            el.textContent = texto;
        }

        if (classe) {
            el.className = classe;
        }

        return el;

    }

    function definirTexto(id, texto) {

        const el = $(id);

        if (el) {
            el.textContent = texto;
        }

    }

    function definirVisibilidade(id, visivel) {

        const el = $(id);

        if (el) {
            el.hidden = !visivel;
        }

    }

    function definirBloqueio(id, bloqueado) {

        const el = $(id);

        if (el) {
            el.disabled = bloqueado;
        }

    }

    function atualizarStatus(mensagem, tipo = "info") {

        const el = $("checkout-status");

        if (!el) {
            return;
        }

        el.textContent = mensagem;

        el.dataset.status = tipo;

        el.hidden = false;

    }

    function mostrarErro(titulo, descricao) {

        definirTexto(
            "checkout-erro-titulo",
            titulo
        );

        definirTexto(
            "checkout-erro-descricao",
            descricao
        );

        definirVisibilidade(
            "checkout-erro",
            true
        );

    }

    function limparErro() {

        definirVisibilidade(
            "checkout-erro",
            false
        );

        definirTexto(
            "checkout-erro-descricao",
            ""
        );

    }

    function carregamento(ativo, mensagem = "") {

        definirVisibilidade(
            "checkout-carregamento",
            ativo
        );

        if (mensagem) {

            definirTexto(
                "checkout-carregamento-texto",
                mensagem
            );

        }

    }

    function valorValido(valor) {

        return (
            Number.isSafeInteger(valor) &&
            valor >= 0 &&
            valor <= LIMITE_VALOR
        );

    }

    function uuidValido(valor) {

        return (
            typeof valor === "string" &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
                .test(valor)
        );

    }

    function dataFuturaValida(valor) {

        if (typeof valor !== "string") {
            return false;
        }

        const data = Date.parse(valor);

        return (
            Number.isFinite(data) &&
            data > Date.now()
        );

    }

    /* ==================================================
       03. RECUPERACAO DO CARRINHO
       ================================================== */

    function lerArmazenamento() {

        if (
            typeof CHAVE_CARRINHO !== "string" ||
            !CHAVE_CARRINHO
        ) {

            throw new Error(
                "CONFIGURACAO_CARRINHO_INVALIDA"
            );

        }

        let armazenamentoDisponivel = false;

        for (const tipo of [
            "localStorage",
            "sessionStorage"
        ]) {

            try {

                const armazenamento = window[tipo];

                const conteudo = armazenamento.getItem(
                    CHAVE_CARRINHO
                );

                armazenamentoDisponivel = true;

                if (conteudo !== null) {

                    return conteudo;

                }

            } catch {

                // Tenta o proximo armazenamento.

            }

        }

        if (!armazenamentoDisponivel) {

            throw new Error(
                "ARMAZENAMENTO_INDISPONIVEL"
            );

        }

        return null;

    }

    function validarItem(item) {

        if (
            !item ||
            typeof item !== "object" ||
            Array.isArray(item)
        ) {

            throw new Error("ITEM_INVALIDO");

        }

        if (
            !CODIGOS.has(item.codigo) ||
            !TIPOS.has(item.tipo) ||
            item.ativo !== true
        ) {

            throw new Error(
                "SERVICO_INDISPONIVEL"
            );

        }

        if (!valorValido(item.preco)) {

            throw new Error("VALOR_INVALIDO");

        }

        if (
            item.quantidade !== undefined &&
            item.quantidade !== 1
        ) {

            throw new Error(
                "QUANTIDADE_INVALIDA"
            );

        }

        if (
            typeof item.consultaPrevia !== "boolean" ||
            typeof item.pagamentoAntecipado !== "boolean"
        ) {

            throw new Error(
                "CONDICAO_INVALIDA"
            );

        }

        if (
            item.tipo === "gratuito" &&
            item.preco !== 0
        ) {

            throw new Error(
                "VALOR_GRATUITO_INVALIDO"
            );

        }

        if (
            ["fixo", "sessao", "mensal"]
                .includes(item.tipo) &&
            item.preco <= 0
        ) {

            throw new Error("PRECO_INVALIDO");

        }

        const nome = textoSeguro(
            item.nome,
            200
        );

        if (!nome) {

            throw new Error("NOME_INVALIDO");

        }

        const documentos = Array.isArray(
            item.documentos
        )

            ? [...new Set(

                item.documentos
                    .map(d => textoSeguro(d, 200))
                    .filter(Boolean)

            )].slice(0, 50)

            : [];

        const documentosDisponiveis = Array.isArray(
            item.documentosDisponiveis
        )

            ? [...new Set(

                item.documentosDisponiveis
                    .map(d => textoSeguro(d, 200))
                    .filter(d => documentos.includes(d))

            )].slice(0, 50)

            : [];

        /*
         * A elegibilidade comercial nao representa
         * autorizacao financeira.
         *
         * O servidor devera conferir novamente
         * o codigo, preco, escopo e modalidade.
         */

        const consultaPrevia =

            item.consultaPrevia === true ||

            [
                "variavel",
                "diagnostico",
                "mensal",
                "orcamento"
            ].includes(item.tipo);

        const pagamentoAntecipado =

            !consultaPrevia &&

            item.pagamentoAntecipado === true &&

            ["fixo", "sessao"].includes(item.tipo) &&

            item.preco > 0;

        const resultado = {

            codigo: item.codigo,

            nome,

            preco: item.preco,

            tipo: item.tipo,

            quantidade: 1,

            ativo: true,

            consultaPrevia,

            pagamentoAntecipado,

            escopoValidado: false,

            motivo: textoSeguro(
                item.motivo,
                500
            ),

            documentos,

            documentosDisponiveis

        };

        /* VALIDACAO DA SIMULACAO MENSAL */

        if (item.tipo === "mensal") {

            const s = item.dadosSimulacao;

            if (
                item.codigo !== "mensal" ||
                !s ||
                typeof s !== "object" ||
                Array.isArray(s)
            ) {

                throw new Error(
                    "SIMULACAO_INVALIDA"
                );

            }

            const regime = textoSeguro(
                s.regime,
                100
            );

            const faixa = textoSeguro(
                s.faixa,
                150
            );

            const setor = textoSeguro(
                s.setor,
                100
            );

            if (
                !regime ||
                !faixa ||
                !setor ||
                !Number.isInteger(s.vinculos) ||
                s.vinculos < 0 ||
                s.vinculos > 10000
            ) {

                throw new Error(
                    "DADOS_MENSAIS_INVALIDOS"
                );

            }

            resultado.dadosSimulacao = {

                regime,

                faixa,

                setor,

                vinculos: s.vinculos

            };

            resultado.consultaPrevia = true;

            resultado.pagamentoAntecipado = false;

        }

        if (
            item.codigo === "mensal" &&
            item.tipo !== "mensal"
        ) {

            throw new Error(
                "MODALIDADE_INVALIDA"
            );

        }

        return resultado;

    }

    function carregarCarrinho() {

        const conteudo = lerArmazenamento();

        if (conteudo === null) {

            return [];

        }

        if (conteudo.length > 1048576) {

            throw new Error(
                "CARRINHO_MUITO_EXTENSO"
            );

        }

        const dados = JSON.parse(conteudo);

        if (
            !Array.isArray(dados) ||
            dados.length > LIMITE_SERVICOS
        ) {

            throw new Error(
                "CARRINHO_INVALIDO"
            );

        }

        const codigos = new Set();

        return dados.map(item => {

            const validado = validarItem(item);

            if (codigos.has(validado.codigo)) {

                throw new Error(
                    "SERVICO_DUPLICADO"
                );

            }

            codigos.add(validado.codigo);

            return validado;

        });

    }

    function identificarCarrinho(lista) {

        return JSON.stringify(

            [...lista].sort(

                (a, b) => a.codigo.localeCompare(
                    b.codigo
                )

            )

        );

    }

    /* ==================================================
       04. REGRAS COMERCIAIS
       ================================================== */

    function potencialPagamentoDireto(item) {

        return Boolean(

            item &&

            item.ativo === true &&

            item.quantidade === 1 &&

            item.consultaPrevia === false &&

            item.pagamentoAntecipado === true &&

            ["fixo", "sessao"].includes(item.tipo) &&

            valorValido(item.preco) &&

            item.preco > 0

        );

    }

    function pixDisponivel() {

        const pagamento = CONFIG?.pagamento;

        if (!pagamento) {

            return false;

        }

        if (

            pagamento.habilitado !== true ||

            pagamento.novasCobrancasHabilitadas !== true ||

            pagamento.suspensaoEmergencial === true ||

            pagamento.pix?.habilitado !== true ||

            pagamento.pix?.cobrancaDisponivel !== true ||

            CONFIG.comercial?.permitirPagamentoPix !== true

        ) {

            return false;

        }

        if (

            AMBIENTE === "producao" &&

            (

                pagamento.producaoHabilitada !== true ||

                CONFIG.seguranca?.permitirPagamentoReal !== true

            )

        ) {

            return false;

        }

        if (
            !["teste", "producao"].includes(AMBIENTE)
        ) {

            return false;

        }

        return (

            Array.isArray(pagamento.metodos) &&

            pagamento.metodos.some(

                metodo =>

                    metodo.id === "pix" &&

                    metodo.ativo === true

            )

        );

    }

    function situacaoServico(item) {

        if (!item || item.ativo !== true) {

            return "Serviço indisponível";

        }

        if (item.tipo === "gratuito") {

            return "Serviço gratuito";

        }

        if (item.tipo === "mensal") {

            return "Honorários mensais estimados";

        }

        if (item.tipo === "diagnostico") {

            return "Diagnóstico profissional";

        }

        if (item.tipo === "orcamento") {

            return "Orçamento personalizado";

        }

        if (potencialPagamentoDireto(item)) {

            return "Contratação mediante validação";

        }

        if (
            item.consultaPrevia ||
            item.tipo === "variavel"
        ) {

            return "Sujeito à análise profissional";

        }

        return "Condições a confirmar";

    }

    function descricaoPreco(item) {

        if (!item || !valorValido(item.preco)) {

            return "Sob consulta";

        }

        switch (item.tipo) {

            case "gratuito":

                return "Gratuito";

            case "mensal":

                return "A partir de " +
                    moeda(item.preco) +
                    "/mês";

            case "variavel":

                return "A partir de " +
                    moeda(item.preco);

            case "orcamento":

                return item.preco > 0

                    ? "Referência: " + moeda(item.preco)

                    : "Sob consulta";

            case "sessao":

                return moeda(item.preco) +
                    " / sessão";

            case "diagnostico":

                return moeda(item.preco) +
                    " / diagnóstico";

            default:

                return moeda(item.preco);

        }

    }

    /* ==================================================
       05. CALCULO FINANCEIRO

       Estimativas nao autorizam cobrancas.
       A autorizacao financeira depende do servidor.
       ================================================== */

    function calcularTotais() {

        const t = {

            quantidade: 0,

            direto: 0,

            analise: 0,

            diagnostico: 0,

            mensal: 0,

            avulso: 0,

            totalReferencia: 0,

            pagamentoEstimado: 0,

            pagamentoLiberado: 0,

            pagamentoAutorizado: false,

            exigirAnalisePrevia: false,

            gratuitos: 0

        };

        /*
         * CORRECAO:
         *
         * O codigo anterior utilizava carrinho.values(),
         * mas a lista existente neste arquivo e itens.
         */

        for (const item of itens) {

            if (
                !item ||
                item.ativo !== true
            ) {

                continue;

            }

            if (!valorValido(item.preco)) {

                t.exigirAnalisePrevia = true;

                continue;

            }

            t.quantidade++;

            if (item.tipo === "gratuito") {

                t.gratuitos++;

                if (item.consultaPrevia) {

                    t.exigirAnalisePrevia = true;

                }

            } else if (item.tipo === "mensal") {

                t.mensal += item.preco;

                t.exigirAnalisePrevia = true;

            } else if (item.tipo === "diagnostico") {

                t.diagnostico += item.preco;

                t.exigirAnalisePrevia = true;

            } else if (potencialPagamentoDireto(item)) {

                t.direto += item.preco;

            } else {

                t.analise += item.preco;

                t.exigirAnalisePrevia = true;

            }

        }

        t.avulso =

            t.direto +

            t.analise +

            t.diagnostico;

        t.totalReferencia =

            t.avulso + t.mensal;

        /*
         * Carrinhos que exigem analise profissional
         * nao devem gerar cobranca automaticamente.
         */

        t.pagamentoEstimado =

            t.exigirAnalisePrevia

                ? 0

                : t.direto;

        /*
         * Somente uma autorizacao financeira valida
         * pode liberar o valor para pagamento.
         */

        if (

            concluido &&

            autorizacaoFinanceira &&

            autorizacaoFinanceira.ambiente === AMBIENTE &&

            autorizacaoFinanceira.protocolo === protocolo &&

            autorizacaoFinanceira.expiraEm > Date.now() &&

            pixDisponivel() &&

            !t.exigirAnalisePrevia &&

            autorizacaoFinanceira.valor ===
                t.pagamentoEstimado &&

            autorizacaoFinanceira.valor > 0

        ) {

            t.pagamentoLiberado =
                autorizacaoFinanceira.valor;

            t.pagamentoAutorizado = true;

        }

        return t;

    }

    /* ==================================================
       06. RESUMO LATERAL
       ================================================== */

    function criarLinhaServico(item) {

        const linha = elemento(
            "div",
            "",
            "cc-order-item"
        );

        const informacao = elemento("div");

        informacao.append(

            elemento(
                "strong",
                item.nome,
                "cc-order-item-name"
            ),

            elemento(
                "span",
                situacaoServico(item),
                "cc-order-item-description"
            )

        );

        linha.append(

            informacao,

            elemento(
                "span",
                descricaoPreco(item),
                "cc-order-item-value"
            )

        );

        return linha;

    }

    function renderizarLateral() {

        const destino = $("checkout-itens");

        if (!destino) {

            return;

        }

        destino.replaceChildren();

        if (!itens.length) {

            destino.append(

                elemento(
                    "p",
                    "Nenhum serviço selecionado."
                )

            );

        }

        for (const item of itens) {

            destino.append(
                criarLinhaServico(item)
            );

        }

        const total = calcularTotais();

        definirTexto(
            "total-avulso",
            moeda(total.avulso)
        );

        definirTexto(
            "total-diagnostico",
            moeda(total.diagnostico)
        );

        definirTexto(
            "total-sob-analise",
            moeda(total.analise)
        );

        definirTexto(
            "total-mensal",
            moeda(total.mensal)
        );

        definirTexto(
            "total-pagavel",
            moeda(total.pagamentoLiberado)
        );

        /*
         * Elemento complementar a ser incorporado
         * na atualizacao do checkout.html.
         */

        definirTexto(
            "total-pix-estimado",
            moeda(total.pagamentoEstimado)
        );

        definirTexto(
            "status-autorizacao-financeira",

            total.pagamentoAutorizado

                ? "Pagamento autorizado"

                : total.exigirAnalisePrevia

                    ? "Sujeito à análise profissional"

                    : "Aguardando validação financeira"

        );

    }

    /* ==================================================
       FIM DO BLOCO 01

       CONTINUACAO:
       BLOCO 02 - NAVEGACAO, CADASTRO E REVISAO
       ================================================== */
     /* ==================================================
       CASA CONTABIL
       CHECKOUT.JS - V3.4.0

       BLOCO 02
       NAVEGACAO, CADASTRO E REVISAO
       ================================================== */

    /* ==================================================
       07. NAVEGACAO ENTRE ETAPAS
       ================================================== */

    function mostrarEtapa(etapa, rolar = true) {

        const permitidas = [
            ...ETAPAS,
            "carrinho-vazio"
        ];

        if (!permitidas.includes(etapa)) {

            return;

        }

        for (const nome of permitidas) {

            definirVisibilidade(
                "etapa-" + nome,
                nome === etapa
            );

        }

        etapaAtual = etapa;

        const indice = ETAPAS.indexOf(etapa);

        ETAPAS.forEach((nome, posicao) => {

            const progresso = $(
                "progresso-" + nome
            );

            if (!progresso) {

                return;

            }

            progresso.removeAttribute(
                "aria-current"
            );

            progresso.classList.remove(
                "is-active",
                "is-complete",
                "is-completed"
            );

            if (posicao < indice) {

                progresso.dataset.state =
                    "concluido";

                progresso.classList.add(
                    "is-complete"
                );

            } else if (posicao === indice) {

                progresso.dataset.state =
                    "atual";

                progresso.classList.add(
                    "is-active"
                );

                progresso.setAttribute(
                    "aria-current",
                    "step"
                );

            } else {

                progresso.dataset.state =
                    "aguardando";

            }

        });

        if (!rolar) {

            return;

        }

        const secao = $("etapa-" + etapa);

        if (!secao) {

            return;

        }

        const reduzirMovimento =

            window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

        secao.scrollIntoView({

            behavior: reduzirMovimento
                ? "auto"
                : "smooth",

            block: "start"

        });

        const titulo = secao.querySelector("h2");

        if (titulo) {

            titulo.setAttribute(
                "tabindex",
                "-1"
            );

            titulo.focus({
                preventScroll: true
            });

        }

    }

    /* ==================================================
       08. PERFIL DO CLIENTE
       ================================================== */

    function atualizarPerfil() {

        const perfil = $("perfil").value;

        const empresarial =

            ["pj", "mei"].includes(perfil);

        definirVisibilidade(
            "dados-empresa",
            empresarial
        );

        definirBloqueio(
            "dados-empresa",
            !empresarial
        );

        definirBloqueio(
            "razao_social",
            !empresarial
        );

        definirBloqueio(
            "cnpj",
            !empresarial
        );

        if (!empresarial) {

            $("razao_social").value = "";

            $("cnpj").value = "";

            $("cnpj").setCustomValidity("");

            $("cnpj").removeAttribute(
                "aria-invalid"
            );

            $("razao_social").setCustomValidity("");

            $("razao_social").removeAttribute(
                "aria-invalid"
            );

        }

    }

    /* ==================================================
       09. VALIDACAO DO TELEFONE

       Aceita:
       - Celular brasileiro com DDD.
       - Telefone fixo brasileiro com DDD.
       - Numero com ou sem codigo internacional 55.
       ================================================== */

    const DDDS_VALIDOS = new Set([

        "11","12","13","14","15","16","17","18","19",

        "21","22","24","27","28",

        "31","32","33","34","35","37","38",

        "41","42","43","44","45","46","47","48","49",

        "51","53","54","55",

        "61","62","63","64","65","66","67","68","69",

        "71","73","74","75","77","79",

        "81","82","83","84","85","86","87","88","89",

        "91","92","93","94","95","96","97","98","99"

    ]);

    function normalizarWhatsApp(valor) {

        if (

            typeof valor !== "string" ||

            valor.length > 40 ||

            !/^[0-9+()\s.-]+$/.test(valor)

        ) {

            return null;

        }

        const informado = valor.trim();

        if (

            informado.includes("+") &&

            !/^\+55[0-9()\s.-]+$/.test(informado)

        ) {

            return null;

        }

        let numero = informado.replace(/\D/g, "");

        if (

            [12, 13].includes(numero.length) &&

            numero.startsWith("55")

        ) {

            numero = numero.slice(2);

        } else if (informado.startsWith("+")) {

            return null;

        }

        if (

            ![10, 11].includes(numero.length) ||

            /^(\d)\1+$/.test(numero)

        ) {

            return null;

        }

        const ddd = numero.slice(0, 2);

        if (!DDDS_VALIDOS.has(ddd)) {

            return null;

        }

        const telefone = numero.slice(2);

        if (

            telefone.length === 9 &&

            !telefone.startsWith("9")

        ) {

            return null;

        }

        if (

            telefone.length === 8 &&

            !/^[2-5]/.test(telefone)

        ) {

            return null;

        }

        if (/^(\d)\1+$/.test(telefone)) {

            return null;

        }

        return "55" + numero;

    }

    function formatarWhatsApp(valor) {

        const numero = normalizarWhatsApp(valor);

        if (!numero) {

            return valor;

        }

        const nacional = numero.slice(2);

        const ddd = nacional.slice(0, 2);

        const telefone = nacional.slice(2);

        return (

            "(" + ddd + ") " +

            telefone.slice(0, -4) + "-" +

            telefone.slice(-4)

        );

    }

    /* ==================================================
       10. VALIDACAO DO CNPJ

       Suporte:
       - CNPJ numerico.
       - CNPJ alfanumerico.
       - Validacao dos digitos verificadores.

       A validacao matematica nao comprova
       existencia ou regularidade cadastral.
       ================================================== */

    function normalizarCNPJ(valor) {

        if (typeof valor !== "string") {

            return "";

        }

        return valor

            .toUpperCase()

            .replace(/[.\-/\s]/g, "");

    }

    function calcularDigitoCNPJ(base, pesos) {

        let soma = 0;

        for (let i = 0; i < base.length; i++) {

            soma +=

                (base.charCodeAt(i) - 48) *

                pesos[i];

        }

        const resto = soma % 11;

        return resto < 2

            ? 0

            : 11 - resto;

    }

    function validarCNPJ(valor) {

        const cnpj = normalizarCNPJ(valor);

        if (

            !/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj) ||

            /^(\d)\1{13}$/.test(cnpj)

        ) {

            return false;

        }

        const base = cnpj.slice(0, 12);

        const primeiro = calcularDigitoCNPJ(

            base,

            [5,4,3,2,9,8,7,6,5,4,3,2]

        );

        const segundo = calcularDigitoCNPJ(

            base + primeiro,

            [6,5,4,3,2,9,8,7,6,5,4,3,2]

        );

        return (

            cnpj.slice(-2) ===

            String(primeiro) +

            String(segundo)

        );

    }

    function formatarCNPJ(valor) {

        const cnpj = normalizarCNPJ(valor);

        if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj)) {

            return valor;

        }

        return (

            cnpj.slice(0, 2) + "." +

            cnpj.slice(2, 5) + "." +

            cnpj.slice(5, 8) + "/" +

            cnpj.slice(8, 12) + "-" +

            cnpj.slice(12)

        );

    }

    /* ==================================================
       11. VALIDACAO DO FORMULARIO
       ================================================== */

    function limparErrosFormulario() {

        const formulario = $("form-checkout");

        if (!formulario) {

            return;

        }

        formulario

            .querySelectorAll(
                "input, select, textarea"
            )

            .forEach(campo => {

                campo.setCustomValidity("");

                campo.removeAttribute(
                    "aria-invalid"
                );

            });

    }

    function erroCampo(id, mensagem) {

        const campo = $(id);

        if (campo) {

            campo.setCustomValidity(mensagem);

            campo.setAttribute(
                "aria-invalid",
                "true"
            );

            campo.reportValidity();

            campo.focus();

        }

        mostrarErro(

            "Confira os dados informados",

            mensagem

        );

        return null;

    }

    function obterDadosCliente() {

        limparErrosFormulario();

        const perfil = $("perfil").value;

        const nome = textoSeguro(

            $("nome").value,

            120

        );

        const email = textoSeguro(

            $("email").value,

            150

        ).toLowerCase();

        const whatsapp = normalizarWhatsApp(

            $("whatsapp").value

        );

        const cidade = textoSeguro(

            $("cidade_uf").value,

            100

        );

        if (!Object.hasOwn(PERFIS, perfil)) {

            return erroCampo(

                "perfil",

                "Selecione o perfil do cliente."

            );

        }

        if (nome.length < 3) {

            return erroCampo(

                "nome",

                "Informe seu nome completo."

            );

        }

        if (

            !email ||

            $("email").value.trim().length > 150 ||

            !$("email").validity.valid ||

            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

        ) {

            return erroCampo(

                "email",

                "Informe um e-mail válido."

            );

        }

        if (!whatsapp) {

            return erroCampo(

                "whatsapp",

                "Informe um telefone válido com DDD."

            );

        }

        if (cidade.length < 3) {

            return erroCampo(

                "cidade_uf",

                "Informe sua cidade e estado."

            );

        }

        let razaoSocial = "";

        let cnpj = "";

        /*
         * Dados empresariais permanecem opcionais
         * quando o formulario e o servico permitirem.
         *
         * Isso possibilita atender clientes que
         * ainda pretendem abrir uma empresa.
         */

        if (["pj", "mei"].includes(perfil)) {

            razaoSocial = textoSeguro(

                $("razao_social").value,

                150

            );

            const informado =

                $("cnpj").value.trim();

            if (informado) {

                if (!validarCNPJ(informado)) {

                    return erroCampo(

                        "cnpj",

                        "Confira o CNPJ informado."

                    );

                }

                cnpj = normalizarCNPJ(informado);

            }

        }

        if (!$("form-checkout").reportValidity()) {

            return null;

        }

        const observacoes = textoSeguro(

            $("observacoes").value,

            1000

        );

        /*
         * Dados pessoais permanecem em memoria.
         *
         * Nao salvar nome, e-mail, telefone,
         * CNPJ ou observacoes no localStorage.
         */

        return {

            perfil,

            nome,

            email,

            whatsapp,

            cidade_uf: cidade,

            razao_social: razaoSocial,

            cnpj,

            observacoes

        };

    }

    /* ==================================================
       12. REVISAO DOS DADOS DO CLIENTE
       ================================================== */

    function adicionarCampoResumo(

        destino,

        rotulo,

        valor

    ) {

        if (!destino) {

            return;

        }

        const linha = elemento(

            "div",

            "",

            "cc-summary-item"

        );

        linha.append(

            elemento(

                "span",

                rotulo,

                "cc-summary-label"

            ),

            elemento(

                "strong",

                valor === null ||

                valor === undefined ||

                valor === ""

                    ? "Não informado"

                    : String(valor),

                "cc-summary-value"

            )

        );

        destino.append(linha);

    }

    function renderizarCliente() {

        const destino = $("resumo-cliente");

        destino.replaceChildren();

        if (!dadosCliente) {

            return;

        }

        const grade = elemento(

            "div",

            "",

            "cc-summary-grid"

        );

        adicionarCampoResumo(

            grade,

            "Perfil",

            PERFIS[dadosCliente.perfil]

        );

        adicionarCampoResumo(

            grade,

            "Nome",

            dadosCliente.nome

        );

        adicionarCampoResumo(

            grade,

            "E-mail",

            dadosCliente.email

        );

        adicionarCampoResumo(

            grade,

            "WhatsApp",

            formatarWhatsApp(
                dadosCliente.whatsapp
            )

        );

        adicionarCampoResumo(

            grade,

            "Cidade e estado",

            dadosCliente.cidade_uf

        );

        if (

            ["pj", "mei"].includes(
                dadosCliente.perfil
            )

        ) {

            adicionarCampoResumo(

                grade,

                "Razão social",

                dadosCliente.razao_social

            );

            adicionarCampoResumo(

                grade,

                "CNPJ",

                dadosCliente.cnpj

                    ? formatarCNPJ(
                        dadosCliente.cnpj
                    )

                    : "Não informado"

            );

        }

        if (dadosCliente.observacoes) {

            adicionarCampoResumo(

                grade,

                "Informações adicionais",

                dadosCliente.observacoes

            );

        }

        destino.append(grade);

    }

    /* ==================================================
       13. REVISAO DOS SERVICOS
       ================================================== */

    function renderizarServicos() {

        const destino = $("resumo-servicos");

        destino.replaceChildren();

        if (!itens.length) {

            destino.append(

                elemento(

                    "p",

                    "Nenhum serviço selecionado."

                )

            );

            return;

        }

        for (const item of itens) {

            destino.append(

                criarLinhaServico(item)

            );

            if (!item.dadosSimulacao) {

                continue;

            }

            const s = item.dadosSimulacao;

            const grade = elemento(

                "div",

                "",

                "cc-summary-grid"

            );

            adicionarCampoResumo(

                grade,

                "Regime tributário",

                s.regime

            );

            adicionarCampoResumo(

                grade,

                "Faixa de faturamento",

                s.faixa

            );

            adicionarCampoResumo(

                grade,

                "Setor",

                s.setor

            );

            adicionarCampoResumo(

                grade,

                "Vínculos",

                String(s.vinculos)

            );

            destino.append(grade);

        }

    }

    /* ==================================================
       14. REVISAO FINANCEIRA

       Separacao entre:
       - Servicos avulsos.
       - Diagnosticos.
       - Honorarios mensais.
       - Valores sob analise.
       - Estimativa para Pix.
       - Valor autorizado pelo servidor.
       ================================================== */

    function renderizarFinanceiro() {

        const destino = $("resumo-financeiro");

        destino.replaceChildren();

        const total = calcularTotais();

        const grade = elemento(

            "div",

            "",

            "cc-summary-grid"

        );

        adicionarCampoResumo(

            grade,

            "Serviços selecionados",

            String(total.quantidade)

        );

        adicionarCampoResumo(

            grade,

            "Total estimado dos serviços avulsos",

            moeda(total.avulso)

        );

        if (total.direto > 0) {

            adicionarCampoResumo(

                grade,

                "Serviços elegíveis para pagamento direto",

                moeda(total.direto)

            );

        }

        if (total.diagnostico > 0) {

            adicionarCampoResumo(

                grade,

                "Diagnósticos incluídos nos serviços avulsos",

                moeda(total.diagnostico)

            );

        }

        if (total.analise > 0) {

            adicionarCampoResumo(

                grade,

                "Valores avulsos sujeitos à análise",

                moeda(total.analise)

            );

        }

        if (total.mensal > 0) {

            adicionarCampoResumo(

                grade,

                "Honorários mensais estimados",

                moeda(total.mensal) + "/mês"

            );

        }

        if (total.gratuitos > 0) {

            adicionarCampoResumo(

                grade,

                "Serviços gratuitos",

                String(total.gratuitos)

            );

        }

        if (

            total.pagamentoEstimado > 0 &&

            !total.exigirAnalisePrevia

        ) {

            adicionarCampoResumo(

                grade,

                "Estimativa para pagamento via Pix",

                moeda(total.pagamentoEstimado)

            );

        }

        if (total.pagamentoAutorizado) {

            adicionarCampoResumo(

                grade,

                "Valor autorizado para pagamento",

                moeda(total.pagamentoLiberado)

            );

        }

        destino.append(grade);

        /*
         * Mensagens comerciais dinamicas.
         *
         * Nao apresentar uma estimativa como
         * cobranca autorizada.
         */

        let mensagem;

        if (total.exigirAnalisePrevia) {

            mensagem =

                "Os serviços selecionados dependem de análise profissional. A Casa Contábil confirmará o escopo, os valores e as condições de contratação.";

        } else if (total.pagamentoAutorizado) {

            mensagem =

                "O valor da cobrança foi autorizado. Confira as condições antes de realizar o pagamento.";

        } else if (

            total.pagamentoEstimado > 0 &&

            pixDisponivel()

        ) {

            mensagem =

                "Os serviços selecionados são elegíveis para pagamento via Pix. O valor definitivo será validado antes da cobrança.";

        } else if (total.pagamentoEstimado > 0) {

            mensagem =

                "Confira os valores estimados. As condições de pagamento serão apresentadas após a validação da solicitação.";

        } else {

            mensagem =

                "Confira os serviços e as condições de atendimento antes de registrar sua solicitação.";

        }

        destino.append(

            elemento(

                "p",

                mensagem,

                "cc-financial-status"

            )

        );

        apresentarPoliticaCancelamento();

    }

    /* ==================================================
       15. POLITICA DE CANCELAMENTO

       O prazo legal sera aplicado quando cabivel.

       O navegador nao decide a elegibilidade
       definitiva nem executa devolucoes.
       ================================================== */

    function apresentarPoliticaCancelamento() {

        const cancelamento = CONFIG?.cancelamento;

        const destino = $("politica-cancelamento");

        if (!destino) {

            return;

        }

        destino.hidden =

            cancelamento?.habilitado !== true;

        destino.replaceChildren();

        if (destino.hidden) {

            return;

        }

        const titulo = elemento(

            "strong",

            "Cancelamento e devolução"

        );

        const mensagem = elemento(

            "p",

            cancelamento.mensagemPolitica ||

            "Nas contratações em que se aplica o direito de arrependimento, o consumidor poderá desistir no prazo legal de sete dias, sem necessidade de justificativa, com devolução integral dos valores devidos."

        );

        destino.append(

            titulo,

            mensagem

        );

        destino.append(

            elemento(

                "p",

                "O pedido de cancelamento poderá ser encaminhado pelos canais oficiais de atendimento. A devolução será processada conforme as condições legais aplicáveis."

            )

        );

        /*
         * Link para os termos.
         *
         * Restringe a navegacao ao mesmo site.
         */

        const enderecoTermos =

            CONFIG?.paginas?.termos;

        if (

            typeof enderecoTermos === "string" &&

            enderecoTermos.trim()

        ) {

            try {

                const url = new URL(

                    enderecoTermos,

                    window.location.href

                );

                if (

                    url.protocol === "https:" &&

                    url.origin === location.origin &&

                    !url.username &&

                    !url.password &&

                    url.pathname === new URL(

                        "termos.html",

                        location.href

                    ).pathname

                ) {

                    const link = elemento(

                        "a",

                        "Consultar os termos de contratação"

                    );

                    link.href = url.href;

                    link.target = "_blank";

                    link.rel = "noopener noreferrer";

                    destino.append(link);

                }

            } catch {

                // Endereco invalido: nao exibir link.

            }

        }

    }

    /* ==================================================
       16. REVISAO DOCUMENTAL

       A indicacao de posse de um documento
       nao representa recebimento ou validacao.

       Nenhum documento e enviado nesta etapa.
       ================================================== */

    function renderizarDocumentos() {

        const destino = $("resumo-documentos");

        destino.replaceChildren();

        for (const item of itens) {

            const grupo = elemento(

                "div",

                "",

                "cc-document-group"

            );

            grupo.append(

                elemento(

                    "h4",

                    item.nome

                )

            );

            if (!item.documentos.length) {

                grupo.append(

                    elemento(

                        "p",

                        "Documentação a confirmar após análise profissional."

                    )

                );

            } else {

                const lista = elemento(

                    "ul",

                    "",

                    "cc-document-list"

                );

                for (const documento of item.documentos) {

                    const informado =

                        item.documentosDisponiveis

                            .includes(documento);

                    const situacao = informado

                        ? " — Cliente informou possuir"

                        : " — A providenciar";

                    lista.append(

                        elemento(

                            "li",

                            documento + situacao

                        )

                    );

                }

                grupo.append(lista);

            }

            destino.append(grupo);

        }

        destino.append(

            elemento(

                "p",

                "A documentação necessária será confirmada pela Casa Contábil. A indicação de posse não representa recebimento, autenticidade ou conferência dos documentos."

            )

        );

    }

    /* ==================================================
       17. ATENDIMENTO PELO WHATSAPP

       Nao incluir:
       - Token financeiro.
       - Token Turnstile.
       - Chave de idempotencia.
       - Dados pessoais do formulario.
       ================================================== */

    function configurarWhatsApp() {

        const numero = normalizarWhatsApp(

            String(WHATSAPP)

        );

        const links = [

            $("link-whatsapp"),

            $("link-whatsapp-confirmacao")

        ].filter(Boolean);

        if (!numero) {

            for (const link of links) {

                link.removeAttribute("href");

                link.hidden = true;

            }

            return;

        }

        const linhas = [

            "Olá! Gostaria de atendimento da Casa Contábil."

        ];

        if (concluido && protocolo) {

            linhas.push(

                "",

                "Protocolo: " + protocolo,

                "Gostaria de acompanhar minha solicitação."

            );

        } else if (itens.length) {

            linhas.push(

                "",

                "Serviços de meu interesse:"

            );

            for (const item of itens) {

                linhas.push(

                    "- " +

                    item.nome +

                    ": " +

                    descricaoPreco(item)

                );

            }

            linhas.push(

                "",

                "Gostaria de confirmar as condições de contratação."

            );

        } else {

            linhas.push(

                "",

                "Gostaria de conhecer os serviços disponíveis."

            );

        }

        /*
         * Limita o tamanho da mensagem para
         * evitar enderecos excessivamente longos.
         */

        const mensagemCompleta = linhas.join("\n");

        const mensagem = mensagemCompleta.length > 1500

            ? mensagemCompleta.slice(0, 1450) +

              "\nDemais serviços a confirmar."

            : mensagemCompleta;

        const url =

            "https://wa.me/" +

            numero +

            "?text=" +

            encodeURIComponent(mensagem);

        for (const link of links) {

            link.href = url;

            link.target = "_blank";

            link.rel = "noopener noreferrer";

            link.hidden = false;

        }

    }

    /* ==================================================
       18. CONTROLE DO CARRINHO
       ================================================== */

    function apresentarCarrinhoVazio() {

        itens = [];

        dadosCliente = null;

        assinaturaCarrinho =

            identificarCarrinho([]);

        autorizacaoFinanceira = null;

        redirecionandoPagamento = false;

        definirBloqueio(
            "btn-revisar",
            true
        );

        definirBloqueio(
            "btn-pagamento",
            true
        );

        definirBloqueio(
            "btn-confirmar",
            true
        );

        definirBloqueio(
            "btn-ir-pagamento",
            true
        );

        definirVisibilidade(
            "btn-ir-pagamento",
            false
        );

        definirVisibilidade(
            "btn-acompanhar-pagamento",
            false
        );

        $("aceite-termos").checked = false;

        removerCaptcha();

        renderizarLateral();

        configurarWhatsApp();

        mostrarEtapa(

            "carrinho-vazio",

            false

        );

        atualizarStatus(

            "Selecione os serviços que deseja contratar."

        );

    }

    function apresentarCarrinhoInvalido() {

        apresentarCarrinhoVazio();

        carrinhoValido = false;

        mostrarErro(

            "Não foi possível recuperar os serviços",

            "Volte à central de serviços e refaça sua seleção."

        );

        atualizarStatus(

            "O carrinho precisa ser revisado.",

            "erro"

        );

    }

    function conferirCarrinhoAtual() {

        if (

            !ambienteValido ||

            concluido ||

            enviando

        ) {

            return false;

        }

        /*
         * Em caso de resposta incerta, preservar
         * a solicitacao original e sua chave.
         *
         * Nao criar outro pedido automaticamente.
         */

        if (resultadoIncerto) {

            return Boolean(

                solicitacaoPendente

            );

        }

        try {

            const atualizado = carregarCarrinho();

            const assinatura = identificarCarrinho(

                atualizado

            );

            if (

                assinatura !== assinaturaCarrinho ||

                !carrinhoValido

            ) {

                itens = atualizado;

                assinaturaCarrinho = assinatura;

                carrinhoValido = true;

                dadosCliente = null;

                chaveIdempotencia = null;

                assinaturaSolicitacao = null;

                solicitacaoPendente = null;

                autorizacaoFinanceira = null;

                redirecionandoPagamento = false;

                removerCaptcha();

                $("aceite-termos").checked = false;

                definirBloqueio(

                    "btn-pagamento",

                    true

                );

                definirBloqueio(

                    "btn-confirmar",

                    true

                );

                definirBloqueio(

                    "btn-ir-pagamento",

                    true

                );

                definirVisibilidade(

                    "btn-ir-pagamento",

                    false

                );

                definirVisibilidade(

                    "btn-acompanhar-pagamento",

                    false

                );

                $("resumo-cliente").replaceChildren();

                $("resumo-servicos").replaceChildren();

                $("resumo-financeiro").replaceChildren();

                $("resumo-documentos").replaceChildren();

                renderizarLateral();

                configurarWhatsApp();

                if (!itens.length) {

                    apresentarCarrinhoVazio();

                } else {

                    mostrarEtapa("cadastro");

                    atualizarBotaoRevisao();

                    atualizarStatus(

                        "O carrinho foi alterado. Revise sua solicitação."

                    );

                }

                return false;

            }

            return itens.length > 0;

        } catch {

            apresentarCarrinhoInvalido();

            return false;

        }

    }

    /* ==================================================
       19. CONTROLE DO BOTAO DE REVISAO
       ================================================== */

    function atualizarBotaoRevisao() {

        definirBloqueio(

            "btn-revisar",

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            !carrinhoValido ||

            !itens.length ||

            enviando ||

            concluido ||

            resultadoIncerto

        );

    }

    /* ==================================================
       20. ETAPA DE REVISAO
       ================================================== */

    function revisar(evento) {

        evento?.preventDefault();

        if (

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            enviando ||

            concluido ||

            resultadoIncerto ||

            etapaAtual !== "cadastro"

        ) {

            return;

        }

        limparErro();

        if (!conferirCarrinhoAtual()) {

            return;

        }

        const cliente = obterDadosCliente();

        if (!cliente) {

            return;

        }

        dadosCliente = cliente;

        renderizarCliente();

        renderizarServicos();

        renderizarFinanceiro();

        renderizarDocumentos();

        renderizarLateral();

        $("aceite-termos").checked = false;

        mostrarEtapa("revisao");

        atualizarAceite();

        atualizarStatus(

            "Confira seus dados, serviços e condições de contratação antes de continuar."

        );

    }

    /* ==================================================
       21. ACEITE DOS TERMOS
       ================================================== */

    function atualizarAceite() {

        const aceito =

            $("aceite-termos").checked === true;

        definirBloqueio(

            "btn-pagamento",

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            !aceito ||

            !dadosCliente ||

            !carrinhoValido ||

            !itens.length ||

            enviando ||

            concluido ||

            resultadoIncerto

        );

        const total = calcularTotais();

        if (total.exigirAnalisePrevia) {

            definirTexto(

                "btn-pagamento",

                "Continuar solicitação"

            );

        } else if (

            total.pagamentoEstimado > 0 &&

            pixDisponivel()

        ) {

            definirTexto(

                "btn-pagamento",

                "Continuar para pagamento"

            );

        } else {

            definirTexto(

                "btn-pagamento",

                "Continuar contratação"

            );

        }

        /*
         * O aceite nao autoriza uma cobranca
         * sem validacao financeira do servidor.
         */

    }

    /* ==================================================
       22. RETORNAR AO CADASTRO
       ================================================== */

    function voltarCadastro(evento) {

        evento?.preventDefault();

        if (

            enviando ||

            concluido ||

            resultadoIncerto

        ) {

            return;

        }

        limparErro();

        removerCaptcha();

        dadosCliente = null;

        chaveIdempotencia = null;

        assinaturaSolicitacao = null;

        solicitacaoPendente = null;

        autorizacaoFinanceira = null;

        redirecionandoPagamento = false;

        $("aceite-termos").checked = false;

        $("resumo-cliente").replaceChildren();

        definirBloqueio(

            "btn-pagamento",

            true

        );

        definirBloqueio(

            "btn-confirmar",

            true

        );

        mostrarEtapa("cadastro");

        atualizarPerfil();

        atualizarBotaoRevisao();

        atualizarStatus(

            "Você pode corrigir os dados informados."

        );

    }

    /* ==================================================
       23. RETORNAR A REVISAO
       ================================================== */

    function voltarRevisao(evento) {

        evento?.preventDefault();

        if (

            enviando ||

            concluido ||

            resultadoIncerto

        ) {

            return;

        }

        limparErro();

        removerCaptcha();

        if (!conferirCarrinhoAtual()) {

            return;

        }

        if (!dadosCliente) {

            voltarCadastro();

            return;

        }

        renderizarCliente();

        renderizarServicos();

        renderizarFinanceiro();

        renderizarDocumentos();

        renderizarLateral();

        mostrarEtapa("revisao");

        atualizarAceite();

        atualizarStatus(

            "Confira novamente sua solicitação."

        );

    }

    /* ==================================================
       FIM DO BLOCO 02

       CONTINUACAO:
       BLOCO 03 - SEGURANCA, TURNSTILE,
       FORMALIZACAO E REGISTRO NO SERVIDOR
       ================================================== */
     /* ==================================================
       CASA CONTABIL
       CHECKOUT.JS - V3.4.0

       BLOCO 03
       SEGURANCA, TURNSTILE E REGISTRO
       ================================================== */

    /* ==================================================
       24. STATUS DA VERIFICACAO DE SEGURANCA
       ================================================== */

    function definirStatusCaptcha(status, mensagem) {

        const destino = $("turnstile-status");

        const area = $("area-turnstile");

        if (destino) {

            destino.dataset.status = status;

            destino.textContent = mensagem;

        }

        const estados = {

            carregando: "verificando",

            aguardando: "verificando",

            sucesso: "validado",

            expirado: "expirado",

            erro: "erro"

        };

        if (area) {

            area.dataset.state =

                estados[status] || "verificando";

        }

    }

    /* ==================================================
       25. VALIDACAO DO TOKEN TURNSTILE
       ================================================== */

    function tokenValido() {

        const validade =

            CONFIG?.turnstile?.validadeTokenMs;

        const idade = Date.now() - tokenGeradoEm;

        return (

            typeof tokenCaptcha === "string" &&

            tokenCaptcha.length > 0 &&

            tokenCaptcha.length <= 2048 &&

            Number.isSafeInteger(validade) &&

            validade > 0 &&

            idade >= 0 &&

            idade < validade

        );

    }

    function atualizarBotaoConfirmar() {

        const permitido = Boolean(

            ambienteValido &&

            CONFIG?.checkout?.registroHabilitado === true &&

            etapaAtual === "pagamento" &&

            !enviando &&

            !concluido &&

            Date.now() >= aguardarAte &&

            tokenValido() &&

            (

                resultadoIncerto

                    ? solicitacaoPendente !== null

                    : Boolean(dadosCliente) &&

                      $("aceite-termos").checked &&

                      carrinhoValido &&

                      itens.length > 0

            )

        );

        definirBloqueio(

            "btn-confirmar",

            !permitido

        );

    }

    function invalidarToken() {

        tokenCaptcha = null;

        tokenGeradoEm = 0;

        clearTimeout(temporizadorCaptcha);

        temporizadorCaptcha = null;

        atualizarBotaoConfirmar();

    }

    /* ==================================================
       26. CARREGAMENTO DO CLOUDFLARE TURNSTILE

       Carrega somente o script oficial.
       Evita carregamentos simultaneos.
       ================================================== */

    function carregarTurnstile() {

        if (

            window.turnstile &&

            typeof window.turnstile.render === "function" &&

            typeof window.turnstile.remove === "function"

        ) {

            return Promise.resolve(window.turnstile);

        }

        if (promessaScript) {

            return promessaScript;

        }

        const enderecoOficial =

            "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

        if (

            CONFIG?.turnstile?.scriptUrl !==

            enderecoOficial

        ) {

            return Promise.reject(

                new Error("TURNSTILE_URL_INVALIDA")

            );

        }

        promessaScript = new Promise((resolve, reject) => {

            const anterior = $(

                "cc-turnstile-script"

            );

            if (anterior) {

                anterior.remove();

            }

            const script = document.createElement(

                "script"

            );

            script.src = enderecoOficial;

            script.async = true;

            script.defer = true;

            script.id = "cc-turnstile-script";

            let finalizado = false;

            const timeout = setTimeout(() => {

                falhar("TURNSTILE_TIMEOUT");

            }, CONFIG.turnstile.timeoutCarregamentoMs);

            function falhar(codigo) {

                if (finalizado) {

                    return;

                }

                finalizado = true;

                clearTimeout(timeout);

                script.onload = null;

                script.onerror = null;

                script.remove();

                reject(new Error(codigo));

            }

            function concluir() {

                if (finalizado) {

                    return;

                }

                if (

                    !window.turnstile ||

                    typeof window.turnstile.render !== "function" ||

                    typeof window.turnstile.remove !== "function"

                ) {

                    falhar(

                        "TURNSTILE_INDISPONIVEL"

                    );

                    return;

                }

                finalizado = true;

                clearTimeout(timeout);

                script.onload = null;

                script.onerror = null;

                resolve(window.turnstile);

            }

            script.onload = () => {

                if (

                    typeof window.turnstile?.ready !==

                    "function"

                ) {

                    falhar(

                        "TURNSTILE_INDISPONIVEL"

                    );

                    return;

                }

                try {

                    window.turnstile.ready(concluir);

                } catch {

                    falhar(

                        "TURNSTILE_FALHA"

                    );

                }

            };

            script.onerror = () => {

                falhar(

                    "TURNSTILE_FALHA"

                );

            };

            document.head.append(script);

        }).catch(erro => {

            promessaScript = null;

            throw erro;

        });

        return promessaScript;

    }

    /* ==================================================
       27. REMOVER VERIFICACAO ANTERIOR
       ================================================== */

    function removerCaptcha() {

        geracaoWidget++;

        invalidarToken();

        if (

            widgetId !== null &&

            typeof window.turnstile?.remove === "function"

        ) {

            try {

                window.turnstile.remove(widgetId);

            } catch {

                // O token local ja foi invalidado.

            }

        }

        widgetId = null;

        $("turnstile-widget")?.replaceChildren();

    }

    /* ==================================================
       28. PREPARAR VERIFICACAO DE SEGURANCA
       ================================================== */

    async function prepararCaptcha(evento) {

        evento?.preventDefault();

        if (

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            enviando ||

            concluido ||

            etapaAtual !== "pagamento"

        ) {

            return;

        }

        removerCaptcha();

        const geracao = geracaoWidget;

        definirVisibilidade(

            "btn-renovar-captcha",

            false

        );

        definirStatusCaptcha(

            "carregando",

            "Carregando verificação de segurança..."

        );

        function widgetAtual() {

            return (

                geracao === geracaoWidget &&

                etapaAtual === "pagamento" &&

                !concluido &&

                !enviando

            );

        }

        try {

            const api = await carregarTurnstile();

            if (!widgetAtual()) {

                return;

            }

            definirStatusCaptcha(

                "aguardando",

                "Conclua a verificação de segurança."

            );

            const largura =

                $("turnstile-widget").clientWidth;

            widgetId = api.render(

                "#turnstile-widget",

                {

                    sitekey: CONFIG.turnstile.siteKey,

                    action: CONFIG.turnstile.action,

                    theme: CONFIG.turnstile.tema || "auto",

                    language: "pt-BR",

                    size: largura < 300

                        ? "compact"

                        : CONFIG.turnstile.tamanho || "normal",

                    appearance: "always",

                    execution: "render",

                    retry: "never",

                    "refresh-expired": "manual",

                    "refresh-timeout": "manual",

                    "response-field": false,

                    callback: token => {

                        if (!widgetAtual()) {

                            return;

                        }

                        if (

                            typeof token !== "string" ||

                            !token.length ||

                            token.length > 2048

                        ) {

                            falhaCaptcha(

                                "Não foi possível validar a verificação."

                            );

                            return;

                        }

                        tokenCaptcha = token;

                        tokenGeradoEm = Date.now();

                        definirVisibilidade(

                            "btn-renovar-captcha",

                            false

                        );

                        definirStatusCaptcha(

                            "sucesso",

                            "Verificação concluída. Você pode continuar."

                        );

                        atualizarBotaoConfirmar();

                        clearTimeout(

                            temporizadorCaptcha

                        );

                        temporizadorCaptcha = setTimeout(

                            () => {

                                if (widgetAtual()) {

                                    expirarCaptcha();

                                }

                            },

                            CONFIG.turnstile.validadeTokenMs

                        );

                    },

                    "expired-callback": () => {

                        if (widgetAtual()) {

                            expirarCaptcha();

                        }

                    },

                    "timeout-callback": () => {

                        if (widgetAtual()) {

                            falhaCaptcha(

                                "O tempo da verificação terminou. Renove para continuar."

                            );

                        }

                    },

                    "error-callback": () => {

                        if (widgetAtual()) {

                            falhaCaptcha(

                                "Não foi possível concluir a verificação. Tente novamente."

                            );

                        }

                    },

                    "unsupported-callback": () => {

                        if (widgetAtual()) {

                            falhaCaptcha(

                                "Navegador incompatível. Atualize o navegador ou fale pelo WhatsApp."

                            );

                        }

                    }

                }

            );

        } catch {

            if (widgetAtual()) {

                falhaCaptcha(

                    "Não foi possível carregar a verificação de segurança."

                );

            }

        }

    }

    /* ==================================================
       29. TRATAMENTO DE FALHAS DO CAPTCHA
       ================================================== */

    function falhaCaptcha(mensagem) {

        invalidarToken();

        definirStatusCaptcha(

            "erro",

            mensagem

        );

        definirVisibilidade(

            "btn-renovar-captcha",

            true

        );

    }

    function expirarCaptcha() {

        invalidarToken();

        definirStatusCaptcha(

            "expirado",

            "Sua verificação expirou. Renove para continuar."

        );

        definirVisibilidade(

            "btn-renovar-captcha",

            true

        );

    }

    /* ==================================================
       30. APRESENTACAO DOS METODOS DE PAGAMENTO

       A exibicao do Pix nao representa
       autorizacao para realizar uma cobranca.
       ================================================== */

    function apresentarMetodosPagamento() {

        const destino = $("metodos-pagamento");

        if (!destino) {

            return;

        }

        const total = calcularTotais();

        const disponivel =

            pixDisponivel() &&

            total.pagamentoEstimado > 0 &&

            !total.exigirAnalisePrevia;

        destino.hidden = !disponivel;

        destino.disabled = true;

        if (!disponivel) {

            return;

        }

        /*
         * Preserva a estrutura do HTML existente.
         * Pix sera o unico metodo apresentado.
         */

        const controles = destino.querySelectorAll(

            'input[type="radio"], input[type="checkbox"]'

        );

        for (const controle of controles) {

            const metodo = String(

                controle.value

            ).toLowerCase();

            const pix = metodo === "pix";

            controle.checked = pix;

            controle.disabled = true;

            const rotulo = controle.closest("label");

            if (rotulo) {

                rotulo.hidden = !pix;

            }

        }

        definirTexto(

            "metodo-pagamento-selecionado",

            "Pix — Mercado Pago"

        );

        definirTexto(

            "status-autorizacao-financeira",

            "Aguardando autorização financeira"

        );

    }

    /* ==================================================
       31. ETAPA DE FORMALIZACAO
       ================================================== */

    function abrirPagamento(evento) {

        evento?.preventDefault();

        if (

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            concluido ||

            enviando ||

            resultadoIncerto ||

            etapaAtual !== "revisao"

        ) {

            return;

        }

        limparErro();

        if (!conferirCarrinhoAtual()) {

            return;

        }

        if (

            !dadosCliente ||

            !$("aceite-termos").checked

        ) {

            mostrarErro(

                "Aceite necessário",

                "Leia e aceite os termos antes de continuar."

            );

            return;

        }

        const total = calcularTotais();

        const elegivelPix =

            pixDisponivel() &&

            total.pagamentoEstimado > 0 &&

            !total.exigirAnalisePrevia;

        /*
         * O valor efetivamente autorizado continua
         * sendo zero ate a resposta do servidor.
         */

        definirTexto(

            "valor-pagamento",

            moeda(total.pagamentoLiberado)

        );

        definirTexto(

            "valor-pagamento-estimado",

            moeda(total.pagamentoEstimado)

        );

        definirVisibilidade(

            "aviso-analise-previa",

            total.exigirAnalisePrevia

        );

        apresentarMetodosPagamento();

        apresentarPoliticaCancelamento();

        let mensagem;

        let rotuloBotao;

        if (total.exigirAnalisePrevia) {

            mensagem =

                "Sua solicitação será registrada para análise profissional. Os valores e as condições definitivas serão apresentados pela Casa Contábil.";

            rotuloBotao =

                "Registrar solicitação";

        } else if (elegivelPix) {

            mensagem =

                "Conclua a verificação de segurança para registrar sua contratação. O pagamento via Pix será apresentado após a autorização financeira.";

            rotuloBotao =

                "Registrar e continuar";

        } else if (total.pagamentoEstimado > 0) {

            mensagem =

                "Registre sua solicitação para receber o protocolo e as orientações sobre as condições de pagamento.";

            rotuloBotao =

                "Registrar contratação";

        } else {

            mensagem =

                "Conclua a verificação de segurança para registrar seu atendimento.";

            rotuloBotao =

                "Registrar atendimento";

        }

        definirTexto(

            "mensagem-pagamento",

            mensagem

        );

        $("mensagem-pagamento").dataset.status =

            "info";

        definirBloqueio(

            "btn-confirmar",

            true

        );

        definirTexto(

            "btn-confirmar",

            rotuloBotao

        );

        mostrarEtapa("pagamento");

        atualizarStatus(

            "Conclua a formalização para receber seu protocolo."

        );

        prepararCaptcha();

    }

    /* ==================================================
       32. PREPARAR SOLICITACAO

       COMPATIBILIDADE COM SMART-RESPONDER 2.0.0

       O navegador nao envia:
       - Valores de cobranca.
       - Autorizacoes financeiras.
       - Status de pagamento.
       - Credenciais administrativas.
       - Chaves privadas do Mercado Pago.
       ================================================== */

    function montarSolicitacao() {

        if (

            !dadosCliente ||

            !$("aceite-termos").checked ||

            !itens.length

        ) {

            throw new Error(

                "SOLICITACAO_INCOMPLETA"

            );

        }

        const cliente = {

            ...dadosCliente

        };

        if (

            !["pj", "mei"].includes(

                cliente.perfil

            )

        ) {

            delete cliente.razao_social;

            delete cliente.cnpj;

        }

        const servicos = itens.map(item => {

            const registro = {

                codigo: item.codigo,

                documentos: [

                    ...item.documentos

                ],

                documentosDisponiveis: [

                    ...item.documentosDisponiveis

                ]

            };

            if (item.codigo === "mensal") {

                registro.dadosSimulacao = {

                    ...item.dadosSimulacao

                };

            }

            return registro;

        });

        servicos.sort(

            (a, b) =>

                a.codigo.localeCompare(b.codigo)

        );

        return {

            cliente,

            itens: servicos,

            aceite_termos: true,

            versao_termos:

                CONFIG.checkout.versaoTermos

        };

    }

    /* ==================================================
       33. CONTROLE DE IDEMPOTENCIA

       Evita criar outro pedido em caso de
       resposta incerta ou interrupcao de rede.

       A chave permanece em memoria.
       O servidor devera garantir unicidade.
       ================================================== */

    function prepararSolicitacao() {

        if (resultadoIncerto) {

            if (!solicitacaoPendente) {

                throw new Error(

                    "SOLICITACAO_PENDENTE_INVALIDA"

                );

            }

            return solicitacaoPendente;

        }

        const dados = montarSolicitacao();

        const assinatura = JSON.stringify(dados);

        if (

            !chaveIdempotencia ||

            assinaturaSolicitacao !== assinatura

        ) {

            if (

                typeof window.crypto?.randomUUID !==

                "function"

            ) {

                throw new Error(

                    "GERADOR_SEGURO_INDISPONIVEL"

                );

            }

            chaveIdempotencia =

                window.crypto.randomUUID();

            assinaturaSolicitacao = assinatura;

        }

        solicitacaoPendente = {

            chave_idempotencia: chaveIdempotencia,

            ...dados

        };

        return solicitacaoPendente;

    }

    /* ==================================================
       34. CONTROLE DA INTERFACE DURANTE O ENVIO
       ================================================== */

    function bloquearInterface(ativo) {

        enviando = ativo;

        definirBloqueio(

            "btn-voltar-revisao",

            ativo || resultadoIncerto || concluido

        );

        definirBloqueio(

            "btn-voltar-cadastro",

            ativo || resultadoIncerto || concluido

        );

        definirBloqueio(

            "btn-renovar-captcha",

            ativo || concluido

        );

        $("btn-confirmar").setAttribute(

            "aria-busy",

            String(ativo)

        );

        const total = calcularTotais();

        let rotulo = "Registrar solicitação";

        if (ativo) {

            rotulo =

                "Registrando solicitação...";

        } else if (concluido) {

            rotulo =

                "Solicitação registrada";

        } else if (resultadoIncerto) {

            rotulo =

                "Verificar registro novamente";

        } else if (

            pixDisponivel() &&

            total.pagamentoEstimado > 0 &&

            !total.exigirAnalisePrevia

        ) {

            rotulo =

                "Registrar e continuar";

        }

        definirTexto(

            "btn-confirmar",

            rotulo

        );

        carregamento(

            ativo,

            "Registrando sua solicitação com segurança..."

        );

        atualizarBotaoConfirmar();

    }

    /* ==================================================
       35. VALIDACAO DA RESPOSTA DO SERVIDOR

       Aceita o contrato atual sem cobranca.

       Prepara tambem o contrato futuro contendo
       autorizacao_financeira.

       A autorizacao sera validada separadamente
       no bloco financeiro.
       ================================================== */

    function validarResposta(data) {

        if (

            !data ||

            typeof data !== "object" ||

            Array.isArray(data) ||

            data.sucesso !== true ||

            data.versao !== CONFIG.checkout.versaoApi ||

            data.ambiente !== AMBIENTE ||

            typeof data.pedido_existente !== "boolean" ||

            typeof data.protocolo !== "string" ||

            !/^CC-\d{8}-[A-F0-9]{32}$/.test(

                data.protocolo

            ) ||

            data.status !== "solicitado" ||

            data.moeda !== "BRL" ||

            typeof data.pagamento_autorizado !== "boolean"

        ) {

            return false;

        }

        for (const campo of [

            "valor_avulso_centavos",

            "valor_mensal_base_centavos"

        ]) {

            const valor = data[campo];

            if (

                valor !== null &&

                !(

                    Number.isSafeInteger(valor) &&

                    valor >= 0 &&

                    valor <= LIMITE_SERVICOS * LIMITE_VALOR

                )

            ) {

                return false;

            }

        }

        const valorAutorizado =

            data.valor_autorizado_centavos;

        if (

            !Number.isSafeInteger(valorAutorizado) ||

            valorAutorizado < 0 ||

            valorAutorizado >

                LIMITE_SERVICOS * LIMITE_VALOR

        ) {

            return false;

        }

        if (

            data.pagamento_autorizado === false &&

            valorAutorizado !== 0

        ) {

            return false;

        }

        if (

            data.pagamento_autorizado === true &&

            valorAutorizado <= 0

        ) {

            return false;

        }

        /*
         * A confirmacao do registro e independente
         * da disponibilidade da autorizacao financeira.
         *
         * Se a autorizacao estiver ausente ou invalida,
         * o pedido registrado continua existindo.
         *
         * O Bloco 04 nao liberara o pagamento sem
         * validar todos os dados da cobranca.
         */

        return true;

    }

    /* ==================================================
       36. CONTROLE DO LIMITE DE SOLICITACOES
       ================================================== */

    function calcularEsperaServidor(resposta) {

        const cabecalho = resposta.headers.get(

            "Retry-After"

        );

        let segundos = 900;

        if (cabecalho) {

            if (/^\d+$/.test(cabecalho)) {

                segundos = Number(cabecalho);

            } else {

                const data = Date.parse(cabecalho);

                if (Number.isFinite(data)) {

                    segundos = Math.ceil(

                        (data - Date.now()) / 1000

                    );

                }

            }

        }

        if (!Number.isFinite(segundos)) {

            segundos = 900;

        }

        return Math.max(

            60,

            Math.min(segundos, 3600)

        );

    }

    /* ==================================================
       37. TRATAMENTO DE FALHAS DO SERVIDOR
       ================================================== */

    function tratarFalhaServidor(resposta, dados) {

        const codigo = dados?.codigo;

        if (resposta.status === 429) {

            const espera = calcularEsperaServidor(

                resposta

            );

            aguardarAte =

                Date.now() + espera * 1000;

            setTimeout(

                atualizarBotaoConfirmar,

                espera * 1000 + 100

            );

            mostrarErro(

                "Limite de solicitações",

                "Aguarde aproximadamente " +

                Math.ceil(espera / 60) +

                " minuto(s) antes de tentar novamente ou fale pelo WhatsApp."

            );

            return;

        }

        if (codigo === "CAPTCHA_INVALIDO") {

            mostrarErro(

                "Verificação inválida",

                "Renove a verificação de segurança antes de continuar."

            );

            return;

        }

        if (codigo === "ACESSO_PUBLICO_INVALIDO") {

            mostrarErro(

                "Acesso não autorizado",

                "Não foi possível validar o acesso. Utilize os canais oficiais da Casa Contábil."

            );

            return;

        }

        if (resposta.status === 409) {

            mostrarErro(

                "Solicitação em conferência",

                "Não crie outro pedido. Repita a mesma solicitação ou entre em contato com o escritório."

            );

            return;

        }

        if (resposta.status >= 500) {

            mostrarErro(

                "Instabilidade temporária",

                "Não foi possível confirmar o registro. Tente novamente com os mesmos dados."

            );

            return;

        }

        mostrarErro(

            "Registro não confirmado",

            "Não foi possível confirmar sua solicitação. Tente novamente com os mesmos dados ou fale com o escritório."

        );

    }

    /* ==================================================
       38. REGISTRAR SOLICITACAO NO SERVIDOR

       ENDPOINT:
       CONFIG.endpoints.solicitacao

       O endpoint administrativo de pagamento
       nao deve ser chamado pelo navegador.
       ================================================== */

    async function registrarSolicitacao(evento) {

        evento?.preventDefault();

        if (

            !ambienteValido ||

            CONFIG?.checkout?.registroHabilitado !== true ||

            concluido ||

            enviando ||

            etapaAtual !== "pagamento" ||

            Date.now() < aguardarAte

        ) {

            return;

        }

        limparErro();

        if (!conferirCarrinhoAtual()) {

            return;

        }

        if (

            !resultadoIncerto &&

            (

                !dadosCliente ||

                !$("aceite-termos").checked

            )

        ) {

            mostrarErro(

                "Solicitação incompleta",

                "Confira os dados e o aceite dos termos."

            );

            return;

        }

        if (!tokenValido()) {

            expirarCaptcha();

            return;

        }

        let conteudo;

        try {

            const corpo = {

                ...prepararSolicitacao(),

                turnstile_token: tokenCaptcha

            };

            conteudo = JSON.stringify(corpo);

        } catch {

            mostrarErro(

                "Não foi possível preparar a solicitação",

                "Utilize um navegador atualizado ou fale pelo WhatsApp."

            );

            return;

        }

        const tamanho = new TextEncoder()

            .encode(conteudo)

            .length;

        if (tamanho > 65536) {

            mostrarErro(

                "Solicitação muito extensa",

                "Reduza a quantidade de serviços e informações."

            );

            return;

        }

        const jaEraIncerto = resultadoIncerto;

        bloquearInterface(true);

        invalidarToken();

        definirStatusCaptcha(

            "carregando",

            "Validando a solicitação no servidor..."

        );

        const controller = new AbortController();

        const timeout = setTimeout(

            () => controller.abort(),

            CONFIG.checkout.timeoutRequisicaoMs

        );

        try {

            const resposta = await fetch(

                CONFIG.endpoints.solicitacao,

                {

                    method: "POST",

                    headers: {

                        "Content-Type": "application/json",

                        "Accept": "application/json"

                    },

                    body: conteudo,

                    signal: controller.signal,

                    credentials: "omit",

                    cache: "no-store",

                    redirect: "error",

                    referrerPolicy: "no-referrer"

                }

            );

            const tipoConteudo =

                resposta.headers.get(

                    "Content-Type"

                ) || "";

            if (

                !/^application\/json(?:\s*;|$)/i.test(

                    tipoConteudo

                )

            ) {

                throw new Error(

                    "RESPOSTA_NAO_JSON"

                );

            }

            const dados = await resposta.json();

            if (

                [200, 201].includes(resposta.status) &&

                validarResposta(dados)

            ) {

                /*
                 * O registro foi confirmado.
                 *
                 * A funcao apresentarConfirmacao,
                 * implementada no Bloco 04, tratara
                 * separadamente o estado financeiro.
                 */

                concluido = true;

                resultadoIncerto = false;

                protocolo = dados.protocolo;

                try {

                    apresentarConfirmacao(dados);

                } catch {

                    /*
                     * Uma falha visual nao invalida
                     * um pedido confirmado pelo servidor.
                     *
                     * Nao permitir novo envio.
                     */

                    definirBloqueio(

                        "btn-confirmar",

                        true

                    );

                    definirBloqueio(

                        "btn-ir-pagamento",

                        true

                    );

                    definirVisibilidade(

                        "btn-ir-pagamento",

                        false

                    );

                    mostrarErro(

                        "Solicitação registrada",

                        "Seu protocolo é " +

                        protocolo +

                        ". Entre em contato com o escritório para continuar o atendimento."

                    );

                    atualizarStatus(

                        "Registro confirmado. Protocolo: " +

                        protocolo,

                        "sucesso"

                    );

                }

                return;

            }

            /*
             * Somente rejeicoes reconhecidamente
             * anteriores ao registro permitem
             * abandonar a tentativa atual.
             */

            const rejeicaoAnteriorAoRegistro =

                [400, 403, 429].includes(

                    resposta.status

                ) &&

                dados?.sucesso === false &&

                [

                    "CAPTCHA_INVALIDO",

                    "ACESSO_PUBLICO_INVALIDO"

                ].includes(dados.codigo);

            resultadoIncerto =

                jaEraIncerto ||

                !rejeicaoAnteriorAoRegistro;

            tratarFalhaServidor(

                resposta,

                dados

            );

        } catch (erro) {

            /*
             * Uma falha de rede nao comprova que
             * o servidor deixou de registrar o pedido.
             *
             * Preservar a mesma chave de idempotencia.
             */

            resultadoIncerto = true;

            const expirou =

                erro?.name === "AbortError";

            mostrarErro(

                expirou

                    ? "Tempo de resposta excedido"

                    : "Não foi possível confirmar o registro",

                "Não crie outro pedido. Renove a verificação de segurança para repetir a mesma solicitação."

            );

            atualizarStatus(

                "Aguardando confirmação do registro.",

                "aviso"

            );

        } finally {

            clearTimeout(timeout);

            conteudo = null;

            bloquearInterface(false);

            if (!concluido) {

                prepararCaptcha();

            }

        }

    }

    /* ==================================================
       39. LIMPEZA SEGURA DO CARRINHO

       Nao apagar um carrinho alterado
       em outra aba durante o registro.
       ================================================== */

    function limparCarrinhoConfirmado() {

        if (

            !concluido ||

            !protocolo ||

            CONFIG.checkout.limparCarrinhoAposConfirmacao !== true

        ) {

            return;

        }

        let removido = false;

        for (const tipo of [

            "localStorage",

            "sessionStorage"

        ]) {

            try {

                const armazenamento = window[tipo];

                const bruto = armazenamento.getItem(

                    CHAVE_CARRINHO

                );

                if (

                    bruto === null ||

                    bruto.length > 1048576

                ) {

                    continue;

                }

                const lista = JSON.parse(bruto);

                if (

                    !Array.isArray(lista) ||

                    lista.length > LIMITE_SERVICOS

                ) {

                    continue;

                }

                const normalizados =

                    lista.map(validarItem);

                const assinatura =

                    identificarCarrinho(

                        normalizados

                    );

                if (

                    assinatura !== assinaturaCarrinho

                ) {

                    continue;

                }

                /*
                 * Confere novamente antes de remover.
                 * Reduz o risco de apagar alteracoes
                 * realizadas durante o processamento.
                 */

                if (

                    armazenamento.getItem(

                        CHAVE_CARRINHO

                    ) !== bruto

                ) {

                    continue;

                }

                armazenamento.removeItem(

                    CHAVE_CARRINHO

                );

                if (

                    typeof CHAVE_METADADOS === "string" &&

                    CHAVE_METADADOS &&

                    CHAVE_METADADOS !== CHAVE_CARRINHO

                ) {

                    armazenamento.removeItem(

                        CHAVE_METADADOS

                    );

                }

                removido = true;

            } catch {

                /*
                 * A falha de limpeza nao cancela
                 * uma solicitacao ja registrada.
                 */

            }

        }

        if (removido) {

            document.dispatchEvent(

                new CustomEvent(

                    "cc:carrinho-atualizado",

                    {

                        bubbles: true,

                        detail: {

                            origem: "checkout",

                            ambiente: AMBIENTE,

                            motivo: "solicitacao-registrada"

                        }

                    }

                )

            );

        }

        /*
         * A lista em memoria permanece disponivel
         * para a conferencia financeira do pedido.
         *
         * Nao executar itens = [] neste ponto.
         */

    }

    /* ==================================================
       40. LIMPEZA DOS DADOS PESSOAIS

       Executar apos a confirmacao do registro.
       Preservar somente os dados necessarios
       para a apresentacao do pedido.
       ================================================== */

    function limparDadosPessoais() {

        dadosCliente = null;

        solicitacaoPendente = null;

        assinaturaSolicitacao = null;

        chaveIdempotencia = null;

        tokenCaptcha = null;

        tokenGeradoEm = 0;

        clearTimeout(

            temporizadorCaptcha

        );

        temporizadorCaptcha = null;

        $("form-checkout")?.reset();

        if ($("aceite-termos")) {

            $("aceite-termos").checked = false;

        }

        $("resumo-cliente")?.replaceChildren();

        limparErrosFormulario();

        atualizarPerfil();

    }

    /* ==================================================
       FIM DO BLOCO 03

       CONTINUACAO:
       BLOCO 04 - AUTORIZACAO FINANCEIRA,
       MERCADO PAGO, PIX, CONFIRMACAO,
       EVENTOS E INICIALIZACAO
       ================================================== */
     /* ==================================================
       CASA CONTABIL
       CHECKOUT.JS - V3.4.0

       BLOCO 04
       INTEGRACAO FINANCEIRA, PIX, CONFIRMACAO,
       EVENTOS E INICIALIZACAO
       ================================================== */

    /* ==================================================
       41. VALIDACAO DO ENDERECO DO MERCADO PAGO

       Nao aceitar enderecos arbitrarios.
       Nao aceitar credenciais na URL.
       Nao aceitar redirecionadores externos.
       ================================================== */

    function validarUrlPagamento(endereco) {

        if (

            typeof endereco !== "string" ||

            !endereco ||

            endereco.length > 4096

        ) {

            return false;

        }

        try {

            const url = new URL(endereco);

            const dominios = new Set([

                "mercadopago.com.br",

                "www.mercadopago.com.br"

            ]);

            if (

                url.protocol !== "https:" ||

                !dominios.has(url.hostname) ||

                url.username ||

                url.password ||

                url.port ||

                url.hash ||

                url.pathname !== "/checkout/v1/redirect"

            ) {

                return false;

            }

            const preferencias =

                url.searchParams.getAll("pref_id");

            if (

                preferencias.length !== 1 ||

                !/^[A-Za-z0-9_-]{10,200}$/.test(

                    preferencias[0]

                )

            ) {

                return false;

            }

            /*
             * Impede parametros de redirecionamento
             * nao previstos no contrato financeiro.
             */

            for (const chave of url.searchParams.keys()) {

                if (chave !== "pref_id") {

                    return false;

                }

            }

            return true;

        } catch {

            return false;

        }

    }

    /* ==================================================
       42. VALIDACAO DA AUTORIZACAO FINANCEIRA

       A autorizacao devera ser emitida pelo servidor.

       O navegador nao cria cobrancas, nao define
       valores definitivos e nao confirma pagamentos.
       ================================================== */

    function validarAutorizacaoFinanceira(

        dados,

        resposta

    ) {

        if (

            !dados ||

            typeof dados !== "object" ||

            Array.isArray(dados) ||

            !resposta ||

            resposta.sucesso !== true ||

            resposta.pagamento_autorizado !== true ||

            dados.sucesso !== true ||

            dados.pagamento_autorizado !== true ||

            dados.ambiente !== AMBIENTE ||

            resposta.ambiente !== AMBIENTE ||

            dados.protocolo !== protocolo ||

            dados.protocolo !== resposta.protocolo ||

            dados.moeda !== "BRL" ||

            dados.provedor !== "mercadopago" ||

            dados.metodo !== "pix"

        ) {

            return false;

        }

        if (

            !uuidValido(dados.pagamento_id) ||

            typeof dados.token !== "string" ||

            !/^[a-f0-9]{64}$/.test(dados.token)

        ) {

            return false;

        }

        if (

            !Number.isSafeInteger(

                dados.valor_autorizado_centavos

            ) ||

            dados.valor_autorizado_centavos <= 0 ||

            dados.valor_autorizado_centavos >

                LIMITE_SERVICOS * LIMITE_VALOR ||

            dados.valor_autorizado_centavos !==

                resposta.valor_autorizado_centavos

        ) {

            return false;

        }

        if (

            !dataFuturaValida(dados.expira_em) ||

            !dataFuturaValida(dados.token_expira_em) ||

            !validarUrlPagamento(dados.checkout_url)

        ) {

            return false;

        }

        /*
         * A sessao de acompanhamento nao deve
         * expirar antes da autorizacao de pagamento.
         */

        if (

            Date.parse(dados.token_expira_em) <

            Date.parse(dados.expira_em)

        ) {

            return false;

        }

        /*
         * Conferencia comercial complementar.
         *
         * O servidor continua sendo a autoridade
         * sobre valores e condicoes financeiras.
         */

        const total = calcularTotais();

        if (

            total.exigirAnalisePrevia ||

            total.pagamentoEstimado <= 0 ||

            dados.valor_autorizado_centavos !==

                total.pagamentoEstimado ||

            resposta.valor_avulso_centavos !==

                total.avulso ||

            total.mensal > 0

        ) {

            return false;

        }

        return true;

    }

    /* ==================================================
       43. ARMAZENAMENTO DA SESSAO FINANCEIRA

       Utiliza exclusivamente sessionStorage.

       Nao armazenar:
       - Chaves privadas.
       - Credenciais administrativas.
       - Dados pessoais do formulario.
       - Token financeiro em localStorage.
       - Token financeiro na URL.
       ================================================== */

    function salvarSessaoPagamento(dados) {

        if (

            typeof CHAVE_PAGAMENTO !== "string" ||

            !CHAVE_PAGAMENTO ||

            !uuidValido(dados.pagamento_id) ||

            typeof dados.token !== "string" ||

            !/^[a-f0-9]{64}$/.test(dados.token) ||

            !dataFuturaValida(dados.token_expira_em)

        ) {

            return false;

        }

        const sessao = {

            ambiente: AMBIENTE,

            pagamento_id:

                dados.pagamento_id.toLowerCase(),

            token: dados.token,

            expira_em: dados.token_expira_em

        };

        try {

            const conteudo = JSON.stringify(sessao);

            sessionStorage.setItem(

                CHAVE_PAGAMENTO,

                conteudo

            );

            return (

                sessionStorage.getItem(

                    CHAVE_PAGAMENTO

                ) === conteudo

            );

        } catch {

            return false;

        }

    }

    /* ==================================================
       44. RECUPERACAO DA SESSAO FINANCEIRA
       ================================================== */

    function recuperarSessaoPagamento() {

        if (

            typeof CHAVE_PAGAMENTO !== "string" ||

            !CHAVE_PAGAMENTO

        ) {

            return null;

        }

        try {

            const bruto = sessionStorage.getItem(

                CHAVE_PAGAMENTO

            );

            if (

                !bruto ||

                bruto.length > 4096

            ) {

                return null;

            }

            const sessao = JSON.parse(bruto);

            if (

                !sessao ||

                typeof sessao !== "object" ||

                Array.isArray(sessao) ||

                sessao.ambiente !== AMBIENTE ||

                !uuidValido(sessao.pagamento_id) ||

                typeof sessao.token !== "string" ||

                !/^[a-f0-9]{64}$/.test(sessao.token) ||

                !dataFuturaValida(sessao.expira_em)

            ) {

                return null;

            }

            return {

                ambiente: sessao.ambiente,

                pagamento_id:

                    sessao.pagamento_id.toLowerCase(),

                token: sessao.token,

                expira_em: sessao.expira_em

            };

        } catch {

            return null;

        }

    }

    /* ==================================================
       45. CONFERENCIA DA SESSAO DO PEDIDO ATUAL

       Nao utilizar uma sessao financeira de outro
       pedido apenas porque ela existe no navegador.
       ================================================== */

    function sessaoPagamentoAtualValida() {

        if (

            !concluido ||

            !protocolo ||

            !autorizacaoFinanceira

        ) {

            return false;

        }

        const sessao = recuperarSessaoPagamento();

        return Boolean(

            sessao &&

            sessao.ambiente === AMBIENTE &&

            sessao.pagamento_id ===

                autorizacaoFinanceira.pagamento_id &&

            autorizacaoFinanceira.protocolo ===

                protocolo

        );

    }

    /* ==================================================
       46. CONTROLE DA EXPIRACAO FINANCEIRA
       ================================================== */

    let temporizadorAutorizacao = null;

    function cancelarTemporizadorAutorizacao() {

        clearTimeout(temporizadorAutorizacao);

        temporizadorAutorizacao = null;

    }

    function autorizacaoPagamentoValida() {

        if (

            !ambienteValido ||

            !concluido ||

            !protocolo ||

            !pixDisponivel() ||

            !autorizacaoFinanceira ||

            autorizacaoFinanceira.ambiente !== AMBIENTE ||

            autorizacaoFinanceira.protocolo !== protocolo ||

            autorizacaoFinanceira.expiraEm <= Date.now() ||

            !validarUrlPagamento(

                autorizacaoFinanceira.url

            ) ||

            !sessaoPagamentoAtualValida()

        ) {

            return false;

        }

        const total = calcularTotais();

        return (

            total.pagamentoAutorizado === true &&

            total.pagamentoLiberado > 0 &&

            total.pagamentoLiberado ===

                autorizacaoFinanceira.valor

        );

    }

    function atualizarControlesFinanceiros() {

        const podePagar =

            autorizacaoPagamentoValida();

        const podeAcompanhar =

            CONFIG?.pagamento?.consultaPublicaHabilitada === true &&

            sessaoPagamentoAtualValida();

        definirVisibilidade(

            "btn-ir-pagamento",

            podePagar

        );

        definirBloqueio(

            "btn-ir-pagamento",

            !podePagar || redirecionandoPagamento

        );

        definirVisibilidade(

            "btn-acompanhar-pagamento",

            podeAcompanhar

        );

        definirBloqueio(

            "btn-acompanhar-pagamento",

            !podeAcompanhar

        );

        if (podePagar) {

            definirTexto(

                "btn-ir-pagamento",

                redirecionandoPagamento

                    ? "Abrindo pagamento..."

                    : "Pagar via Pix"

            );

        }

        if (autorizacaoFinanceira && !podePagar) {

            const expirou =

                autorizacaoFinanceira.expiraEm <= Date.now();

            definirTexto(

                "confirmacao-financeiro",

                expirou

                    ? "A autorização de pagamento expirou. Consulte o atendimento para atualizar a cobrança."

                    : "Consulte a situação financeira antes de realizar um novo pagamento."

            );

        }

        renderizarLateral();

    }

    function agendarExpiracaoAutorizacao() {

        cancelarTemporizadorAutorizacao();

        if (!autorizacaoFinanceira) {

            return;

        }

        const restante =

            autorizacaoFinanceira.expiraEm - Date.now();

        if (restante <= 0) {

            atualizarControlesFinanceiros();

            return;

        }

        /*
         * Limita o intervalo para evitar estouro
         * do temporizador do navegador.
         */

        temporizadorAutorizacao = setTimeout(

            () => {

                atualizarControlesFinanceiros();

                if (

                    autorizacaoFinanceira &&

                    autorizacaoFinanceira.expiraEm > Date.now()

                ) {

                    agendarExpiracaoAutorizacao();

                }

            },

            Math.min(

                restante + 100,

                2147483647

            )

        );

    }

    /* ==================================================
       47. LIMPAR AUTORIZACAO FINANCEIRA

       Nao apagar automaticamente a sessao de
       acompanhamento de outro pedido.
       ================================================== */

    function limparAutorizacaoFinanceira() {

        cancelarTemporizadorAutorizacao();

        autorizacaoFinanceira = null;

        redirecionandoPagamento = false;

        definirVisibilidade(

            "btn-ir-pagamento",

            false

        );

        definirBloqueio(

            "btn-ir-pagamento",

            true

        );

        definirVisibilidade(

            "btn-acompanhar-pagamento",

            false

        );

        definirBloqueio(

            "btn-acompanhar-pagamento",

            true

        );

        definirTexto(

            "total-pagavel",

            moeda(0)

        );

    }

    /* ==================================================
       48. APLICAR AUTORIZACAO FINANCEIRA

       A confirmacao do pedido nao depende
       da liberacao do pagamento.

       Se houver divergencia financeira, manter
       o protocolo e impedir a cobranca.
       ================================================== */

    function aplicarAutorizacaoFinanceira(resposta) {

        limparAutorizacaoFinanceira();

        if (

            !concluido ||

            !protocolo ||

            !resposta ||

            resposta.pagamento_autorizado !== true

        ) {

            return false;

        }

        const dados =

            resposta.autorizacao_financeira;

        if (!pixDisponivel()) {

            definirTexto(

                "confirmacao-financeiro",

                "Entre em contato com a Casa Contábil para confirmar as condições de pagamento."

            );

            return false;

        }

        if (

            !validarAutorizacaoFinanceira(

                dados,

                resposta

            )

        ) {

            definirTexto(

                "confirmacao-financeiro",

                "As condições financeiras precisam ser conferidas antes da cobrança."

            );

            definirTexto(

                "confirmacao-feedback",

                "Sua solicitação está registrada. Informe seu protocolo ao escritório para continuar."

            );

            return false;

        }

        if (!salvarSessaoPagamento(dados)) {

            definirTexto(

                "confirmacao-financeiro",

                "Não foi possível preparar o acompanhamento financeiro."

            );

            definirTexto(

                "confirmacao-feedback",

                "Guarde seu protocolo e entre em contato com a Casa Contábil."

            );

            return false;

        }

        autorizacaoFinanceira = Object.freeze({

            ambiente: AMBIENTE,

            pagamento_id:

                dados.pagamento_id.toLowerCase(),

            protocolo: dados.protocolo,

            valor: dados.valor_autorizado_centavos,

            metodo: "pix",

            provedor: "mercadopago",

            url: dados.checkout_url,

            expiraEm: Date.parse(dados.expira_em)

        });

        if (!autorizacaoPagamentoValida()) {

            limparAutorizacaoFinanceira();

            definirTexto(

                "confirmacao-financeiro",

                "A autorização financeira precisa ser revisada."

            );

            return false;

        }

        definirTexto(

            "confirmacao-status",

            "Aguardando pagamento"

        );

        definirTexto(

            "confirmacao-financeiro",

            "Pagamento via Pix autorizado: " +

            moeda(autorizacaoFinanceira.valor)

        );

        definirTexto(

            "confirmacao-feedback",

            "Confira o valor e prossiga para o ambiente seguro do Mercado Pago."

        );

        definirTexto(

            "valor-pagamento",

            moeda(autorizacaoFinanceira.valor)

        );

        definirTexto(

            "total-pagavel",

            moeda(autorizacaoFinanceira.valor)

        );

        definirTexto(

            "metodo-pagamento-selecionado",

            "Pix — Mercado Pago"

        );

        definirTexto(

            "status-autorizacao-financeira",

            "Pagamento autorizado"

        );

        atualizarControlesFinanceiros();

        agendarExpiracaoAutorizacao();

        return true;

    }

    /* ==================================================
       49. REDIRECIONAMENTO PARA O MERCADO PAGO

       Nao confirmar pagamento pelo clique.
       Nao confirmar pagamento pelo retorno da URL.
       A confirmacao depende do servidor.
       ================================================== */

    function realizarPagamento(evento) {

        evento?.preventDefault();

        if (redirecionandoPagamento) {

            return;

        }

        limparErro();

        if (!autorizacaoPagamentoValida()) {

            atualizarControlesFinanceiros();

            mostrarErro(

                "Confira sua cobrança",

                "A autorização financeira precisa ser atualizada antes de continuar. Utilize seu protocolo para solicitar atendimento."

            );

            return;

        }

        redirecionandoPagamento = true;

        definirBloqueio(

            "btn-ir-pagamento",

            true

        );

        definirTexto(

            "btn-ir-pagamento",

            "Abrindo pagamento..."

        );

        atualizarStatus(

            "Redirecionando para o Mercado Pago."

        );

        try {

            window.location.assign(

                autorizacaoFinanceira.url

            );

        } catch {

            redirecionandoPagamento = false;

            atualizarControlesFinanceiros();

            mostrarErro(

                "Não foi possível abrir o pagamento",

                "Tente novamente ou consulte o acompanhamento financeiro."

            );

        }

    }

    /* ==================================================
       50. VALIDAR PAGINAS INTERNAS

       Restringe a navegacao a arquivos do
       mesmo site e ambiente.
       ================================================== */

    function obterPaginaInterna(

        endereco,

        arquivo

    ) {

        if (

            typeof endereco !== "string" ||

            !endereco.trim() ||

            typeof arquivo !== "string" ||

            !/^[a-z0-9-]+\.html$/.test(arquivo)

        ) {

            return null;

        }

        try {

            const esperado = new URL(

                arquivo,

                window.location.href

            );

            const url = new URL(

                endereco,

                window.location.href

            );

            if (

                url.protocol !== "https:" ||

                url.origin !== location.origin ||

                url.pathname !== esperado.pathname ||

                url.username ||

                url.password ||

                url.search ||

                url.hash

            ) {

                return null;

            }

            return url.href;

        } catch {

            return null;

        }

    }

    /* ==================================================
       51. ACOMPANHAMENTO FINANCEIRO

       O pagamento.js consultara o servidor
       utilizando a sessao financeira.

       Nenhum token sera incluido na URL.
       ================================================== */

    function acompanharPagamento(evento) {

        evento?.preventDefault();

        limparErro();

        if (

            CONFIG?.pagamento?.consultaPublicaHabilitada !== true ||

            !sessaoPagamentoAtualValida()

        ) {

            mostrarErro(

                "Acompanhamento financeiro",

                "Não foi possível recuperar sua sessão. Informe seu protocolo à Casa Contábil."

            );

            atualizarControlesFinanceiros();

            return;

        }

        const destino = obterPaginaInterna(

            CONFIG?.paginas?.pagamento ||

                "pagamento.html",

            "pagamento.html"

        );

        if (!destino) {

            mostrarErro(

                "Acompanhamento indisponível",

                "Utilize os canais oficiais de atendimento para consultar sua solicitação."

            );

            return;

        }

        try {

            window.location.assign(destino);

        } catch {

            mostrarErro(

                "Não foi possível abrir o acompanhamento",

                "Entre em contato com a Casa Contábil utilizando seu protocolo."

            );

        }

    }

    /* ==================================================
       52. CANAL DE CANCELAMENTO

       O cliente pode solicitar atendimento
       independentemente de possuir sessao
       financeira ativa.

       A solicitacao via WhatsApp nao representa
       estorno concluido.
       ================================================== */

    function configurarCancelamentoConfirmacao() {

        const link = $(

            "link-cancelamento-confirmacao"

        );

        if (!link) {

            return;

        }

        const habilitado =

            CONFIG?.cancelamento?.habilitado === true;

        link.hidden = !habilitado;

        if (!habilitado) {

            link.removeAttribute("href");

            return;

        }

        const numero = normalizarWhatsApp(

            String(WHATSAPP)

        );

        if (!numero) {

            link.hidden = true;

            link.removeAttribute("href");

            return;

        }

        const linhas = [

            "Olá! Gostaria de solicitar orientações sobre cancelamento de uma contratação na Casa Contábil."

        ];

        if (protocolo) {

            linhas.push(

                "",

                "Protocolo: " + protocolo

            );

        }

        linhas.push(

            "",

            "Solicito o registro e a confirmação do recebimento deste atendimento."

        );

        link.href =

            "https://wa.me/" +

            numero +

            "?text=" +

            encodeURIComponent(

                linhas.join("\n")

            );

        link.target = "_blank";

        link.rel = "noopener noreferrer";

        link.hidden = false;

    }

    /* ==================================================
       53. CONFIRMACAO DA SOLICITACAO

       Registro confirmado nao significa:
       - Pagamento confirmado.
       - Servico executado.
       - Documento recebido.
       - Estorno realizado.
       ================================================== */

    function apresentarConfirmacao(dados) {

        concluido = true;

        resultadoIncerto = false;

        protocolo = dados.protocolo;

        removerCaptcha();

        limparErro();

        limparAutorizacaoFinanceira();

        const total = calcularTotais();

        definirTexto(

            "confirmacao-titulo",

            "Solicitação registrada!"

        );

        definirTexto(

            "confirmacao-protocolo",

            protocolo

        );

        let mensagem;

        if (dados.pedido_existente) {

            mensagem =

                "Localizamos sua solicitação já registrada. Nenhum pedido duplicado foi criado.";

        } else if (total.exigirAnalisePrevia) {

            mensagem =

                "Sua solicitação foi recebida pela Casa Contábil. Nossa equipe confirmará o escopo, os valores e as condições de atendimento.";

        } else {

            mensagem =

                "Sua solicitação foi registrada pela Casa Contábil. Guarde seu protocolo para acompanhar as próximas etapas.";

        }

        definirTexto(

            "confirmacao-mensagem",

            mensagem

        );

        definirTexto(

            "confirmacao-status",

            total.exigirAnalisePrevia

                ? "Aguardando análise profissional"

                : "Solicitação recebida"

        );

        definirTexto(

            "confirmacao-financeiro",

            total.exigirAnalisePrevia

                ? "Condições comerciais em análise"

                : total.pagamentoEstimado > 0

                    ? "Aguardando validação das condições de pagamento"

                    : "Nenhum valor autorizado para cobrança"

        );

        definirTexto(

            "confirmacao-feedback",

            "Guarde seu protocolo para acompanhar o atendimento."

        );

        const feedback = $(

            "confirmacao-feedback"

        );

        if (feedback) {

            feedback.dataset.status = "info";

        }

        /*
         * Exibe valores devolvidos pelo servidor
         * nos elementos complementares do HTML.
         */

        definirTexto(

            "confirmacao-valor-avulso",

            dados.valor_avulso_centavos === null

                ? "A confirmar"

                : moeda(dados.valor_avulso_centavos)

        );

        definirTexto(

            "confirmacao-valor-mensal",

            dados.valor_mensal_base_centavos === null

                ? "A confirmar"

                : moeda(

                    dados.valor_mensal_base_centavos

                )

        );

        definirBloqueio(

            "btn-copiar-protocolo",

            false

        );

        for (const id of [

            "btn-confirmar",

            "btn-revisar",

            "btn-pagamento",

            "btn-voltar-revisao",

            "btn-voltar-cadastro",

            "btn-renovar-captcha"

        ]) {

            definirBloqueio(id, true);

        }

        /*
         * O registro e a autorizacao financeira
         * sao tratados de maneira independente.
         */

        let pagamentoLiberado = false;

        if (dados.pagamento_autorizado === true) {

            pagamentoLiberado =

                aplicarAutorizacaoFinanceira(dados);

        }

        configurarWhatsApp();

        configurarCancelamentoConfirmacao();

        apresentarPoliticaCancelamento();

        limparCarrinhoConfirmado();

        limparDadosPessoais();

        renderizarLateral();

        mostrarEtapa("confirmacao");

        if (pagamentoLiberado) {

            atualizarStatus(

                "Solicitação registrada. Confira a autorização de pagamento via Pix.",

                "sucesso"

            );

        } else {

            atualizarStatus(

                "Solicitação registrada com sucesso.",

                "sucesso"

            );

        }

        atualizarControlesFinanceiros();

    }

    /* ==================================================
       54. COPIAR PROTOCOLO
       ================================================== */

    async function copiarProtocolo(evento) {

        evento?.preventDefault();

        if (

            !concluido ||

            typeof protocolo !== "string" ||

            !/^CC-\d{8}-[A-F0-9]{32}$/.test(protocolo)

        ) {

            return;

        }

        const feedback = $(

            "confirmacao-feedback"

        );

        try {

            if (

                typeof navigator.clipboard?.writeText !==

                "function"

            ) {

                throw new Error(

                    "CLIPBOARD_INDISPONIVEL"

                );

            }

            await navigator.clipboard.writeText(

                protocolo

            );

            definirTexto(

                "confirmacao-feedback",

                "Protocolo copiado com sucesso."

            );

            if (feedback) {

                feedback.dataset.status = "sucesso";

            }

        } catch {

            definirTexto(

                "confirmacao-feedback",

                "Selecione e copie manualmente o protocolo exibido."

            );

            if (feedback) {

                feedback.dataset.status = "aviso";

            }

        }

    }

    /* ==================================================
       55. VALIDACAO DOS ENDPOINTS

       Os endpoints devem pertencer ao projeto
       Supabase configurado.

       Nenhuma credencial privada e utilizada.
       ================================================== */

    function validarEndpoint(

        endereco,

        funcao

    ) {

        if (

            typeof endereco !== "string" ||

            !endereco ||

            typeof CONFIG?.supabaseUrl !== "string" ||

            typeof funcao !== "string" ||

            !/^[a-z0-9-]+$/.test(funcao)

        ) {

            return false;

        }

        try {

            const base = new URL(

                CONFIG.supabaseUrl

            );

            const url = new URL(endereco);

            if (

                base.protocol !== "https:" ||

                !base.hostname.endsWith(".supabase.co") ||

                base.username ||

                base.password ||

                base.port ||

                base.search ||

                base.hash ||

                base.pathname !== "/"

            ) {

                return false;

            }

            return (

                url.protocol === "https:" &&

                url.origin === base.origin &&

                url.pathname ===

                    "/functions/v1/" + funcao &&

                !url.username &&

                !url.password &&

                !url.port &&

                !url.search &&

                !url.hash

            );

        } catch {

            return false;

        }

    }

    /* ==================================================
       56. VALIDACAO DA INTERFACE HTML

       Preserva os identificadores obrigatorios
       utilizados pelo checkout original.

       Os novos elementos financeiros complementares
       permanecem opcionais nesta versao.
       ================================================== */

    function validarInterface() {

        const obrigatorios = [

            "checkout-status",

            "checkout-erro",

            "checkout-erro-titulo",

            "checkout-erro-descricao",

            "checkout-carregamento",

            "checkout-carregamento-texto",

            "etapa-carrinho-vazio",

            "etapa-cadastro",

            "etapa-revisao",

            "etapa-pagamento",

            "etapa-confirmacao",

            "progresso-cadastro",

            "progresso-revisao",

            "progresso-pagamento",

            "progresso-confirmacao",

            "form-checkout",

            "perfil",

            "nome",

            "email",

            "whatsapp",

            "cidade_uf",

            "dados-empresa",

            "razao_social",

            "cnpj",

            "observacoes",

            "btn-revisar",

            "resumo-cliente",

            "resumo-servicos",

            "resumo-financeiro",

            "resumo-documentos",

            "aceite-termos",

            "btn-voltar-cadastro",

            "btn-pagamento",

            "valor-pagamento",

            "mensagem-pagamento",

            "metodos-pagamento",

            "aviso-analise-previa",

            "btn-voltar-revisao",

            "btn-confirmar",

            "confirmacao-titulo",

            "confirmacao-mensagem",

            "confirmacao-protocolo",

            "confirmacao-status",

            "confirmacao-financeiro",

            "confirmacao-feedback",

            "btn-copiar-protocolo",

            "btn-ir-pagamento",

            "btn-acompanhar-pagamento",

            "checkout-itens",

            "total-avulso",

            "total-diagnostico",

            "total-sob-analise",

            "total-mensal",

            "total-pagavel",

            "link-whatsapp",

            "link-whatsapp-confirmacao",

            "area-turnstile",

            "turnstile-widget",

            "turnstile-status",

            "btn-renovar-captcha"

        ];

        const ausentes = obrigatorios.filter(

            id => !$(id)

        );

        if (ausentes.length) {

            console.error(

                "Casa Contábil: elementos obrigatórios ausentes.",

                ausentes

            );

            definirTexto(

                "checkout-status",

                "Não foi possível carregar a interface de contratação. Atualize a página."

            );

            return false;

        }

        const formulario = $("form-checkout");

        if (

            formulario.tagName !== "FORM" ||

            typeof formulario.reportValidity !== "function" ||

            $("aceite-termos").type !== "checkbox"

        ) {

            console.error(

                "Casa Contábil: estrutura do formulário inválida."

            );

            return false;

        }

        /*
         * Identificadores duplicados podem provocar
         * comportamentos incorretos nos formularios.
         */

        const identificadores = new Set();

        for (const el of document.querySelectorAll("[id]")) {

            if (identificadores.has(el.id)) {

                if (obrigatorios.includes(el.id)) {

                    console.error(

                        "Casa Contábil: identificador duplicado.",

                        el.id

                    );

                    return false;

                }

            }

            identificadores.add(el.id);

        }

        return true;

    }

    /* ==================================================
       57. VALIDACAO DA CONFIGURACAO TURNSTILE
       ================================================== */

    function validarConfiguracaoCaptcha() {

        const captcha = CONFIG?.turnstile;

        if (

            !captcha ||

            captcha.habilitado !== true ||

            captcha.validarNoServidor !== true ||

            captcha.action !== "checkout_registro" ||

            captcha.hostname !== location.hostname ||

            typeof captcha.siteKey !== "string" ||

            captcha.siteKey.length < 10 ||

            captcha.scriptUrl !==

                "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

        ) {

            return false;

        }

        if (

            !Number.isSafeInteger(

                captcha.validadeTokenMs

            ) ||

            captcha.validadeTokenMs < 1000 ||

            captcha.validadeTokenMs > 300000 ||

            !Number.isSafeInteger(

                captcha.timeoutCarregamentoMs

            ) ||

            captcha.timeoutCarregamentoMs < 1000 ||

            captcha.timeoutCarregamentoMs > 60000

        ) {

            return false;

        }

        return true;

    }

    /* ==================================================
       58. VALIDACAO DO AMBIENTE

       Substitui o bloqueio fixo de homologacao.

       Permite configuracoes de teste e producao,
       respeitando as autorizacoes operacionais.

       O servidor tambem devera validar o ambiente.
       ================================================== */

    function validarAmbiente() {

        if (

            !CONFIG ||

            typeof CONFIG !== "object" ||

            !["teste", "producao"].includes(AMBIENTE) ||

            location.protocol !== "https:" ||

            !window.isSecureContext ||

            typeof window.crypto?.randomUUID !==

                "function"

        ) {

            return false;

        }

        if (

            CONFIG.versao !== "2.4.0" ||

            CONFIG.checkout?.versaoApi !== "2.0.0" ||

            CONFIG.checkout?.registroHabilitado !== true ||

            CONFIG.checkout?.exigirCaptcha !== true ||

            typeof CONFIG.checkout?.versaoTermos !== "string" ||

            !CONFIG.checkout.versaoTermos.trim()

        ) {

            return false;

        }

        if (

            CONFIG.checkout.ambiente !== undefined &&

            CONFIG.checkout.ambiente !== AMBIENTE

        ) {

            return false;

        }

        if (

            CONFIG.pagamento?.ambiente !== undefined &&

            CONFIG.pagamento.ambiente !== AMBIENTE

        ) {

            return false;

        }

        if (AMBIENTE === "teste") {

            if (

                CONFIG.homologacao !== true ||

                CONFIG.producao !== false ||

                CONFIG.pagamento?.producaoHabilitada === true ||

                CONFIG.seguranca?.permitirPagamentoReal === true

            ) {

                return false;

            }

        } else {

            if (

                CONFIG.homologacao !== false ||

                CONFIG.producao !== true

            ) {

                return false;

            }

            if (

                CONFIG.pagamento?.habilitado === true &&

                (

                    CONFIG.pagamento.producaoHabilitada !== true ||

                    CONFIG.seguranca?.permitirPagamentoReal !== true

                )

            ) {

                return false;

            }

        }

        /*
         * Confere se a pagina pertence ao endereco
         * configurado para o ambiente.
         */

        try {

            if (

                typeof CONFIG.siteUrl !== "string" ||

                !CONFIG.siteUrl.trim()

            ) {

                return false;

            }

            const site = new URL(CONFIG.siteUrl);

            if (

                site.protocol !== "https:" ||

                site.origin !== location.origin ||

                site.username ||

                site.password ||

                site.search ||

                site.hash

            ) {

                return false;

            }

            const base = site.href.endsWith("/")

                ? site.href

                : site.href + "/";

            const esperado = new URL(

                "checkout.html",

                base

            );

            if (

                esperado.pathname !== location.pathname

            ) {

                return false;

            }

            if (

                CONFIG.paginas?.checkout !== undefined &&

                !obterPaginaInterna(

                    CONFIG.paginas.checkout,

                    "checkout.html"

                )

            ) {

                return false;

            }

        } catch {

            return false;

        }

        /*
         * Confere as chaves de armazenamento.
         */

        if (

            typeof CHAVE_CARRINHO !== "string" ||

            !CHAVE_CARRINHO ||

            typeof CHAVE_PAGAMENTO !== "string" ||

            !CHAVE_PAGAMENTO ||

            CHAVE_CARRINHO === CHAVE_PAGAMENTO

        ) {

            return false;

        }

        if (

            CHAVE_METADADOS &&

            (

                CHAVE_METADADOS === CHAVE_CARRINHO ||

                CHAVE_METADADOS === CHAVE_PAGAMENTO

            )

        ) {

            return false;

        }

        if (

            !Number.isSafeInteger(LIMITE_SERVICOS) ||

            LIMITE_SERVICOS < 1 ||

            LIMITE_SERVICOS > 28 ||

            !Number.isSafeInteger(

                CONFIG.checkout.timeoutRequisicaoMs

            ) ||

            CONFIG.checkout.timeoutRequisicaoMs < 1000 ||

            CONFIG.checkout.timeoutRequisicaoMs > 60000

        ) {

            return false;

        }

        if (

            !validarEndpoint(

                CONFIG.endpoints?.solicitacao,

                "smart-responder"

            )

        ) {

            return false;

        }

        if (

            CONFIG.pagamento?.consultaPublicaHabilitada === true &&

            !validarEndpoint(

                CONFIG.endpoints?.consultarPagamento,

                "smooth-api"

            )

        ) {

            return false;

        }

        /*
         * Cobrancas automaticas somente podem
         * existir com a operacao financeira habilitada.
         */

        if (

            CONFIG.checkout.permitirCobrancaAutomatica === true &&

            CONFIG.pagamento?.habilitado !== true

        ) {

            return false;

        }

        return validarConfiguracaoCaptcha();

    }

    /* ==================================================
       59. IDENTIFICACAO DO AMBIENTE

       Nao apresentar mensagens fixas sobre
       pagamentos reais desativados.

       Manter identificacao de homologacao para
       evitar confusao com uma operacao comercial.
       ================================================== */

    function apresentarAmbiente() {

        const aviso = $("aviso-ambiente");

        if (!aviso) {

            return;

        }

        aviso.dataset.ambiente = AMBIENTE;

        if (AMBIENTE === "teste") {

            aviso.hidden = false;

            definirTexto(

                "aviso-ambiente-titulo",

                "Ambiente de homologação"

            );

            definirTexto(

                "aviso-ambiente-descricao",

                "Ambiente destinado à validação dos processos de contratação."

            );

        } else {

            aviso.hidden = true;

        }

        document.body.dataset.ambiente =

            AMBIENTE;

    }

    /* ==================================================
       60. ATUALIZACAO APOS ALTERACAO DO CARRINHO
       ================================================== */

    function tratarAlteracaoCarrinho() {

        if (

            !inicializado ||

            !ambienteValido ||

            enviando ||

            concluido ||

            resultadoIncerto

        ) {

            return;

        }

        conferirCarrinhoAtual();

    }

    /* ==================================================
       61. RESTAURACAO DA PAGINA

       Atualiza o estado apos retorno pelo navegador
       ou restauracao da pagina pelo cache.
       ================================================== */

    function restaurarPagina(evento) {

        if (

            !inicializado ||

            !ambienteValido ||

            enviando

        ) {

            return;

        }

        if (concluido) {

            redirecionandoPagamento = false;

            atualizarControlesFinanceiros();

            agendarExpiracaoAutorizacao();

            return;

        }

        if (!evento.persisted) {

            return;

        }

        if (!resultadoIncerto) {

            conferirCarrinhoAtual();

        }

        if (etapaAtual === "pagamento") {

            prepararCaptcha();

        }

    }

    /* ==================================================
       62. CONFIGURACAO DOS EVENTOS
       ================================================== */

    function configurarEventos() {

        $("form-checkout").addEventListener(

            "submit",

            revisar

        );

        $("perfil").addEventListener(

            "change",

            atualizarPerfil

        );

        $("aceite-termos").addEventListener(

            "change",

            atualizarAceite

        );

        $("btn-voltar-cadastro").addEventListener(

            "click",

            voltarCadastro

        );

        $("btn-pagamento").addEventListener(

            "click",

            abrirPagamento

        );

        $("btn-voltar-revisao").addEventListener(

            "click",

            voltarRevisao

        );

        $("btn-confirmar").addEventListener(

            "click",

            registrarSolicitacao

        );

        $("btn-renovar-captcha").addEventListener(

            "click",

            prepararCaptcha

        );

        $("btn-copiar-protocolo").addEventListener(

            "click",

            copiarProtocolo

        );

        /*
         * SUBSTITUICAO DO BLOQUEIO FINANCEIRO FIXO.
         *
         * O botao passa a utilizar a autorizacao
         * financeira validada.
         */

        $("btn-ir-pagamento").addEventListener(

            "click",

            realizarPagamento

        );

        $("btn-acompanhar-pagamento").addEventListener(

            "click",

            acompanharPagamento

        );

        /*
         * Alteracoes cadastrais invalidam a revisao
         * e exigem novo aceite dos termos.
         */

        $("form-checkout").addEventListener(

            "input",

            evento => {

                if (

                    enviando ||

                    concluido ||

                    resultadoIncerto

                ) {

                    return;

                }

                const campo = evento.target;

                if (

                    typeof campo.setCustomValidity ===

                    "function"

                ) {

                    campo.setCustomValidity("");

                    campo.removeAttribute(

                        "aria-invalid"

                    );

                }

                dadosCliente = null;

                chaveIdempotencia = null;

                assinaturaSolicitacao = null;

                solicitacaoPendente = null;

                $("aceite-termos").checked = false;

                definirBloqueio(

                    "btn-pagamento",

                    true

                );

                definirBloqueio(

                    "btn-confirmar",

                    true

                );

                limparErro();

                if (etapaAtual !== "cadastro") {

                    voltarCadastro();

                }

            }

        );

        $("whatsapp").addEventListener(

            "blur",

            () => {

                $("whatsapp").value =

                    formatarWhatsApp(

                        $("whatsapp").value

                    );

            }

        );

        $("cnpj").addEventListener(

            "blur",

            () => {

                $("cnpj").value =

                    formatarCNPJ(

                        $("cnpj").value

                    );

            }

        );

        /*
         * Alteracoes realizadas em outra aba.
         */

        window.addEventListener(

            "storage",

            evento => {

                if (

                    evento.key === CHAVE_CARRINHO ||

                    evento.key === CHAVE_METADADOS ||

                    evento.key === null

                ) {

                    tratarAlteracaoCarrinho();

                }

                if (

                    concluido &&

                    evento.key === CHAVE_PAGAMENTO

                ) {

                    atualizarControlesFinanceiros();

                }

            }

        );

        /*
         * Integracao com atendimento.js e header.js.
         */

        document.addEventListener(

            "cc:carrinho-atualizado",

            tratarAlteracaoCarrinho

        );

        window.addEventListener(

            "pageshow",

            restaurarPagina

        );

        /*
         * Atualiza autorizacoes expiradas enquanto
         * a pagina permaneceu em segundo plano.
         */

        document.addEventListener(

            "visibilitychange",

            () => {

                if (

                    document.visibilityState !== "visible" ||

                    !ambienteValido

                ) {

                    return;

                }

                if (concluido) {

                    atualizarControlesFinanceiros();

                    return;

                }

                if (enviando) {

                    return;

                }

                if (!resultadoIncerto) {

                    conferirCarrinhoAtual();

                }

                if (etapaAtual === "pagamento") {

                    if (

                        tokenCaptcha &&

                        !tokenValido()

                    ) {

                        expirarCaptcha();

                    }

                    atualizarBotaoConfirmar();

                }

            }

        );

        /*
         * Evita abandono involuntario de uma
         * solicitacao ainda sem confirmacao.
         */

        window.addEventListener(

            "beforeunload",

            evento => {

                if (enviando || resultadoIncerto) {

                    evento.preventDefault();

                    evento.returnValue = "";

                }

            }

        );

    }

    /* ==================================================
       63. BLOQUEIO INICIAL DA INTERFACE

       Impede interacoes antes da validacao
       da configuracao e dos elementos HTML.
       ================================================== */

    function bloquearInicializacao() {

        for (const id of [

            "btn-revisar",

            "btn-pagamento",

            "btn-confirmar",

            "btn-copiar-protocolo",

            "btn-ir-pagamento",

            "btn-acompanhar-pagamento",

            "btn-renovar-captcha"

        ]) {

            definirBloqueio(id, true);

        }

        definirVisibilidade(

            "btn-ir-pagamento",

            false

        );

        definirVisibilidade(

            "btn-acompanhar-pagamento",

            false

        );

        definirVisibilidade(

            "btn-renovar-captcha",

            false

        );

        definirVisibilidade(

            "metodos-pagamento",

            false

        );

        definirBloqueio(

            "metodos-pagamento",

            true

        );

    }

    /* ==================================================
       64. INICIALIZACAO DO CHECKOUT
       ================================================== */

    function iniciar() {

        if (inicializado) {

            return;

        }

        inicializado = true;

        /*
         * Impede envio convencional do formulario
         * mesmo se a configuracao falhar.
         */

        const formulario = $("form-checkout");

        if (formulario) {

            formulario.addEventListener(

                "submit",

                evento => evento.preventDefault()

            );

        }

        bloquearInicializacao();

        if (!validarInterface()) {

            mostrarErro(

                "Interface indisponível",

                "Não foi possível carregar todos os componentes da contratação. Atualize a página ou entre em contato com a Casa Contábil."

            );

            return;

        }

        $("aceite-termos").checked = false;

        limparErro();

        carregamento(false);

        ambienteValido = validarAmbiente();

        if (!ambienteValido) {

            mostrarErro(

                "Não foi possível iniciar a contratação",

                "A configuração do atendimento precisa ser conferida. Utilize os canais oficiais da Casa Contábil."

            );

            atualizarStatus(

                "Não foi possível validar a configuração do checkout.",

                "erro"

            );

            configurarWhatsApp();

            return;

        }

        apresentarAmbiente();

        configurarEventos();

        atualizarPerfil();

        apresentarPoliticaCancelamento();

        definirBloqueio(

            "btn-renovar-captcha",

            false

        );

        try {

            itens = carregarCarrinho();

            assinaturaCarrinho =

                identificarCarrinho(itens);

            carrinhoValido = true;

        } catch {

            apresentarCarrinhoInvalido();

            return;

        }

        renderizarLateral();

        configurarWhatsApp();

        if (!itens.length) {

            apresentarCarrinhoVazio();

            return;

        }

        mostrarEtapa(

            "cadastro",

            false

        );

        atualizarBotaoRevisao();

        atualizarStatus(

            itens.length +

            (

                itens.length === 1

                    ? " serviço selecionado."

                    : " serviços selecionados."

            ) +

            " Preencha seus dados para continuar."

        );

        console.info(

            "Casa Contábil — Checkout v" +

            VERSAO +

            " inicializado. Ambiente: " +

            AMBIENTE

        );

    }

    /* ==================================================
       65. EXECUCAO SEGURA
       ================================================== */

    function executarCheckout() {

        try {

            iniciar();

        } catch {

            ambienteValido = false;

            bloquearInicializacao();

            carregamento(false);

            mostrarErro(

                "Não foi possível carregar a contratação",

                "Atualize a página ou entre em contato com a Casa Contábil para continuar."

            );

            atualizarStatus(

                "Falha na inicialização do checkout.",

                "erro"

            );

            console.error(

                "Casa Contábil: falha na inicialização do checkout."

            );

        }

    }

    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            executarCheckout,

            {

                once: true

            }

        );

    } else {

        executarCheckout();

    }

})();

/* ======================================================
   FIM DO CHECKOUT.JS

   CASA CONTABIL
   VERSAO: 3.4.0

   COMPONENTES IMPLEMENTADOS:

   01. Configuracao centralizada.
   02. Recuperacao do carrinho.
   03. Validacao dos servicos.
   04. Calculo financeiro.
   05. Cadastro do cliente.
   06. Validacao de telefone.
   07. Validacao de CNPJ.
   08. Revisao comercial.
   09. Revisao documental.
   10. Aceite dos termos.
   11. Politica de cancelamento.
   12. Cloudflare Turnstile.
   13. Controle de expiracao.
   14. Idempotencia durante a pagina.
   15. Comunicacao com smart-responder.
   16. Tratamento de falhas de conexao.
   17. Confirmacao do registro.
   18. Validacao de autorizacao financeira.
   19. Elegibilidade para Pix.
   20. Redirecionamento para Mercado Pago.
   21. Sessao de acompanhamento financeiro.
   22. Integracao com pagamento.js.
   23. Controle de expiracao da autorizacao.
   24. Canal de cancelamento.
   25. Limpeza dos dados pessoais.
   26. Limpeza controlada do carrinho.
   27. Atualizacao do contador de servicos.
   28. Validacao da interface HTML.
   29. Configuracao de teste e producao.
   30. Inicializacao segura.

   REGRAS FINANCEIRAS:

   - O navegador nao cria cobrancas.
   - O servidor valida os valores.
   - O servidor autoriza os pagamentos.
   - O servidor confirma os pagamentos.
   - O servidor processa os estornos.
   - O cliente pode solicitar cancelamento
     pelos canais oficiais de atendimento.
   - A operacao financeira depende da
     configuracao e da integracao do servidor.

   ====================================================== */
