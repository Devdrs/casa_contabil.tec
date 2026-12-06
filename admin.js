"use strict";

/* ==========================================================
   CASA CONTABIL
   ARQUIVO: admin.js
   VERSAO: 1.1.0
   ETAPA: 11
   BLOCO: 01/03

   PAINEL ADMINISTRATIVO

   MODULOS:

   - Dashboard.
   - Solicitacoes.
   - Clientes.
   - Financeiro.
   - Pagamentos Pix.
   - Cancelamentos.
   - Estornos.
   - Controle operacional.
   - Autenticacao.
   - Controle de sessao.

   IMPORTANTE:

   Nenhuma operacao financeira deve ser autorizada
   exclusivamente pelo navegador.

   O servidor permanece responsavel pelas permissoes,
   pelos valores e pelas movimentacoes financeiras.

   ========================================================== */

(() => {

    /* ======================================================
       01. CONFIGURACAO CENTRAL
       ====================================================== */

    const CONFIG = window.CC_CONFIG || null;

    const VERSAO = "1.1.0";

    const VERSAO_API = "1.0.0";

    const LIMITE_PAGINA = 50;

    const LIMITE_PAGINAS = 10000;

    const LIMITE_PESQUISA = 200;

    const LIMITE_RESPOSTA = 1048576;

    const LIMITE_TOKEN = 16384;

    const TIMEOUT_PADRAO = 15000;

    const TIMEOUT_AUTENTICACAO = 20000;

    const TIMEOUT_ENCERRAMENTO = 5000;

    const INTERVALO_VALIDACAO_SESSAO = 60000;

    const MARGEM_EXPIRACAO = 15;

    const FUSO_HORARIO = "America/Porto_Velho";

    const BIBLIOTECA_SUPABASE =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";


    /* ======================================================
       02. ESTADO INTERNO DA APLICACAO
       ====================================================== */

    const estado = {

        configuracao: null,

        supabase: null,

        administrador: null,

        usuarioId: null,

        paginaAtual: "dashboard",

        numeroPagina: 1,

        totalRegistros: 0,

        registros: [],

        indicadores: null,

        processando: false,

        encerrando: false,

        inicializado: false,

        autorizado: false,

        requisicaoAtiva: null,

        ultimaValidacao: 0,

        ultimaAtualizacao: null,

        bloqueadoAte: 0,

        geracao: 0,

        timerSessao: null,

        assinaturaAuth: null,

        armazenamento: null,

        paginaVisivel: true,

        validandoSessao: false

    };


    /* ======================================================
       03. ELEMENTOS DA INTERFACE

       Preservar os identificadores do admin.html original.

       Os novos elementos serao opcionais ate a
       atualizacao do admin.html na etapa 12.
       ====================================================== */

    const DOM = {

        validacao: null,

        statusValidacao: null,

        aplicacao: null,

        nomeAdministrador: null,

        tituloPagina: null,

        subtituloPagina: null,

        dashboard: null,

        listagem: null,

        tituloListagem: null,

        descricaoListagem: null,

        tabelaRecentes: null,

        cabecalhoTabela: null,

        corpoTabela: null,

        totalRegistros: null,

        pesquisa: null,

        mensagem: null,

        ultimaAtualizacao: null,

        atualizar: null,

        sair: null,

        menu: null,

        alternarMenu: null,

        anterior: null,

        proxima: null,

        informacaoPagina: null,

        avisoAmbiente: null,

        statusSessao: null,

        avisoFinanceiro: null,

        paginaIndisponivel: null,

        tituloIndisponivel: null,

        descricaoIndisponivel: null,

        detalhesIndisponibilidade: null,

        avisoPesquisa: null,

        botaoVoltarDashboard: null,

        botaoVoltarLogin: null

    };


    /* ======================================================
       04. IDENTIFICADORES OBRIGATORIOS
       ====================================================== */

    const IDS_OBRIGATORIOS = Object.freeze({

        validacao: "tela-validacao",

        statusValidacao: "status-validacao",

        aplicacao: "aplicacao",

        nomeAdministrador: "nome-administrador",

        tituloPagina: "titulo-pagina",

        subtituloPagina: "subtitulo-pagina",

        dashboard: "pagina-dashboard",

        listagem: "pagina-listagem",

        tituloListagem: "titulo-listagem",

        descricaoListagem: "descricao-listagem",

        tabelaRecentes: "tabela-recentes",

        cabecalhoTabela: "cabecalho-tabela",

        corpoTabela: "corpo-tabela",

        totalRegistros: "total-registros",

        pesquisa: "pesquisa",

        mensagem: "mensagem",

        ultimaAtualizacao: "ultima-atualizacao",

        atualizar: "botao-atualizar",

        sair: "botao-sair",

        menu: "menu-lateral",

        alternarMenu: "alternar-menu",

        anterior: "pagina-anterior",

        proxima: "proxima-pagina",

        informacaoPagina: "informacao-pagina"

    });


    /* ======================================================
       05. IDENTIFICADORES COMPLEMENTARES

       Novos elementos para a etapa 12.
       ====================================================== */

    const IDS_OPCIONAIS = Object.freeze({

        avisoAmbiente: "aviso-ambiente",

        statusSessao: "status-sessao",

        avisoFinanceiro: "aviso-financeiro",

        paginaIndisponivel: "pagina-indisponivel",

        tituloIndisponivel: "titulo-indisponivel",

        descricaoIndisponivel: "descricao-indisponivel",

        detalhesIndisponibilidade:
            "detalhes-indisponibilidade",

        avisoPesquisa: "aviso-pesquisa",

        botaoVoltarDashboard: "botao-voltar-dashboard",

        botaoVoltarLogin: "botao-voltar-login"

    });


    /* ======================================================
       06. CONFIGURACAO DOS MODULOS

       Os modulos existentes utilizam as acoes
       ja implementadas na API bright-function.

       Os novos modulos permanecem informativos
       enquanto nao existir suporte no servidor.
       ====================================================== */

    const PAGINAS = Object.freeze({

        dashboard: {

            titulo: "Visão geral",

            descricao:
                "Acompanhamento gerencial do escritório",

            tipo: "dashboard",

            acao: "dashboard",

            implementado: true

        },

        solicitacoes: {

            titulo: "Solicitações",

            descricao:
                "Pedidos e serviços solicitados pelos clientes",

            tipo: "listagem",

            acao: "solicitacoes",

            implementado: true,

            colunas: [

                ["protocolo", "Protocolo"],

                ["cliente_id", "Cliente"],

                ["perfil_cliente", "Perfil"],

                ["status", "Situação"],

                ["valor_avulso_centavos", "Valor avulso"],

                [
                    "valor_mensal_base_centavos",
                    "Mensal estimado"
                ],

                ["criado_em", "Recebimento"]

            ]

        },

        clientes: {

            titulo: "Clientes",

            descricao:
                "Identificadores dos clientes registrados no sistema",

            tipo: "listagem",

            acao: "clientes",

            implementado: true,

            colunas: [

                ["id", "Código do cliente"]

            ]

        },

        financeiro: {

            titulo: "Financeiro",

            descricao:
                "Consulta e acompanhamento dos pagamentos",

            tipo: "listagem",

            acao: "financeiro",

            implementado: true,

            colunas: [

                ["id", "Código do pagamento"],

                ["solicitacao_id", "Solicitação"],

                ["status", "Situação"],

                ["valor_centavos", "Valor"],

                ["provedor", "Provedor"],

                ["metodo_pagamento", "Método"],

                ["confirmado_em", "Confirmação"],

                ["criado_em", "Criação"]

            ]

        },

        pix: {

            titulo: "Pagamentos Pix",

            descricao:
                "Acompanhamento dos pagamentos identificados como Pix",

            tipo: "listagem",

            acao: "financeiro",

            implementado: true,

            filtroLocal: "pix",

            colunas: [

                ["id", "Código do pagamento"],

                ["solicitacao_id", "Solicitação"],

                ["status", "Situação"],

                ["valor_centavos", "Valor"],

                ["metodo_pagamento", "Método"],

                ["confirmado_em", "Confirmação"],

                ["criado_em", "Criação"]

            ]

        },

        cancelamentos: {

            titulo: "Cancelamentos",

            descricao:
                "Controle das solicitações de cancelamento",

            tipo: "indisponivel",

            implementado: false,

            motivo:
                "O módulo aguarda a integração com o servidor.",

            orientacao:
                "As solicitações recebidas pelos canais de atendimento devem ser registradas e acompanhadas, preservando a data original do pedido."

        },

        estornos: {

            titulo: "Estornos",

            descricao:
                "Acompanhamento das devoluções financeiras",

            tipo: "indisponivel",

            implementado: false,

            motivo:
                "O processamento administrativo de estornos ainda não está integrado.",

            orientacao:
                "Nenhuma devolução pode ser considerada concluída sem a confirmação do provedor de pagamento."

        },

        servicos: {

            titulo: "Serviços",

            descricao:
                "Controle operacional dos serviços contratados",

            tipo: "indisponivel",

            implementado: false,

            motivo:
                "O módulo operacional aguarda integração com o banco de dados.",

            orientacao:
                "A contratação, execução e entrega dos serviços devem possuir registros próprios e não podem ser deduzidas apenas da confirmação de um pagamento."

        },

        configuracoes: {

            titulo: "Configurações",

            descricao:
                "Configurações administrativas e operacionais",

            tipo: "indisponivel",

            implementado: false,

            motivo:
                "A alteração de configurações administrativas ainda não está disponível neste painel.",

            orientacao:
                "As permissões, os ambientes e os controles financeiros dependem das configurações autorizadas no servidor."

        }

    });


    /* ======================================================
       07. ACOES AUTORIZADAS DA API

       Somente consultas existentes.

       Nao adicionar acoes de gravacao,
       cancelamento ou estorno sem implementacao
       e autorizacao no servidor.
       ====================================================== */

    const ACOES_API = Object.freeze([

        "sessao",

        "dashboard",

        "solicitacoes",

        "clientes",

        "financeiro"

    ]);


    /* ======================================================
       08. SITUACOES COMERCIAIS E FINANCEIRAS
       ====================================================== */

    const STATUS = Object.freeze({

        solicitado: "Recebido",

        em_analise: "Em análise",

        proposta_enviada: "Proposta enviada",

        proposta_aprovada: "Proposta aprovada",

        contratado: "Contratado",

        cancelado: "Cancelado",

        criando: "Em criação",

        pendente: "Pendente",

        confirmado: "Confirmado",

        recusado: "Recusado",

        estornado: "Estornado",

        revisao: "Em revisão",

        aprovado: "Aprovado",

        processando: "Em processamento",

        concluido: "Concluído",

        falha: "Falha no processamento",

        aguardando_documentos: "Aguardando documentos",

        em_execucao: "Em execução",

        entregue: "Entregue",

        suspenso: "Suspenso"

    });


    /* ======================================================
       09. INDICADORES EXISTENTES

       Preservar o contrato atual da API.

       Pagamentos de teste nao representam
       faturamento real do escritorio.
       ====================================================== */

    const INDICADORES = Object.freeze({

        total_clientes:
            "total-clientes",

        total_solicitacoes:
            "total-solicitacoes",

        solicitacoes_recebidas:
            "solicitacoes-recebidas",

        solicitacoes_em_analise:
            "solicitacoes-analise",

        solicitacoes_contratadas:
            "solicitacoes-contratadas",

        pagamentos_confirmados_teste:
            "pagamentos-confirmados",

        pagamentos_pendentes_teste:
            "pagamentos-pendentes"

    });


    /* ======================================================
       10. INDICADORES COMPLEMENTARES

       Nao utilizar zero como valor padrao.

       Um indicador indisponivel deve permanecer
       sem valor ate receber dados validos do servidor.
       ====================================================== */

    const INDICADORES_COMPLEMENTARES = Object.freeze({

        receita_recebida_centavos: {

            id: "receita-recebida",

            tipo: "moeda"

        },

        valores_pendentes_centavos: {

            id: "valores-pendentes",

            tipo: "moeda"

        },

        receita_liquida_centavos: {

            id: "receita-liquida",

            tipo: "moeda"

        },

        clientes_ativos: {

            id: "clientes-ativos",

            tipo: "inteiro"

        },

        pagamentos_pix_confirmados: {

            id: "pagamentos-pix-confirmados",

            tipo: "inteiro"

        },

        cancelamentos_solicitados: {

            id: "cancelamentos-solicitados",

            tipo: "inteiro"

        },

        estornos_solicitados: {

            id: "estornos-solicitados",

            tipo: "inteiro"

        },

        estornos_concluidos: {

            id: "estornos-concluidos",

            tipo: "inteiro"

        },

        valor_estornado_centavos: {

            id: "valor-estornado",

            tipo: "moeda"

        },

        reserva_estornos_centavos: {

            id: "reserva-estornos",

            tipo: "moeda"

        },

        servicos_em_execucao: {

            id: "servicos-em-execucao",

            tipo: "inteiro"

        },

        servicos_concluidos: {

            id: "servicos-concluidos",

            tipo: "inteiro"

        }

    });


    /* ======================================================
       11. PERFIS DOS CLIENTES
       ====================================================== */

    const PERFIS = Object.freeze({

        pf: "Pessoa física",

        pj: "Pessoa jurídica",

        mei: "MEI",

        rural: "Produtor rural"

    });


    /* ======================================================
       12. METODOS DE PAGAMENTO
       ====================================================== */

    const METODOS_PAGAMENTO = Object.freeze({

        pix: "Pix",

        credit_card: "Cartão de crédito",

        debit_card: "Cartão de débito",

        cartao: "Cartão",

        boleto: "Boleto bancário",

        ticket: "Boleto bancário",

        account_money: "Saldo em conta",

        bank_transfer: "Transferência bancária"

    });


    /* ======================================================
       13. FORMATADORES
       ====================================================== */

    const moedaBRL = new Intl.NumberFormat(

        "pt-BR",

        {

            style: "currency",

            currency: "BRL"

        }

    );

    const numeroBR = new Intl.NumberFormat(

        "pt-BR",

        {

            maximumFractionDigits: 0

        }

    );


    /* ======================================================
       14. FUNCOES AUXILIARES
       ====================================================== */

    function el(id) {

        return document.getElementById(id);

    }


    function criarErro(codigo) {

        return new Error(codigo);

    }


    function objetoValido(valor) {

        return (

            valor !== null &&

            typeof valor === "object" &&

            !Array.isArray(valor)

        );

    }


    function textoValido(valor, limite = 200) {

        return (

            typeof valor === "string" &&

            valor.trim().length > 0 &&

            valor.length <= limite

        );

    }


    function inteiroNaoNegativo(valor) {

        return (

            Number.isSafeInteger(valor) &&

            valor >= 0

        );

    }


    function uuidValido(valor) {

        return (

            typeof valor === "string" &&

            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                valor
            )

        );

    }


    function tokenValido(valor) {

        return (

            textoValido(valor, LIMITE_TOKEN) &&

            /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
                valor
            )

        );

    }


    function normalizarTexto(valor, limite = 200) {

        if (typeof valor !== "string") {

            return "";

        }

        return valor

            .trim()

            .slice(0, limite);

    }


    function normalizarPesquisa(valor) {

        return normalizarTexto(

            valor,

            LIMITE_PESQUISA

        )

            .normalize("NFD")

            .replace(/[\u0300-\u036f]/g, "")

            .toLocaleLowerCase("pt-BR");

    }


    function obterURL(valor, base) {

        if (!textoValido(valor, 2048)) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const url = base

            ? new URL(valor, base)

            : new URL(valor);

        if (

            url.protocol !== "https:" ||

            url.username ||

            url.password ||

            url.search ||

            url.hash

        ) {

            throw criarErro("URL_INVALIDA");

        }

        return url;

    }


    /* ======================================================
       15. VALIDACAO DA CHAVE PUBLICA

       Nao aceitar chaves privadas.
       ====================================================== */

    function validarChavePublica(chave, supabaseUrl) {

        if (!textoValido(chave, 8192)) {

            return false;

        }

        if (

            chave.startsWith("sb_secret_") ||

            chave.includes("SERVICE_ROLE") ||

            chave.includes("COLE_SUA")

        ) {

            return false;

        }

        if (

            /^sb_publishable_[A-Za-z0-9_-]+$/.test(chave)

        ) {

            return true;

        }

        try {

            const partes = chave.split(".");

            if (partes.length !== 3) {

                return false;

            }

            let payload = partes[1]

                .replace(/-/g, "+")

                .replace(/_/g, "/");

            payload = payload.padEnd(

                Math.ceil(payload.length / 4) * 4,

                "="

            );

            const dados = JSON.parse(

                atob(payload)

            );

            const referenciaProjeto =

                supabaseUrl.hostname.split(".")[0];

            return (

                dados.role === "anon" &&

                dados.ref === referenciaProjeto

            );

        } catch {

            return false;

        }

    }


    /* ======================================================
       16. VALIDAR CONFIGURACAO CENTRAL

       Compatibilidade com login.js V1.1.0.

       A API administrativa atual continua limitada
       ao ambiente de homologacao.

       A producao sera liberada somente apos
       implementacao e validacao no servidor.
       ====================================================== */

    function validarConfiguracao() {

        if (!objetoValido(CONFIG)) {

            throw criarErro("CONFIGURACAO_AUSENTE");

        }

        const ambiente = CONFIG.ambiente;

        if (

            ambiente !== "teste" &&

            ambiente !== "producao"

        ) {

            throw criarErro("AMBIENTE_INVALIDO");

        }

        if (

            CONFIG.homologacao !==
                (ambiente === "teste") ||

            CONFIG.producao !==
                (ambiente === "producao")

        ) {

            throw criarErro("AMBIENTE_INVALIDO");

        }

        const siteUrl = obterURL(

            CONFIG.siteUrl

        );

        const caminhoBase =

            siteUrl.pathname.replace(/\/+$/, "") + "/";

        const base = new URL(

            caminhoBase,

            siteUrl.origin

        );

        const adminUrl = obterURL(

            CONFIG.paginas?.admin || "admin.html",

            base.href

        );

        const loginUrl = obterURL(

            CONFIG.paginas?.login || "login.html",

            base.href

        );

        const adminEsperado = new URL(

            "admin.html",

            base.href

        );

        const loginEsperado = new URL(

            "login.html",

            base.href

        );

        if (

            adminUrl.href !== adminEsperado.href ||

            loginUrl.href !== loginEsperado.href

        ) {

            throw criarErro("URL_INVALIDA");

        }

        if (

            window.location.origin !== adminUrl.origin ||

            window.location.pathname !== adminUrl.pathname

        ) {

            throw criarErro("AMBIENTE_INVALIDO");

        }

        const supabaseUrl = obterURL(

            CONFIG.supabaseUrl

        );

        if (

            !/^[a-z0-9]+\.supabase\.co$/.test(
                supabaseUrl.hostname
            ) ||

            supabaseUrl.port ||

            supabaseUrl.pathname !== "/"

        ) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const chavePublica =

            CONFIG.supabaseKey ||

            CONFIG.supabaseAnonKey ||

            CONFIG.supabasePublishableKey ||

            CONFIG.supabase?.publishableKey ||

            CONFIG.supabase?.anonKey;

        if (

            !validarChavePublica(

                chavePublica,

                supabaseUrl

            )

        ) {

            throw criarErro("CHAVE_PUBLICA_INVALIDA");

        }

        const adminApi = obterURL(

            CONFIG.endpoints?.administrador

        );

        if (

            adminApi.origin !== supabaseUrl.origin ||

            adminApi.pathname !==
                "/functions/v1/bright-function"

        ) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const chaveSessao =

            CONFIG.armazenamento?.sessaoAdmin;

        const chaveEsperada =

            ambiente === "teste"

                ? "cc_admin_sessao_teste_v1"

                : "cc_admin_sessao_producao_v1";

        if (chaveSessao !== chaveEsperada) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const timeout =

            CONFIG.administrador?.timeoutRequisicaoMs ??

            CONFIG.admin?.timeoutRequisicaoMs ??

            TIMEOUT_PADRAO;

        if (

            !Number.isInteger(timeout) ||

            timeout < 1000 ||

            timeout > 30000

        ) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const versaoApi =

            CONFIG.administrador?.versaoApi ??

            CONFIG.admin?.versaoApi ??

            VERSAO_API;

        if (versaoApi !== VERSAO_API) {

            throw criarErro("VERSAO_INCOMPATIVEL");

        }

        /*
         * A API administrativa original foi
         * implementada exclusivamente para teste.
         *
         * Nao presumir suporte de producao.
         */

        if (ambiente !== "teste") {

            throw criarErro(

                "ADMIN_PRODUCAO_INDISPONIVEL"

            );

        }

        return Object.freeze({

            ambiente,

            versaoApi,

            siteUrl: base.href,

            adminUrl: adminUrl.href,

            loginUrl: loginUrl.href,

            supabaseUrl: supabaseUrl.origin,

            chavePublica,

            adminApi: adminApi.href,

            chaveSessao,

            timeout,

            limitePagina: LIMITE_PAGINA

        });

    }


    /* ======================================================
       17. VALIDAR ARMAZENAMENTO

       Utilizar exclusivamente sessionStorage.
       ====================================================== */

    function validarArmazenamento() {

        const chaveTeste = "cc_admin_storage_check";

        try {

            sessionStorage.setItem(

                chaveTeste,

                "1"

            );

            const disponivel =

                sessionStorage.getItem(chaveTeste) === "1";

            sessionStorage.removeItem(chaveTeste);

            if (!disponivel) {

                throw criarErro(

                    "ARMAZENAMENTO_INDISPONIVEL"

                );

            }

        } catch {

            throw criarErro(

                "ARMAZENAMENTO_INDISPONIVEL"

            );

        }

    }


    /* ======================================================
       18. ADAPTADOR DE ARMAZENAMENTO

       Preservar o formato de sessao utilizado
       pela biblioteca Supabase no login.js.
       ====================================================== */

    function criarArmazenamentoSessao() {

        const chavePrincipal =

            estado.configuracao.chaveSessao;

        let permitirGravacao = true;

        function chavePermitida(chave) {

            return (

                chave === chavePrincipal ||

                chave === `${chavePrincipal}-code-verifier` ||

                chave === `${chavePrincipal}-user`

            );

        }

        return {

            getItem(chave) {

                if (!chavePermitida(chave)) {

                    return null;

                }

                return sessionStorage.getItem(chave);

            },

            setItem(chave, valor) {

                if (

                    permitirGravacao &&

                    chavePermitida(chave)

                ) {

                    sessionStorage.setItem(

                        chave,

                        valor

                    );

                }

            },

            removeItem(chave) {

                if (chavePermitida(chave)) {

                    sessionStorage.removeItem(chave);

                }

            },

            bloquear() {

                permitirGravacao = false;

            }

        };

    }


    /* ======================================================
       19. CARREGAR ELEMENTOS DA INTERFACE
       ====================================================== */

    function carregarElementos() {

        for (

            const [propriedade, id]

            of Object.entries(IDS_OBRIGATORIOS)

        ) {

            const encontrados =

                document.querySelectorAll(

                    `[id="${id}"]`

                );

            if (encontrados.length !== 1) {

                throw criarErro("INTERFACE_INVALIDA");

            }

            DOM[propriedade] = encontrados[0];

        }

        for (

            const [propriedade, id]

            of Object.entries(IDS_OPCIONAIS)

        ) {

            const encontrados =

                document.querySelectorAll(

                    `[id="${id}"]`

                );

            if (encontrados.length > 1) {

                throw criarErro("INTERFACE_INVALIDA");

            }

            DOM[propriedade] = encontrados[0] || null;

        }

        for (const id of Object.values(INDICADORES)) {

            const encontrados =

                document.querySelectorAll(

                    `[id="${id}"]`

                );

            if (encontrados.length !== 1) {

                throw criarErro("INTERFACE_INVALIDA");

            }

        }

        if (

            DOM.pesquisa.tagName !== "INPUT" ||

            DOM.tabelaRecentes.tagName !== "TBODY" ||

            DOM.cabecalhoTabela.tagName !== "THEAD" ||

            DOM.corpoTabela.tagName !== "TBODY"

        ) {

            throw criarErro("INTERFACE_INVALIDA");

        }

        const botoesObrigatorios = [

            DOM.atualizar,

            DOM.sair,

            DOM.alternarMenu,

            DOM.anterior,

            DOM.proxima

        ];

        for (const botao of botoesObrigatorios) {

            if (botao.tagName !== "BUTTON") {

                throw criarErro("INTERFACE_INVALIDA");

            }

            botao.type = "button";

        }

        DOM.pesquisa.maxLength = LIMITE_PESQUISA;

        DOM.pesquisa.autocomplete = "off";

        DOM.mensagem.setAttribute(

            "role",

            "status"

        );

        DOM.mensagem.setAttribute(

            "aria-live",

            "polite"

        );

        DOM.mensagem.setAttribute(

            "aria-atomic",

            "true"

        );

        DOM.alternarMenu.setAttribute(

            "aria-controls",

            "menu-lateral"

        );

        DOM.alternarMenu.setAttribute(

            "aria-expanded",

            "false"

        );

        DOM.aplicacao.hidden = true;

        DOM.validacao.hidden = false;

        DOM.dashboard.hidden = true;

        DOM.listagem.hidden = true;

        if (DOM.paginaIndisponivel) {

            DOM.paginaIndisponivel.hidden = true;

        }

    }


    /* ======================================================
       20. FORMATACAO MONETARIA

       Valores financeiros recebidos em centavos.

       Nao converter valores ausentes em zero.
       ====================================================== */

    function formatarMoeda(centavos) {

        if (

            centavos === null ||

            centavos === undefined ||

            centavos === ""

        ) {

            return "—";

        }

        if (!inteiroNaoNegativo(centavos)) {

            return "Valor inválido";

        }

        return moedaBRL.format(

            centavos / 100

        );

    }


    function formatarNumero(valor) {

        if (!inteiroNaoNegativo(valor)) {

            return "—";

        }

        return numeroBR.format(valor);

    }


    /* ======================================================
       21. FORMATACAO DE DATAS
       ====================================================== */

    function formatarData(valor) {

        if (

            typeof valor !== "string" ||

            !valor ||

            valor.length > 100

        ) {

            return "—";

        }

        const data = new Date(valor);

        if (Number.isNaN(data.getTime())) {

            return "—";

        }

        return data.toLocaleString(

            "pt-BR",

            {

                timeZone: FUSO_HORARIO,

                dateStyle: "short",

                timeStyle: "short"

            }

        );

    }


    /* ======================================================
       22. FORMATACAO DE SITUACOES
       ====================================================== */

    function formatarStatus(valor) {

        if (

            typeof valor === "string" &&

            Object.hasOwn(STATUS, valor)

        ) {

            return STATUS[valor];

        }

        return "Situação não reconhecida";

    }


    function formatarMetodoPagamento(valor) {

        if (!textoValido(valor, 100)) {

            return "—";

        }

        const metodo = valor.toLowerCase();

        if (

            Object.hasOwn(

                METODOS_PAGAMENTO,

                metodo

            )

        ) {

            return METODOS_PAGAMENTO[metodo];

        }

        return "Método não identificado";

    }


    /* ======================================================
       23. FORMATACAO DOS CAMPOS DAS TABELAS
       ====================================================== */

    function formatarCampo(campo, valor) {

        if (

            valor === null ||

            valor === undefined ||

            valor === ""

        ) {

            return "—";

        }

        if (campo.endsWith("_centavos")) {

            return formatarMoeda(valor);

        }

        if (campo.endsWith("_em")) {

            return formatarData(valor);

        }

        if (campo === "status") {

            return formatarStatus(valor);

        }

        if (campo === "metodo_pagamento") {

            return formatarMetodoPagamento(valor);

        }

        if (campo === "provedor") {

            return valor === "mercadopago"

                ? "Mercado Pago"

                : "Provedor não identificado";

        }

        if (campo === "perfil_cliente") {

            return (

                typeof valor === "string" &&

                Object.hasOwn(PERFIS, valor)

            )

                ? PERFIS[valor]

                : "Perfil não identificado";

        }

        if (typeof valor === "string") {

            return valor.slice(0, 500);

        }

        if (

            typeof valor === "number" &&

            Number.isFinite(valor)

        ) {

            return String(valor);

        }

        if (typeof valor === "boolean") {

            return valor ? "Sim" : "Não";

        }

        return "—";

    }


    /* ======================================================
       24. IDENTIFICACAO DE PAGAMENTOS PIX

       Utilizar exclusivamente o metodo informado
       pelo servidor.

       Nao presumir que toda transferencia
       bancaria corresponde a um pagamento Pix.
       ====================================================== */

    function pagamentoPix(registro) {

        return (

            objetoValido(registro) &&

            typeof registro.metodo_pagamento === "string" &&

            registro.metodo_pagamento

                .trim()

                .toLowerCase() === "pix"

        );

    }


    /* ======================================================
       25. MENSAGENS DA INTERFACE

       Utilizar textContent.

       Nunca inserir respostas externas diretamente
       como codigo HTML.
       ====================================================== */

    function informar(texto = "", tipo = "") {

        if (!DOM.mensagem) {

            return;

        }

        const tiposPermitidos = [

            "erro",

            "sucesso",

            "aviso",

            "info"

        ];

        DOM.mensagem.textContent = texto;

        DOM.mensagem.className = "mensagem";

        if (tiposPermitidos.includes(tipo)) {

            DOM.mensagem.classList.add(tipo);

        }

        DOM.mensagem.dataset.status =

            tipo || "neutro";

        DOM.mensagem.setAttribute(

            "role",

            tipo === "erro" ? "alert" : "status"

        );

        DOM.mensagem.hidden = !texto;

    }


    /* ======================================================
       26. IDENTIFICACAO DO AMBIENTE
       ====================================================== */

    function apresentarAmbiente() {

        if (!estado.configuracao) {

            return;

        }

        const ambiente =

            estado.configuracao.ambiente;

        if (DOM.avisoAmbiente) {

            DOM.avisoAmbiente.dataset.ambiente = ambiente;

            DOM.avisoAmbiente.textContent =

                ambiente === "teste"

                    ? "Ambiente de homologação. Os registros financeiros de teste não representam receita real."

                    : "Ambiente de produção.";

            DOM.avisoAmbiente.hidden = false;

        }

        if (DOM.avisoFinanceiro) {

            DOM.avisoFinanceiro.textContent =

                "O financeiro administrativo está disponível somente para consulta dos registros de homologação.";

            DOM.avisoFinanceiro.hidden = false;

        }

    }


    /* ======================================================
       27. APRESENTACAO DA SESSAO
       ====================================================== */

    function apresentarStatusSessao(

        texto,

        status = "neutro"

    ) {

        if (!DOM.statusSessao) {

            return;

        }

        DOM.statusSessao.textContent = texto;

        DOM.statusSessao.dataset.status = status;

        DOM.statusSessao.hidden = !texto;

    }


    /* ======================================================
       28. CONTROLE DE MENU
       ====================================================== */

    function fecharMenu() {

        if (DOM.menu) {

            DOM.menu.classList.remove("aberto");

        }

        if (DOM.alternarMenu) {

            DOM.alternarMenu.setAttribute(

                "aria-expanded",

                "false"

            );

        }

    }


    function alternarMenu() {

        if (

            !estado.autorizado ||

            estado.encerrando ||

            !DOM.menu ||

            !DOM.alternarMenu

        ) {

            return;

        }

        const aberto =

            DOM.menu.classList.toggle("aberto");

        DOM.alternarMenu.setAttribute(

            "aria-expanded",

            String(aberto)

        );

    }


    /* ======================================================
       29. CONTROLE DA PAGINACAO
       ====================================================== */

    function obterTotalPaginas() {

        return Math.max(

            1,

            Math.ceil(

                estado.totalRegistros / LIMITE_PAGINA

            )

        );

    }


    function paginaValida(numero) {

        return (

            Number.isInteger(numero) &&

            numero >= 1 &&

            numero <= LIMITE_PAGINAS

        );

    }


    /* ======================================================
       30. CONTROLE DOS ELEMENTOS INTERATIVOS
       ====================================================== */

    function atualizarControles() {

        const ocupado =

            estado.processando ||

            estado.validandoSessao ||

            estado.encerrando;

        const bloqueado =

            ocupado || !estado.autorizado;

        const pagina =

            PAGINAS[estado.paginaAtual];

        const listagem =

            pagina?.tipo === "listagem";

        if (DOM.atualizar) {

            DOM.atualizar.disabled =

                bloqueado || !pagina?.implementado;

            DOM.atualizar.textContent =

                estado.processando

                    ? "Consultando..."

                    : "Atualizar dados";

        }

        if (DOM.pesquisa) {

            DOM.pesquisa.disabled =

                bloqueado || !listagem;

        }

        if (DOM.sair) {

            DOM.sair.disabled =

                estado.encerrando ||

                !estado.inicializado;

        }

        if (DOM.alternarMenu) {

            DOM.alternarMenu.disabled =

                estado.encerrando ||

                !estado.autorizado;

        }

        document.querySelectorAll("[data-pagina]")

            .forEach(botao => {

                if (botao.tagName === "BUTTON") {

                    botao.disabled = bloqueado;

                }

            });

        if (DOM.anterior) {

            DOM.anterior.disabled =

                bloqueado ||

                !listagem ||

                estado.numeroPagina <= 1;

        }

        if (DOM.proxima) {

            DOM.proxima.disabled =

                bloqueado ||

                !listagem ||

                estado.numeroPagina >= obterTotalPaginas() ||

                estado.numeroPagina >= LIMITE_PAGINAS;

        }

        if (DOM.aplicacao) {

            DOM.aplicacao.setAttribute(

                "aria-busy",

                String(ocupado)

            );

        }

    }


    function definirProcessamento(ativo) {

        estado.processando = Boolean(ativo);

        atualizarControles();

    }


    /* ======================================================
       31. LIMPEZA DOS INDICADORES
       ====================================================== */

    function limparIndicadores() {

        estado.indicadores = null;

        Object.values(INDICADORES)

            .forEach(id => {

                const elemento = el(id);

                if (elemento) {

                    elemento.textContent = "—";

                }

            });

        Object.values(INDICADORES_COMPLEMENTARES)

            .forEach(indicador => {

                const elemento = el(indicador.id);

                if (elemento) {

                    elemento.textContent = "—";

                    elemento.dataset.status =

                        "indisponivel";

                }

            });

    }


    /* ======================================================
       32. LIMPEZA DOS DADOS ADMINISTRATIVOS

       Remover dados da interface antes de
       trocar de pagina ou encerrar a sessao.
       ====================================================== */

    function limparDados() {

        estado.registros = [];

        estado.totalRegistros = 0;

        estado.ultimaAtualizacao = null;

        DOM.tabelaRecentes?.replaceChildren();

        DOM.corpoTabela?.replaceChildren();

        DOM.cabecalhoTabela?.replaceChildren();

        if (DOM.totalRegistros) {

            DOM.totalRegistros.textContent = "—";

        }

        if (DOM.informacaoPagina) {

            DOM.informacaoPagina.textContent = "—";

        }

        if (DOM.ultimaAtualizacao) {

            DOM.ultimaAtualizacao.textContent =

                "Aguardando consulta";

        }

        if (DOM.pesquisa) {

            DOM.pesquisa.value = "";

        }

        if (DOM.avisoPesquisa) {

            DOM.avisoPesquisa.textContent = "";

            DOM.avisoPesquisa.hidden = true;

        }

        limparIndicadores();

    }


    /* ======================================================
       33. OCULTAR MODULOS
       ====================================================== */

    function ocultarPaginas() {

        if (DOM.dashboard) {

            DOM.dashboard.hidden = true;

        }

        if (DOM.listagem) {

            DOM.listagem.hidden = true;

        }

        if (DOM.paginaIndisponivel) {

            DOM.paginaIndisponivel.hidden = true;

        }

    }


    /* ======================================================
       34. BLOQUEIO DA INTERFACE

       Nenhum dado administrativo deve permanecer
       visivel apos perda de autorizacao.
       ====================================================== */

    function bloquearInterface(texto) {

        estado.autorizado = false;

        estado.administrador = null;

        estado.usuarioId = null;

        limparDados();

        ocultarPaginas();

        fecharMenu();

        informar("");

        if (DOM.nomeAdministrador) {

            DOM.nomeAdministrador.textContent =

                "Administrador";

        }

        if (DOM.aplicacao) {

            DOM.aplicacao.hidden = true;

        }

        if (DOM.validacao) {

            DOM.validacao.hidden = false;

        }

        if (DOM.statusValidacao) {

            DOM.statusValidacao.textContent = texto;

        }

        apresentarStatusSessao(

            "Sessão não autorizada",

            "bloqueado"

        );

        atualizarControles();

    }


    /* ======================================================
       35. APRESENTAR MODULO INDISPONIVEL

       Nao criar registros ficticios.

       Nao simular cancelamentos, pagamentos
       ou devolucoes financeiras.
       ====================================================== */

    function apresentarModuloIndisponivel(pagina) {

        const configuracao = PAGINAS[pagina];

        if (!configuracao) {

            return;

        }

        ocultarPaginas();

        if (

            DOM.paginaIndisponivel &&

            DOM.tituloIndisponivel &&

            DOM.descricaoIndisponivel

        ) {

            DOM.tituloIndisponivel.textContent =

                configuracao.titulo;

            DOM.descricaoIndisponivel.textContent =

                configuracao.motivo ||

                "Módulo aguardando integração.";

            if (DOM.detalhesIndisponibilidade) {

                DOM.detalhesIndisponibilidade.textContent =

                    configuracao.orientacao || "";

            }

            DOM.paginaIndisponivel.hidden = false;

        } else {

            informar(

                [

                    configuracao.motivo,

                    configuracao.orientacao

                ]

                    .filter(Boolean)

                    .join(" "),

                "aviso"

            );

        }

    }


    /* ======================================================
       36. CONTROLE VISUAL DA NAVEGACAO
       ====================================================== */

    function atualizarMenuAtivo(pagina) {

        document.querySelectorAll("[data-pagina]")

            .forEach(botao => {

                const ativo =

                    botao.dataset.pagina === pagina;

                botao.classList.toggle(

                    "ativo",

                    ativo

                );

                if (ativo) {

                    botao.setAttribute(

                        "aria-current",

                        "page"

                    );

                } else {

                    botao.removeAttribute(

                        "aria-current"

                    );

                }

            });

    }


    function atualizarTituloPagina(pagina) {

        const configuracao = PAGINAS[pagina];

        if (!configuracao) {

            return;

        }

        if (DOM.tituloPagina) {

            DOM.tituloPagina.textContent =

                configuracao.titulo;

        }

        if (DOM.subtituloPagina) {

            DOM.subtituloPagina.textContent =

                configuracao.descricao;

        }

        atualizarMenuAtivo(pagina);

    }


    /* ======================================================
       37. CONTROLE DE REQUISICOES
       ====================================================== */

    function cancelarRequisicao() {

        if (estado.requisicaoAtiva) {

            estado.requisicaoAtiva.abort();

            estado.requisicaoAtiva = null;

        }

    }


    async function executarComLimite(

        operacao,

        timeout

    ) {

        let timer = null;

        try {

            return await Promise.race([

                Promise.resolve().then(operacao),

                new Promise((_, rejeitar) => {

                    timer = setTimeout(() => {

                        rejeitar(

                            criarErro("TEMPO_ESGOTADO")

                        );

                    }, timeout);

                })

            ]);

        } finally {

            if (timer !== null) {

                clearTimeout(timer);

            }

        }

    }


    /* ======================================================
       38. CONTROLE DE LIMITES DE CONSULTA
       ====================================================== */

    function interpretarRetryAfter(valor) {

        if (!valor) {

            return 60;

        }

        if (/^\d+$/.test(valor)) {

            return Number(valor);

        }

        const data = Date.parse(valor);

        if (Number.isFinite(data)) {

            return Math.ceil(

                (data - Date.now()) / 1000

            );

        }

        return 60;

    }


    function aplicarEspera(segundos = 60) {

        const espera =

            Number.isFinite(segundos)

                ? Math.min(

                    Math.max(segundos, 1),

                    900

                )

                : 60;

        estado.bloqueadoAte =

            Date.now() + espera * 1000;

    }


    function verificarLimiteConsultas() {

        if (Date.now() < estado.bloqueadoAte) {

            throw criarErro("LIMITE_REQUISICOES");

        }

    }


    /* ======================================================
       FIM DO BLOCO 01/03

       CONTINUACAO NO BLOCO 02:

       - Cliente de autenticacao.
       - Validacao de sessao.
       - Comunicacao com a API.
       - Validacao de respostas.
       - Autorizacao administrativa.
       - Renovacao de tokens.
       - Encerramento da sessao.
       - Tratamento de erros.

       NAO FECHAR A FUNCAO PRINCIPAL NESTE BLOCO.
       ====================================================== */
     /* ======================================================
       CASA CONTABIL
       ARQUIVO: admin.js
       VERSAO: 1.1.0
       ETAPA: 11
       BLOCO: 02/03

       AUTENTICACAO E SEGURANCA

       - Cliente Supabase.
       - Validacao de sessoes.
       - Renovacao de tokens.
       - Autorizacao administrativa.
       - Comunicacao com a API.
       - Validacao de respostas.
       - Controle de permissoes.
       - Encerramento de sessao.
       - Protecao de dados administrativos.

       ====================================================== */


    /* ======================================================
       39. FETCH CONTROLADO PARA AUTENTICACAO

       Restringir as requisicoes de autenticacao
       ao projeto Supabase configurado.

       Nao registrar senhas, tokens ou
       respostas internas de autenticacao.
       ====================================================== */

    async function fetchAutenticacao(

        recurso,

        opcoes = {}

    ) {

        if (!estado.configuracao) {

            throw criarErro(

                "CONFIGURACAO_INVALIDA"

            );

        }

        const endereco =

            recurso instanceof Request

                ? recurso.url

                : String(recurso);

        const url = new URL(endereco);

        if (

            url.protocol !== "https:" ||

            url.origin !==
                estado.configuracao.supabaseUrl ||

            !url.pathname.startsWith("/auth/v1/") ||

            url.username ||

            url.password

        ) {

            throw criarErro("URL_INVALIDA");

        }

        const controller = new AbortController();

        const sinalOriginal =

            opcoes.signal ||

            (

                recurso instanceof Request

                    ? recurso.signal

                    : null

            );

        const cancelar = () => {

            controller.abort();

        };

        if (sinalOriginal?.aborted) {

            controller.abort();

        } else {

            sinalOriginal?.addEventListener(

                "abort",

                cancelar,

                { once: true }

            );

        }

        const timer = setTimeout(

            cancelar,

            TIMEOUT_AUTENTICACAO

        );

        try {

            return await fetch(recurso, {

                ...opcoes,

                credentials: "omit",

                cache: "no-store",

                redirect: "error",

                referrerPolicy: "no-referrer",

                signal: controller.signal

            });

        } finally {

            clearTimeout(timer);

            sinalOriginal?.removeEventListener(

                "abort",

                cancelar

            );

        }

    }


    /* ======================================================
       40. CRIAR CLIENTE SUPABASE

       Utilizar a mesma versao da biblioteca
       definida no login.js.

       A renovacao automatica permanece habilitada
       durante a utilizacao do painel administrativo.
       ====================================================== */

    async function criarClienteSupabase() {

        let biblioteca;

        try {

            biblioteca = await executarComLimite(

                () => import(BIBLIOTECA_SUPABASE),

                TIMEOUT_AUTENTICACAO

            );

        } catch {

            throw criarErro(

                "BIBLIOTECA_INDISPONIVEL"

            );

        }

        if (

            typeof biblioteca?.createClient !==

            "function"

        ) {

            throw criarErro(

                "BIBLIOTECA_INDISPONIVEL"

            );

        }

        estado.armazenamento =

            criarArmazenamentoSessao();

        const cliente = biblioteca.createClient(

            estado.configuracao.supabaseUrl,

            estado.configuracao.chavePublica,

            {

                auth: {

                    storage:

                        estado.armazenamento,

                    storageKey:

                        estado.configuracao.chaveSessao,

                    persistSession: true,

                    autoRefreshToken: true,

                    detectSessionInUrl: false

                },

                global: {

                    fetch: fetchAutenticacao

                }

            }

        );

        return cliente;

    }


    /* ======================================================
       41. VALIDACAO PRELIMINAR DA SESSAO

       A existencia de um token nao representa
       autorizacao administrativa.

       A validacao definitiva depende do servidor.
       ====================================================== */

    function validarSessaoLocal(

        sessao,

        exigirValidade = true

    ) {

        if (!objetoValido(sessao)) {

            throw criarErro("SESSAO_INVALIDA");

        }

        if (

            !tokenValido(sessao.access_token) ||

            !textoValido(

                sessao.refresh_token,

                LIMITE_TOKEN

            ) ||

            !uuidValido(sessao.user?.id)

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        if (

            !Number.isSafeInteger(sessao.expires_at) ||

            sessao.expires_at <= 0

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        if (

            estado.usuarioId &&

            sessao.user.id !== estado.usuarioId

        ) {

            throw criarErro("IDENTIDADE_ALTERADA");

        }

        const agora = Math.floor(

            Date.now() / 1000

        );

        if (

            exigirValidade &&

            sessao.expires_at <=

                agora + MARGEM_EXPIRACAO

        ) {

            throw criarErro("SESSAO_EXPIRADA");

        }

        return sessao;

    }


    /* ======================================================
       42. VERIFICAR OPERACAO ATUAL

       Impedir que uma resposta atrasada
       restaure dados apos o encerramento da sessao.
       ====================================================== */

    function verificarOperacaoAtiva(geracao) {

        if (

            estado.encerrando ||

            geracao !== estado.geracao

        ) {

            throw criarErro(

                "OPERACAO_CANCELADA"

            );

        }

    }


    /* ======================================================
       43. INTERPRETAR ERROS DE AUTENTICACAO
       ====================================================== */

    function interpretarErroAutenticacao(erro) {

        if (!erro) {

            return;

        }

        const status = Number(erro.status);

        if (

            status === 429 ||

            erro.code === "over_request_rate_limit"

        ) {

            aplicarEspera(60);

            throw criarErro(

                "LIMITE_REQUISICOES"

            );

        }

        if (

            erro.name === "AuthRetryableFetchError" ||

            status === 0 ||

            status >= 500

        ) {

            throw criarErro(

                "API_INDISPONIVEL"

            );

        }

        throw criarErro("SESSAO_INVALIDA");

    }


    /* ======================================================
       44. RENOVAR SESSAO

       Utilizar exclusivamente a biblioteca oficial.

       Nao gerar tokens manualmente.

       Nao modificar datas de expiracao.

       Nao conceder permissoes pelo navegador.
       ====================================================== */

    async function renovarSessao() {

        if (

            !estado.supabase ||

            estado.encerrando

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        const geracaoAtual = estado.geracao;

        const { data, error } =

            await executarComLimite(

                () => estado.supabase.auth.refreshSession(),

                TIMEOUT_AUTENTICACAO

            );

        verificarOperacaoAtiva(

            geracaoAtual

        );

        interpretarErroAutenticacao(error);

        return validarSessaoLocal(

            data?.session

        );

    }


    /* ======================================================
       45. OBTER SESSAO ATUAL

       A sessao deve estar valida antes de
       qualquer consulta administrativa.
       ====================================================== */

    async function obterSessaoAtual() {

        if (

            !estado.supabase ||

            estado.encerrando

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        const geracaoAtual = estado.geracao;

        const { data, error } =

            await executarComLimite(

                () => estado.supabase.auth.getSession(),

                TIMEOUT_AUTENTICACAO

            );

        verificarOperacaoAtiva(

            geracaoAtual

        );

        interpretarErroAutenticacao(error);

        const sessao = validarSessaoLocal(

            data?.session,

            false

        );

        const agora = Math.floor(

            Date.now() / 1000

        );

        if (

            sessao.expires_at <=

                agora + MARGEM_EXPIRACAO

        ) {

            return await renovarSessao();

        }

        return validarSessaoLocal(sessao);

    }


    /* ======================================================
       46. LEITURA CONTROLADA DAS RESPOSTAS JSON

       Limitar o tamanho das respostas.

       Nao interpretar HTML como resposta
       administrativa valida.
       ====================================================== */

    async function lerRespostaJSON(resposta) {

        const tipo =

            resposta.headers.get("content-type") || "";

        if (

            !/^application\/json(?:\s*;|$)/i.test(tipo)

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        const tamanhoInformado = Number(

            resposta.headers.get("content-length") || 0

        );

        if (

            tamanhoInformado > LIMITE_RESPOSTA

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        let texto = "";

        if (resposta.body?.getReader) {

            const leitor =

                resposta.body.getReader();

            const decoder = new TextDecoder();

            let tamanho = 0;

            try {

                while (true) {

                    const { done, value } =

                        await leitor.read();

                    if (done) {

                        break;

                    }

                    tamanho += value.byteLength;

                    if (

                        tamanho > LIMITE_RESPOSTA

                    ) {

                        await leitor.cancel();

                        throw criarErro(

                            "RESPOSTA_INVALIDA"

                        );

                    }

                    texto += decoder.decode(

                        value,

                        { stream: true }

                    );

                }

                texto += decoder.decode();

            } finally {

                leitor.releaseLock();

            }

        } else {

            texto = await resposta.text();

            const tamanho =

                new TextEncoder()

                    .encode(texto)

                    .length;

            if (tamanho > LIMITE_RESPOSTA) {

                throw criarErro(

                    "RESPOSTA_INVALIDA"

                );

            }

        }

        try {

            const dados = JSON.parse(texto);

            if (!objetoValido(dados)) {

                throw criarErro(

                    "RESPOSTA_INVALIDA"

                );

            }

            return dados;

        } catch {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

    }


    /* ======================================================
       47. VALIDAR RESPOSTA ADMINISTRATIVA

       Preservar o contrato da API:

       bright-function
       versao 1.0.0
       ambiente teste

       Nao presumir suporte a operacoes
       de producao.
       ====================================================== */

    function validarRespostaApi(dados) {

        if (

            !objetoValido(dados) ||

            dados.sucesso !== true ||

            dados.versao !==
                estado.configuracao.versaoApi ||

            dados.ambiente !==
                estado.configuracao.ambiente

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        return dados;

    }


    /* ======================================================
       48. VALIDAR IDENTIDADE ADMINISTRATIVA

       A identidade retornada pelo servidor
       deve corresponder ao usuario autenticado.
       ====================================================== */

    function validarAdministrador(

        dados,

        sessao

    ) {

        if (

            !objetoValido(dados.administrador) ||

            dados.administrador.ativo !== true ||

            !uuidValido(

                dados.administrador.usuario_id

            ) ||

            dados.administrador.usuario_id !==
                sessao.user.id ||

            !textoValido(

                dados.administrador.nome,

                200

            )

        ) {

            throw criarErro(

                "ACESSO_NEGADO"

            );

        }

        if (

            estado.usuarioId &&

            dados.administrador.usuario_id !==
                estado.usuarioId

        ) {

            throw criarErro(

                "IDENTIDADE_ALTERADA"

            );

        }

        return Object.freeze({

            usuario_id:

                dados.administrador.usuario_id,

            nome:

                dados.administrador.nome.trim(),

            ativo: true

        });

    }


    /* ======================================================
       49. VALIDAR CONTROLE FINANCEIRO

       O painel atual consulta registros de teste.

       Nenhum valor de homologacao deve ser
       interpretado como receita real.
       ====================================================== */

    function validarControleFinanceiro(dados) {

        if (

            dados.financeiro_real_habilitado !== false

        ) {

            throw criarErro(

                "CONTROLE_FINANCEIRO_INVALIDO"

            );

        }

        return dados;

    }


    /* ======================================================
       50. VALIDAR ACAO ADMINISTRATIVA

       Permitir exclusivamente as acoes
       existentes na API.

       Nenhuma operacao de gravacao.
       ====================================================== */

    function validarAcaoApi(acao, pagina) {

        if (!ACOES_API.includes(acao)) {

            throw criarErro(

                "ACAO_NAO_PERMITIDA"

            );

        }

        if (!paginaValida(pagina)) {

            throw criarErro(

                "PAGINA_INVALIDA"

            );

        }

        if (

            acao !== "sessao" &&

            !estado.autorizado

        ) {

            throw criarErro(

                "ACESSO_NEGADO"

            );

        }

    }


    /* ======================================================
       51. EXECUTAR REQUISICAO ADMINISTRATIVA

       Enviar somente:

       - Acao autorizada.
       - Ambiente.
       - Numero da pagina.
       - Token de autenticacao.
       - Chave publica.

       Nao enviar valores financeiros
       definidos pelo navegador.
       ====================================================== */

    async function executarConsultaApi(

        acao,

        pagina,

        sessao,

        geracaoAtual

    ) {

        verificarOperacaoAtiva(

            geracaoAtual

        );

        if (estado.requisicaoAtiva) {

            throw criarErro(

                "CONSULTA_EM_ANDAMENTO"

            );

        }

        const controller =

            new AbortController();

        estado.requisicaoAtiva = controller;

        const timer = setTimeout(

            () => controller.abort(),

            estado.configuracao.timeout

        );

        try {

            const resposta = await fetch(

                estado.configuracao.adminApi,

                {

                    method: "POST",

                    headers: {

                        "Content-Type":

                            "application/json",

                        "Accept":

                            "application/json",

                        "Authorization":

                            `Bearer ${sessao.access_token}`,

                        "apikey":

                            estado.configuracao.chavePublica

                    },

                    body: JSON.stringify({

                        acao,

                        ambiente:

                            estado.configuracao.ambiente,

                        pagina

                    }),

                    credentials: "omit",

                    cache: "no-store",

                    redirect: "error",

                    referrerPolicy: "no-referrer",

                    signal: controller.signal

                }

            );

            verificarOperacaoAtiva(

                geracaoAtual

            );

            if (resposta.status === 401) {

                throw criarErro(

                    "SESSAO_INVALIDA"

                );

            }

            if (resposta.status === 403) {

                throw criarErro(

                    "ACESSO_NEGADO"

                );

            }

            if (resposta.status === 429) {

                aplicarEspera(

                    interpretarRetryAfter(

                        resposta.headers.get(

                            "Retry-After"

                        )

                    )

                );

                throw criarErro(

                    "LIMITE_REQUISICOES"

                );

            }

            if (!resposta.ok) {

                throw criarErro(

                    "API_INDISPONIVEL"

                );

            }

            const dados =

                await lerRespostaJSON(resposta);

            verificarOperacaoAtiva(

                geracaoAtual

            );

            validarRespostaApi(dados);

            if (

                acao === "dashboard" ||

                acao === "financeiro"

            ) {

                validarControleFinanceiro(dados);

            }

            if (acao === "sessao") {

                validarAdministrador(

                    dados,

                    sessao

                );

            }

            return dados;

        } catch (erro) {

            if (

                estado.encerrando ||

                geracaoAtual !== estado.geracao

            ) {

                throw criarErro(

                    "OPERACAO_CANCELADA"

                );

            }

            if (erro?.name === "AbortError") {

                throw criarErro(

                    "TEMPO_ESGOTADO"

                );

            }

            if (erro instanceof TypeError) {

                throw criarErro(

                    "FALHA_CONEXAO"

                );

            }

            throw erro;

        } finally {

            clearTimeout(timer);

            if (

                estado.requisicaoAtiva === controller

            ) {

                estado.requisicaoAtiva = null;

            }

        }

    }


    /* ======================================================
       52. CONSULTAR API ADMINISTRATIVA

       Em caso de HTTP 401:

       - Tentar renovar a sessao uma unica vez.
       - Repetir somente a consulta de leitura.
       - Encerrar o acesso se continuar invalida.

       Em caso de HTTP 403:

       - Nao repetir a consulta.
       - Bloquear o acesso administrativo.
       ====================================================== */

    async function consultarApi(

        acao,

        pagina = 1

    ) {

        validarAcaoApi(

            acao,

            pagina

        );

        verificarLimiteConsultas();

        const geracaoAtual =

            estado.geracao;

        let sessao =

            await obterSessaoAtual();

        verificarOperacaoAtiva(

            geracaoAtual

        );

        try {

            return await executarConsultaApi(

                acao,

                pagina,

                sessao,

                geracaoAtual

            );

        } catch (erro) {

            if (

                erro?.message !== "SESSAO_INVALIDA"

            ) {

                throw erro;

            }

            verificarOperacaoAtiva(

                geracaoAtual

            );

            sessao = await renovarSessao();

            verificarOperacaoAtiva(

                geracaoAtual

            );

            return await executarConsultaApi(

                acao,

                pagina,

                sessao,

                geracaoAtual

            );

        }

    }


    /* ======================================================
       53. VALIDAR PERMISSAO ADMINISTRATIVA

       Atualizar a autorizacao somente apos
       receber uma resposta valida do servidor.
       ====================================================== */

    async function validarPermissaoAdministrativa() {

        if (estado.encerrando) {

            throw criarErro(

                "SESSAO_ENCERRADA"

            );

        }

        const geracaoAtual = estado.geracao;

        const resposta =

            await consultarApi("sessao", 1);

        verificarOperacaoAtiva(

            geracaoAtual

        );

        const sessao =

            await obterSessaoAtual();

        verificarOperacaoAtiva(

            geracaoAtual

        );

        const administrador =

            validarAdministrador(

                resposta,

                sessao

            );

        estado.administrador = administrador;

        estado.usuarioId =

            administrador.usuario_id;

        estado.autorizado = true;

        estado.ultimaValidacao = Date.now();

        if (DOM.nomeAdministrador) {

            DOM.nomeAdministrador.textContent =

                administrador.nome;

        }

        apresentarStatusSessao(

            "Sessão administrativa autorizada",

            "autorizado"

        );

        return administrador;

    }


    /* ======================================================
       54. VALIDAR LISTAGEM RECEBIDA

       Preservar a paginacao original de
       50 registros por consulta.

       Nao presumir que os registros da
       pagina representam toda a base.
       ====================================================== */

    function validarListagem(

        resposta,

        pagina

    ) {

        validarRespostaApi(resposta);

        if (

            !Array.isArray(resposta.dados) ||

            resposta.pagina !== pagina ||

            resposta.limite !== LIMITE_PAGINA ||

            !inteiroNaoNegativo(resposta.total) ||

            resposta.dados.length > LIMITE_PAGINA ||

            resposta.dados.length > resposta.total

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        if (

            resposta.dados.some(

                item => !objetoValido(item)

            )

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        const deslocamento =

            (pagina - 1) * LIMITE_PAGINA;

        const quantidadeDisponivel =

            Math.max(

                0,

                resposta.total - deslocamento

            );

        if (

            resposta.dados.length >

                quantidadeDisponivel

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        return {

            dados: resposta.dados,

            pagina: resposta.pagina,

            limite: resposta.limite,

            total: resposta.total

        };

    }


    /* ======================================================
       55. VALIDAR IDENTIFICADORES

       Aceitar identificadores numericos
       ou UUIDs, conforme o registro.
       ====================================================== */

    function identificadorValido(valor) {

        if (

            Number.isSafeInteger(valor) &&

            valor > 0

        ) {

            return true;

        }

        if (uuidValido(valor)) {

            return true;

        }

        if (

            typeof valor === "string" &&

            /^[1-9]\d{0,18}$/.test(valor)

        ) {

            return true;

        }

        return false;

    }


    /* ======================================================
       56. VALIDAR REGISTRO DE SOLICITACAO
       ====================================================== */

    function validarRegistroSolicitacao(registro) {

        if (

            !objetoValido(registro) ||

            !textoValido(

                registro.protocolo,

                100

            ) ||

            !/^CC-[A-Z0-9-]+$/.test(

                registro.protocolo

            )

        ) {

            throw criarErro(

                "REGISTRO_INVALIDO"

            );

        }

        if (

            registro.cliente_id !== null &&

            registro.cliente_id !== undefined &&

            !identificadorValido(

                registro.cliente_id

            )

        ) {

            throw criarErro(

                "REGISTRO_INVALIDO"

            );

        }

        const camposFinanceiros = [

            "valor_avulso_centavos",

            "valor_mensal_base_centavos"

        ];

        for (const campo of camposFinanceiros) {

            const valor = registro[campo];

            if (

                valor !== null &&

                valor !== undefined &&

                !inteiroNaoNegativo(valor)

            ) {

                throw criarErro(

                    "REGISTRO_INVALIDO"

                );

            }

        }

        return registro;

    }


    /* ======================================================
       57. VALIDAR REGISTRO DE CLIENTE

       A API atual fornece identificadores.

       Nao inventar nomes, contatos,
       documentos ou situacoes cadastrais.
       ====================================================== */

    function validarRegistroCliente(registro) {

        if (

            !objetoValido(registro) ||

            !identificadorValido(registro.id)

        ) {

            throw criarErro(

                "REGISTRO_INVALIDO"

            );

        }

        return registro;

    }


    /* ======================================================
       58. VALIDAR REGISTRO FINANCEIRO

       Os valores devem ser retornados
       pelo servidor em centavos.

       Nenhum registro de teste deve ser
       apresentado como receita real.
       ====================================================== */

    function validarRegistroFinanceiro(registro) {

        if (

            !objetoValido(registro) ||

            !uuidValido(registro.id) ||

            !identificadorValido(

                registro.solicitacao_id

            ) ||

            !Number.isSafeInteger(

                registro.valor_centavos

            ) ||

            registro.valor_centavos <= 0

        ) {

            throw criarErro(

                "REGISTRO_FINANCEIRO_INVALIDO"

            );

        }

        if (

            registro.ambiente !== undefined &&

            registro.ambiente !==
                estado.configuracao.ambiente

        ) {

            throw criarErro(

                "CONTROLE_FINANCEIRO_INVALIDO"

            );

        }

        if (

            registro.moeda !== undefined &&

            registro.moeda !== "BRL"

        ) {

            throw criarErro(

                "REGISTRO_FINANCEIRO_INVALIDO"

            );

        }

        if (

            registro.provedor !== "mercadopago"

        ) {

            throw criarErro(

                "REGISTRO_FINANCEIRO_INVALIDO"

            );

        }

        const situacoesPermitidas = [

            "criando",

            "pendente",

            "confirmado",

            "recusado",

            "cancelado",

            "estornado",

            "revisao"

        ];

        if (

            !situacoesPermitidas.includes(

                registro.status

            )

        ) {

            throw criarErro(

                "REGISTRO_FINANCEIRO_INVALIDO"

            );

        }

        if (

            registro.status === "confirmado"

        ) {

            if (

                !textoValido(

                    registro.confirmado_em,

                    100

                ) ||

                !Number.isFinite(

                    Date.parse(

                        registro.confirmado_em

                    )

                )

            ) {

                throw criarErro(

                    "REGISTRO_FINANCEIRO_INVALIDO"

                );

            }

        }

        return registro;

    }


    /* ======================================================
       59. SELECIONAR CAMPOS AUTORIZADOS

       Manter somente os campos utilizados
       pelas tabelas administrativas.

       Nao armazenar respostas completas
       desnecessariamente.
       ====================================================== */

    function selecionarCampos(

        registro,

        colunas

    ) {

        const resultado = {};

        for (const [campo] of colunas) {

            if (

                !Object.hasOwn(

                    registro,

                    campo

                )

            ) {

                resultado[campo] = null;

                continue;

            }

            const valor = registro[campo];

            if (

                valor === null ||

                typeof valor === "string" ||

                typeof valor === "number" ||

                typeof valor === "boolean"

            ) {

                resultado[campo] = valor;

            } else {

                resultado[campo] = null;

            }

        }

        return Object.freeze(resultado);

    }


    /* ======================================================
       60. NORMALIZAR REGISTROS DA LISTAGEM
       ====================================================== */

    function normalizarRegistros(

        acao,

        registros,

        colunas

    ) {

        if (

            !Array.isArray(registros) ||

            !Array.isArray(colunas)

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        const resultado = [];

        for (const registro of registros) {

            switch (acao) {

                case "solicitacoes":

                    validarRegistroSolicitacao(

                        registro

                    );

                    break;

                case "clientes":

                    validarRegistroCliente(

                        registro

                    );

                    break;

                case "financeiro":

                    validarRegistroFinanceiro(

                        registro

                    );

                    break;

                default:

                    throw criarErro(

                        "ACAO_NAO_PERMITIDA"

                    );

            }

            resultado.push(

                selecionarCampos(

                    registro,

                    colunas

                )

            );

        }

        return resultado;

    }


    /* ======================================================
       61. VALIDAR INDICADORES DO DASHBOARD

       Os indicadores obrigatorios correspondem
       ao contrato atual da API.

       Os indicadores complementares permanecem
       indisponiveis ate uma integracao especifica.
       ====================================================== */

    function validarIndicadores(resposta) {

        validarRespostaApi(resposta);

        validarControleFinanceiro(resposta);

        if (

            !objetoValido(resposta.indicadores)

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        const resultado = {};

        for (

            const chave

            of Object.keys(INDICADORES)

        ) {

            const valor =

                resposta.indicadores[chave];

            if (!inteiroNaoNegativo(valor)) {

                throw criarErro(

                    "RESPOSTA_INVALIDA"

                );

            }

            resultado[chave] = valor;

        }

        return Object.freeze(resultado);

    }


    /* ======================================================
       62. VALIDAR PERIODICAMENTE A SESSAO

       Revalidar a permissao administrativa
       enquanto o painel estiver visivel.

       Uma falha de validacao nao deve deixar
       dados administrativos expostos.
       ====================================================== */

    async function revalidarSessao(

        forcar = false

    ) {

        if (

            !estado.inicializado ||

            !estado.autorizado ||

            estado.encerrando ||

            estado.validandoSessao ||

            estado.processando ||

            document.hidden

        ) {

            return false;

        }

        const tempoDecorrido =

            Date.now() -

            estado.ultimaValidacao;

        if (

            !forcar &&

            tempoDecorrido <

                INTERVALO_VALIDACAO_SESSAO

        ) {

            return true;

        }

        estado.validandoSessao = true;

        atualizarControles();

        apresentarStatusSessao(

            "Validando sessão...",

            "validando"

        );

        if (DOM.aplicacao) {

            DOM.aplicacao.hidden = true;

        }

        if (DOM.validacao) {

            DOM.validacao.hidden = false;

        }

        if (DOM.statusValidacao) {

            DOM.statusValidacao.textContent =

                "Validando acesso administrativo...";

        }

        try {

            await validarPermissaoAdministrativa();

            if (estado.encerrando) {

                return false;

            }

            DOM.validacao.hidden = true;

            DOM.aplicacao.hidden = false;

            return true;

        } catch (erro) {

            if (!estado.encerrando) {

                await encerrarSessao(

                    "Não foi possível revalidar a autorização administrativa."

                );

            }

            return false;

        } finally {

            estado.validandoSessao = false;

            atualizarControles();

        }

    }


    /* ======================================================
       63. INICIAR MONITORAMENTO DA SESSAO
       ====================================================== */

    function iniciarMonitoramentoSessao() {

        pararMonitoramentoSessao();

        estado.timerSessao = setInterval(

            () => {

                if (

                    estado.encerrando ||

                    document.hidden ||

                    !estado.autorizado

                ) {

                    return;

                }

                void revalidarSessao();

            },

            INTERVALO_VALIDACAO_SESSAO

        );

    }


    /* ======================================================
       64. PARAR MONITORAMENTO DA SESSAO
       ====================================================== */

    function pararMonitoramentoSessao() {

        if (estado.timerSessao !== null) {

            clearInterval(

                estado.timerSessao

            );

            estado.timerSessao = null;

        }

    }


    /* ======================================================
       65. REMOVER DADOS DA SESSAO ADMINISTRATIVA

       Nao apagar dados de outros modulos.

       Nao apagar:

       - Carrinho.
       - Sessao de pagamento.
       - Sessao do cliente.
       - Dados de outro ambiente.
       ====================================================== */

    function removerDadosSessao() {

        if (!estado.configuracao) {

            return;

        }

        const chave =

            estado.configuracao.chaveSessao;

        const chaves = [

            chave,

            `${chave}-code-verifier`,

            `${chave}-user`

        ];

        for (const item of chaves) {

            try {

                sessionStorage.removeItem(item);

            } catch {

                // Nao registrar informacoes sensiveis.

            }

        }

    }


    /* ======================================================
       66. CANCELAR OBSERVACAO DE AUTENTICACAO
       ====================================================== */

    function cancelarObservacaoAuth() {

        if (!estado.assinaturaAuth) {

            return;

        }

        try {

            estado.assinaturaAuth.unsubscribe();

        } catch {

            // Continuar encerramento local.

        } finally {

            estado.assinaturaAuth = null;

        }

    }


    /* ======================================================
       67. INTERROMPER RENOVACAO AUTOMATICA
       ====================================================== */

    async function pararRenovacaoAutomatica() {

        if (!estado.supabase) {

            return;

        }

        try {

            await executarComLimite(

                () =>

                    estado.supabase.auth.stopAutoRefresh(),

                TIMEOUT_ENCERRAMENTO

            );

        } catch {

            // O armazenamento permanece bloqueado
            // durante o encerramento.

        }

    }


    /* ======================================================
       68. REDIRECIONAR PARA O LOGIN

       Utilizar somente o endereco validado
       pela configuracao central.

       Nao aceitar destinos externos.
       ====================================================== */

    function voltarLogin() {

        if (!estado.configuracao?.loginUrl) {

            return;

        }

        window.location.replace(

            estado.configuracao.loginUrl

        );

    }


    /* ======================================================
       69. ENCERRAR SESSAO ADMINISTRATIVA

       Procedimento:

       1. Bloquear novas consultas.
       2. Invalidar operacoes anteriores.
       3. Cancelar requisicoes.
       4. Ocultar dados administrativos.
       5. Parar monitoramento.
       6. Bloquear armazenamento.
       7. Encerrar autenticacao.
       8. Remover dados locais.
       9. Retornar ao login.

       O encerramento local nao representa
       revogacao instantanea de todos os
       access tokens emitidos anteriormente.
       ====================================================== */

    async function encerrarSessao(

        mensagem = "Encerrando sessão..."

    ) {

        if (estado.encerrando) {

            return;

        }

        estado.encerrando = true;

        estado.geracao += 1;

        estado.autorizado = false;

        cancelarRequisicao();

        pararMonitoramentoSessao();

        cancelarObservacaoAuth();

        estado.armazenamento?.bloquear();

        bloquearInterface(mensagem);

        atualizarControles();

        try {

            await pararRenovacaoAutomatica();

            if (estado.supabase) {

                await executarComLimite(

                    () =>

                        estado.supabase.auth.signOut({

                            scope: "local"

                        }),

                    TIMEOUT_ENCERRAMENTO

                );

            }

        } catch {

            // A indisponibilidade do servidor
            // nao impede a limpeza local.

        } finally {

            removerDadosSessao();

            estado.administrador = null;

            estado.usuarioId = null;

            estado.supabase = null;

            estado.inicializado = false;

            estado.processando = false;

            estado.validandoSessao = false;

            estado.ultimaValidacao = 0;

            limparDados();

            voltarLogin();

        }

    }


    /* ======================================================
       70. ENCERRAMENTO LOCAL POR EVENTO DE AUTH

       Nao executar novas operacoes assincronas
       dentro do callback de autenticacao.

       Evitar bloqueios internos da biblioteca.
       ====================================================== */

    function encerrarSessaoLocal(

        mensagem = "Sessão encerrada."

    ) {

        if (estado.encerrando) {

            return;

        }

        estado.encerrando = true;

        estado.geracao += 1;

        estado.autorizado = false;

        cancelarRequisicao();

        pararMonitoramentoSessao();

        estado.armazenamento?.bloquear();

        bloquearInterface(mensagem);

        removerDadosSessao();

        setTimeout(

            () => {

                cancelarObservacaoAuth();

                void pararRenovacaoAutomatica();

                voltarLogin();

            },

            0

        );

    }


    /* ======================================================
       71. OBSERVAR EVENTOS DE AUTENTICACAO

       A renovacao de um token nao concede
       novas permissoes administrativas.

       A autorizacao continua sendo validada
       pelo servidor.
       ====================================================== */

    function observarAutenticacao() {

        if (!estado.supabase) {

            return;

        }

        cancelarObservacaoAuth();

        const { data } =

            estado.supabase.auth.onAuthStateChange(

                (evento, sessao) => {

                    if (estado.encerrando) {

                        return;

                    }

                    if (evento === "SIGNED_OUT") {

                        encerrarSessaoLocal(

                            "Sessão encerrada."

                        );

                        return;

                    }

                    if (

                        evento === "TOKEN_REFRESHED" ||

                        evento === "USER_UPDATED" ||

                        evento === "SIGNED_IN"

                    ) {

                        if (

                            estado.usuarioId &&

                            sessao?.user?.id !==
                                estado.usuarioId

                        ) {

                            encerrarSessaoLocal(

                                "A identidade administrativa foi alterada."

                            );

                            return;

                        }

                        if (

                            evento === "TOKEN_REFRESHED" ||

                            evento === "USER_UPDATED"

                        ) {

                            estado.ultimaValidacao = 0;

                            setTimeout(

                                () => {

                                    if (

                                        !estado.encerrando &&

                                        !estado.processando &&

                                        !document.hidden

                                    ) {

                                        void revalidarSessao(

                                            true

                                        );

                                    }

                                },

                                0

                            );

                        }

                    }

                }

            );

        estado.assinaturaAuth =

            data?.subscription || null;

    }


    /* ======================================================
       72. PROTECAO AO OCULTAR A PAGINA

       Ocultar o painel quando a aba deixar
       de estar visivel.

       Revalidar o acesso quando o
       administrador retornar.
       ====================================================== */

    function protegerPaginaOculta() {

        estado.paginaVisivel =

            !document.hidden;

        if (

            !estado.inicializado ||

            estado.encerrando

        ) {

            return;

        }

        if (document.hidden) {

            if (DOM.aplicacao) {

                DOM.aplicacao.hidden = true;

            }

            if (DOM.validacao) {

                DOM.validacao.hidden = false;

            }

            if (DOM.statusValidacao) {

                DOM.statusValidacao.textContent =

                    "Acesso temporariamente oculto.";

            }

            estado.ultimaValidacao = 0;

            return;

        }

        if (

            estado.processando ||

            estado.validandoSessao

        ) {

            return;

        }

        void revalidarSessao(true);

    }


    /* ======================================================
       73. PROTEGER SAIDA DA PAGINA

       Impedir que uma resposta atrasada
       restaure informacoes administrativas.

       Preservar a sessao para uma navegacao
       autorizada dentro da mesma aba.
       ====================================================== */

    function protegerSaidaPagina() {

        estado.geracao += 1;

        cancelarRequisicao();

        pararMonitoramentoSessao();

        cancelarObservacaoAuth();

        estado.armazenamento?.bloquear();

        if (DOM.aplicacao) {

            DOM.aplicacao.hidden = true;

        }

        limparDados();

    }


    /* ======================================================
       74. PROTEGER RESTAURACAO PELO CACHE

       Nao confiar em uma interface restaurada
       pelo cache de navegacao do navegador.
       ====================================================== */

    function protegerRestauracaoPagina(evento) {

        if (evento.persisted) {

            bloquearInterface(

                "Revalidando sessão administrativa..."

            );

            window.location.reload();

        }

    }


    /* ======================================================
       75. TRADUZIR ERROS ADMINISTRATIVOS

       Nao apresentar respostas brutas,
       tokens, dados internos ou detalhes
       desnecessarios do servidor.
       ====================================================== */

    function traduzirErro(erro) {

        switch (erro?.message) {

            case "SESSAO_INVALIDA":

                return "Sua sessão não é mais válida. Entre novamente.";

            case "SESSAO_EXPIRADA":

                return "Sua sessão expirou. Entre novamente.";

            case "SESSAO_ENCERRADA":

                return "A sessão administrativa foi encerrada.";

            case "ACESSO_NEGADO":

                return "Acesso administrativo não autorizado.";

            case "IDENTIDADE_ALTERADA":

                return "A identidade administrativa foi alterada.";

            case "API_INDISPONIVEL":

                return "O serviço administrativo está temporariamente indisponível.";

            case "FALHA_CONEXAO":

                return "Não foi possível conectar ao serviço administrativo.";

            case "TEMPO_ESGOTADO":

                return "A consulta excedeu o tempo limite. Tente novamente.";

            case "RESPOSTA_INVALIDA":

                return "A resposta do servidor não é compatível com esta versão.";

            case "LIMITE_REQUISICOES":

                return "Limite de consultas atingido. Aguarde antes de atualizar.";

            case "REGISTRO_INVALIDO":

                return "Um registro retornado pelo servidor precisa ser revisado.";

            case "REGISTRO_FINANCEIRO_INVALIDO":

                return "Não foi possível validar os dados financeiros recebidos.";

            case "CONTROLE_FINANCEIRO_INVALIDO":

                return "A configuração financeira retornada pelo servidor é incompatível com este ambiente.";

            case "CONSULTA_EM_ANDAMENTO":

                return "Já existe uma consulta em andamento.";

            case "ACAO_NAO_PERMITIDA":

                return "Esta operação não está disponível no painel administrativo.";

            case "PAGINA_INVALIDA":

                return "A página solicitada não está disponível.";

            case "CONFIGURACAO_AUSENTE":

            case "CONFIGURACAO_INVALIDA":

            case "CHAVE_PUBLICA_INVALIDA":

            case "VERSAO_INCOMPATIVEL":

            case "URL_INVALIDA":

                return "A configuração administrativa precisa ser revisada.";

            case "AMBIENTE_INVALIDO":

                return "Ambiente administrativo não autorizado.";

            case "ADMIN_PRODUCAO_INDISPONIVEL":

                return "O painel administrativo de produção ainda não está integrado.";

            case "ARMAZENAMENTO_INDISPONIVEL":

                return "O navegador não permite armazenar a sessão temporária.";

            case "BIBLIOTECA_INDISPONIVEL":

                return "Não foi possível carregar o serviço de autenticação.";

            case "INTERFACE_INVALIDA":

                return "A estrutura da interface administrativa precisa ser revisada.";

            case "OPERACAO_CANCELADA":

                return "A consulta foi interrompida.";

            default:

                return "Não foi possível concluir a operação administrativa.";

        }

    }


    /* ======================================================
       76. IDENTIFICAR ERROS CRITICOS DE SESSAO
       ====================================================== */

    function erroCriticoSessao(erro) {

        const codigos = [

            "SESSAO_INVALIDA",

            "SESSAO_EXPIRADA",

            "SESSAO_ENCERRADA",

            "ACESSO_NEGADO",

            "IDENTIDADE_ALTERADA"

        ];

        return codigos.includes(

            erro?.message

        );

    }


    /* ======================================================
       77. TRATAR ERROS ADMINISTRATIVOS
       ====================================================== */

    async function tratarErro(erro) {

        if (estado.encerrando) {

            return;

        }

        if (

            erro?.message === "OPERACAO_CANCELADA"

        ) {

            return;

        }

        if (erroCriticoSessao(erro)) {

            await encerrarSessao(

                traduzirErro(erro)

            );

            return;

        }

        if (

            erro?.message ===
                "CONTROLE_FINANCEIRO_INVALIDO"

        ) {

            await encerrarSessao(

                traduzirErro(erro)

            );

            return;

        }

        informar(

            traduzirErro(erro),

            "erro"

        );

    }


    /* ======================================================
       78. TRATAR FALHAS DE INICIALIZACAO

       Nenhum dado administrativo deve ser
       apresentado quando a inicializacao falhar.
       ====================================================== */

    async function tratarFalhaInicializacao(erro) {

        if (estado.encerrando) {

            return;

        }

        if (

            erroCriticoSessao(erro) &&

            estado.configuracao

        ) {

            await encerrarSessao(

                traduzirErro(erro)

            );

            return;

        }

        estado.geracao += 1;

        estado.inicializado = false;

        estado.autorizado = false;

        cancelarRequisicao();

        pararMonitoramentoSessao();

        cancelarObservacaoAuth();

        estado.armazenamento?.bloquear();

        bloquearInterface(

            traduzirErro(erro)

        );

        await pararRenovacaoAutomatica();

        removerDadosSessao();

        estado.supabase = null;

        if (!DOM.statusValidacao) {

            const mensagem =

                document.getElementById(

                    "status-validacao"

                );

            if (mensagem) {

                mensagem.textContent =

                    traduzirErro(erro);

            }

        }

    }


    /* ======================================================
       FIM DO BLOCO 02/03

       CONTINUACAO NO BLOCO 03:

       - Renderizacao segura das tabelas.
       - Dashboard.
       - Indicadores gerenciais.
       - Listagem de solicitacoes.
       - Listagem de clientes.
       - Controle financeiro.
       - Filtro de pagamentos Pix.
       - Pesquisa.
       - Paginacao.
       - Navegacao administrativa.
       - Eventos da interface.
       - Inicializacao completa.

       NAO FECHAR A FUNCAO PRINCIPAL NESTE BLOCO.

       ====================================================== */
     /* ======================================================
       CASA CONTABIL
       ARQUIVO: admin.js
       VERSAO: 1.1.0
       ETAPA: 11
       BLOCO: 03/03

       GESTAO ADMINISTRATIVA

       - Dashboard.
       - Indicadores gerenciais.
       - Solicitacoes.
       - Clientes.
       - Financeiro.
       - Pagamentos Pix.
       - Pesquisa.
       - Paginacao.
       - Navegacao.
       - Eventos.
       - Inicializacao.

       ====================================================== */


    /* ======================================================
       79. CRIAR CELULA DE TABELA

       Utilizar exclusivamente elementos DOM.

       Nao utilizar innerHTML com dados
       retornados pelo servidor.
       ====================================================== */

    function criarCelula(

        valor,

        classe = ""

    ) {

        const celula = document.createElement("td");

        celula.textContent = String(

            valor ?? "—"

        );

        if (classe) {

            celula.classList.add(classe);

        }

        return celula;

    }


    /* ======================================================
       80. CRIAR CELULA DE SITUACAO
       ====================================================== */

    function criarCelulaStatus(valor) {

        const celula = document.createElement("td");

        const status = document.createElement("span");

        status.className = "status-badge";

        status.textContent = formatarStatus(valor);

        if (

            typeof valor === "string" &&

            Object.hasOwn(STATUS, valor)

        ) {

            status.dataset.status = valor;

            status.classList.add(

                `status-${valor}`

            );

        } else {

            status.dataset.status = "desconhecido";

        }

        celula.appendChild(status);

        return celula;

    }


    /* ======================================================
       81. CRIAR LINHA INFORMATIVA

       Utilizada para estados vazios,
       carregamento e indisponibilidade.
       ====================================================== */

    function criarLinhaInformativa(

        texto,

        quantidadeColunas = 1

    ) {

        const linha = document.createElement("tr");

        const celula = document.createElement("td");

        celula.colSpan = Math.max(

            1,

            quantidadeColunas

        );

        celula.className = "tabela-mensagem";

        celula.textContent = texto;

        linha.appendChild(celula);

        return linha;

    }


    /* ======================================================
       82. CRIAR LINHA DE REGISTRO
       ====================================================== */

    function criarLinhaRegistro(

        registro,

        colunas

    ) {

        const linha = document.createElement("tr");

        for (const [campo] of colunas) {

            if (campo === "status") {

                linha.appendChild(

                    criarCelulaStatus(

                        registro[campo]

                    )

                );

                continue;

            }

            const valor = formatarCampo(

                campo,

                registro[campo]

            );

            const classe =

                campo.endsWith("_centavos")

                    ? "valor-monetario"

                    : "";

            const celula = criarCelula(

                valor,

                classe

            );

            if (

                campo === "id" ||

                campo === "protocolo" ||

                campo === "solicitacao_id" ||

                campo === "cliente_id"

            ) {

                celula.classList.add(

                    "identificador-registro"

                );

            }

            linha.appendChild(celula);

        }

        return linha;

    }


    /* ======================================================
       83. RENDERIZAR CABECALHO DA TABELA
       ====================================================== */

    function renderizarCabecalho(colunas) {

        if (!DOM.cabecalhoTabela) {

            return;

        }

        const linha = document.createElement("tr");

        for (const [, titulo] of colunas) {

            const coluna = document.createElement("th");

            coluna.scope = "col";

            coluna.textContent = titulo;

            linha.appendChild(coluna);

        }

        DOM.cabecalhoTabela.replaceChildren(

            linha

        );

    }


    /* ======================================================
       84. RENDERIZAR TABELA GENERICA
       ====================================================== */

    function renderizarTabela(

        corpo,

        registros,

        colunas,

        mensagemVazia = "Nenhum registro encontrado."

    ) {

        if (!corpo) {

            return;

        }

        const fragmento =

            document.createDocumentFragment();

        if (!registros.length) {

            fragmento.appendChild(

                criarLinhaInformativa(

                    mensagemVazia,

                    colunas.length

                )

            );

        } else {

            for (const registro of registros) {

                fragmento.appendChild(

                    criarLinhaRegistro(

                        registro,

                        colunas

                    )

                );

            }

        }

        corpo.replaceChildren(fragmento);

    }


    /* ======================================================
       85. APRESENTAR CARREGAMENTO DA TABELA
       ====================================================== */

    function apresentarCarregamentoTabela() {

        const pagina = PAGINAS[estado.paginaAtual];

        if (!pagina?.colunas) {

            return;

        }

        renderizarCabecalho(

            pagina.colunas

        );

        DOM.corpoTabela.replaceChildren(

            criarLinhaInformativa(

                "Consultando registros no servidor...",

                pagina.colunas.length

            )

        );

        DOM.totalRegistros.textContent = "—";

        DOM.informacaoPagina.textContent = "—";

    }


    /* ======================================================
       86. APRESENTAR ERRO NA TABELA
       ====================================================== */

    function apresentarErroTabela() {

        const pagina = PAGINAS[estado.paginaAtual];

        if (!pagina?.colunas) {

            return;

        }

        renderizarCabecalho(

            pagina.colunas

        );

        DOM.corpoTabela.replaceChildren(

            criarLinhaInformativa(

                "Não foi possível consultar os registros. Utilize a opção Atualizar dados.",

                pagina.colunas.length

            )

        );

        DOM.totalRegistros.textContent = "—";

        DOM.informacaoPagina.textContent = "—";

    }


    /* ======================================================
       87. RENDERIZAR INDICADORES DO DASHBOARD
       ====================================================== */

    function renderizarIndicadores(indicadores) {

        limparIndicadores();

        estado.indicadores = indicadores;

        for (

            const [campo, id]

            of Object.entries(INDICADORES)

        ) {

            const elemento = el(id);

            if (!elemento) {

                continue;

            }

            elemento.textContent =

                formatarNumero(

                    indicadores[campo]

                );

        }

        /*
         * Os indicadores complementares
         * permanecem indisponiveis.
         *
         * Nao utilizar valores de teste
         * como faturamento real.
         */

        for (

            const indicador

            of Object.values(

                INDICADORES_COMPLEMENTARES

            )

        ) {

            const elemento = el(indicador.id);

            if (!elemento) {

                continue;

            }

            elemento.textContent = "—";

            elemento.dataset.status =

                "indisponivel";

            elemento.title =

                "Indicador aguardando integração com o servidor.";

        }

    }


    /* ======================================================
       88. COLUNAS DAS SOLICITACOES RECENTES

       Estas colunas deverao corresponder
       ao cabecalho do admin.html.
       ====================================================== */

    const COLUNAS_RECENTES = Object.freeze([

        ["protocolo", "Protocolo"],

        ["perfil_cliente", "Perfil"],

        ["status", "Situação"],

        ["valor_avulso_centavos", "Valor avulso"],

        ["criado_em", "Recebimento"]

    ]);


    /* ======================================================
       89. VALIDAR SOLICITACOES RECENTES

       A ausencia do campo nao significa
       ausencia de solicitacoes.
       ====================================================== */

    function validarSolicitacoesRecentes(resposta) {

        const registros =

            resposta.solicitacoes_recentes;

        if (registros === undefined) {

            return null;

        }

        if (

            !Array.isArray(registros) ||

            registros.length > LIMITE_PAGINA

        ) {

            throw criarErro(

                "RESPOSTA_INVALIDA"

            );

        }

        return normalizarRegistros(

            "solicitacoes",

            registros,

            COLUNAS_RECENTES

        );

    }


    /* ======================================================
       90. RENDERIZAR SOLICITACOES RECENTES
       ====================================================== */

    function renderizarSolicitacoesRecentes(

        registros

    ) {

        if (registros === null) {

            renderizarTabela(

                DOM.tabelaRecentes,

                [],

                COLUNAS_RECENTES,

                "Solicitações recentes não disponibilizadas nesta resposta."

            );

            return;

        }

        renderizarTabela(

            DOM.tabelaRecentes,

            registros,

            COLUNAS_RECENTES,

            "Nenhuma solicitação recente encontrada."

        );

    }


    /* ======================================================
       91. REGISTRAR ULTIMA ATUALIZACAO

       Representa o horario da consulta
       realizada pelo navegador.

       Nao representa horario de liquidacao
       ou confirmacao bancaria.
       ====================================================== */

    function registrarAtualizacao() {

        estado.ultimaAtualizacao =

            new Date().toISOString();

        if (DOM.ultimaAtualizacao) {

            DOM.ultimaAtualizacao.textContent =

                `Última consulta: ${formatarData(

                    estado.ultimaAtualizacao

                )}`;

        }

    }


    /* ======================================================
       92. CARREGAR DASHBOARD
       ====================================================== */

    async function carregarDashboard() {

        const geracaoAtual = estado.geracao;

        limparIndicadores();

        DOM.tabelaRecentes.replaceChildren(

            criarLinhaInformativa(

                "Consultando solicitações recentes...",

                COLUNAS_RECENTES.length

            )

        );

        const resposta = await consultarApi(

            "dashboard",

            1

        );

        verificarOperacaoAtiva(

            geracaoAtual

        );

        if (

            estado.paginaAtual !== "dashboard"

        ) {

            throw criarErro(

                "OPERACAO_CANCELADA"

            );

        }

        /*
         * Validar todos os dados antes
         * de atualizar a interface.
         */

        const indicadores =

            validarIndicadores(resposta);

        const recentes =

            validarSolicitacoesRecentes(

                resposta

            );

        renderizarIndicadores(

            indicadores

        );

        renderizarSolicitacoesRecentes(

            recentes

        );

        registrarAtualizacao();

        informar("");

    }


    /* ======================================================
       93. OBTER REGISTROS DA PAGINA ATUAL

       O filtro Pix e aplicado somente
       aos registros retornados nesta pagina.

       Nao representa uma consulta global.
       ====================================================== */

    function obterRegistrosPagina() {

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (

            configuracao?.filtroLocal === "pix"

        ) {

            return estado.registros.filter(

                pagamentoPix

            );

        }

        return estado.registros;

    }


    /* ======================================================
       94. FILTRAR REGISTROS POR PESQUISA

       Pesquisar somente os campos autorizados
       e apresentados na pagina atual.

       Nenhuma pesquisa e enviada ao servidor.
       ====================================================== */

    function obterRegistrosFiltrados() {

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (!configuracao?.colunas) {

            return [];

        }

        const registros =

            obterRegistrosPagina();

        const pesquisa = normalizarPesquisa(

            DOM.pesquisa?.value || ""

        );

        if (!pesquisa) {

            return registros;

        }

        return registros.filter(registro => {

            return configuracao.colunas.some(

                ([campo]) => {

                    const valorOriginal =

                        registro[campo];

                    const valorFormatado =

                        formatarCampo(

                            campo,

                            valorOriginal

                        );

                    const original =

                        normalizarPesquisa(

                            String(

                                valorOriginal ?? ""

                            )

                        );

                    const formatado =

                        normalizarPesquisa(

                            valorFormatado

                        );

                    return (

                        original.includes(pesquisa) ||

                        formatado.includes(pesquisa)

                    );

                }

            );

        });

    }


    /* ======================================================
       95. APRESENTAR AVISO DE PESQUISA

       Diferenciar:

       - Total de registros da API.
       - Registros da pagina atual.
       - Resultados da pesquisa.
       - Pagamentos Pix da pagina.
       ====================================================== */

    function apresentarAvisoPesquisa(

        quantidadeExibida,

        quantidadePagina

    ) {

        if (!DOM.avisoPesquisa) {

            return;

        }

        const pagina =

            PAGINAS[estado.paginaAtual];

        const pesquisa =

            normalizarPesquisa(

                DOM.pesquisa?.value || ""

            );

        const mensagens = [];

        if (pagina?.filtroLocal === "pix") {

            mensagens.push(

                "O filtro Pix considera somente os pagamentos retornados na página atual. O total da base inclui todos os métodos de pagamento."

            );

        }

        if (pesquisa) {

            mensagens.push(

                `Pesquisa nesta página: ${formatarNumero(

                    quantidadeExibida

                )} de ${formatarNumero(

                    quantidadePagina

                )} registros.`

            );

        } else {

            mensagens.push(

                "A pesquisa é limitada aos registros da página atual."

            );

        }

        DOM.avisoPesquisa.textContent =

            mensagens.join(" ");

        DOM.avisoPesquisa.hidden = false;

    }


    /* ======================================================
       96. ATUALIZAR INFORMACOES DE PAGINACAO
       ====================================================== */

    function atualizarPaginacao() {

        const totalPaginas =

            obterTotalPaginas();

        const paginaAtual =

            estado.numeroPagina;

        const limiteNavegacao =

            Math.min(

                totalPaginas,

                LIMITE_PAGINAS

            );

        if (DOM.informacaoPagina) {

            DOM.informacaoPagina.textContent =

                `Página ${formatarNumero(

                    paginaAtual

                )} de ${formatarNumero(

                    limiteNavegacao

                )}`;

        }

        if (

            totalPaginas > LIMITE_PAGINAS &&

            DOM.informacaoPagina

        ) {

            DOM.informacaoPagina.textContent +=

                " — limite de navegação atingível";

        }

        atualizarControles();

    }


    /* ======================================================
       97. RENDERIZAR LISTAGEM ATUAL
       ====================================================== */

    function renderizarListagemAtual() {

        if (

            !estado.autorizado ||

            estado.encerrando

        ) {

            return;

        }

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (

            configuracao?.tipo !== "listagem"

        ) {

            return;

        }

        const registrosPagina =

            obterRegistrosPagina();

        const registrosFiltrados =

            obterRegistrosFiltrados();

        const pesquisa =

            normalizarPesquisa(

                DOM.pesquisa?.value || ""

            );

        let mensagemVazia =

            "Nenhum registro encontrado.";

        if (pesquisa) {

            mensagemVazia =

                "Nenhum resultado encontrado nesta página para a pesquisa informada.";

        } else if (

            configuracao.filtroLocal === "pix"

        ) {

            mensagemVazia =

                "Nenhum pagamento identificado como Pix nesta página. Consulte as demais páginas.";

        }

        renderizarCabecalho(

            configuracao.colunas

        );

        renderizarTabela(

            DOM.corpoTabela,

            registrosFiltrados,

            configuracao.colunas,

            mensagemVazia

        );

        if (DOM.totalRegistros) {

            if (

                configuracao.filtroLocal === "pix"

            ) {

                DOM.totalRegistros.textContent =

                    `${formatarNumero(

                        registrosFiltrados.length

                    )} Pix exibidos | ${formatarNumero(

                        estado.totalRegistros

                    )} pagamentos na base`;

            } else {

                DOM.totalRegistros.textContent =

                    `${formatarNumero(

                        registrosFiltrados.length

                    )} exibidos | ${formatarNumero(

                        estado.totalRegistros

                    )} registros na base`;

            }

        }

        apresentarAvisoPesquisa(

            registrosFiltrados.length,

            registrosPagina.length

        );

        atualizarPaginacao();

    }


    /* ======================================================
       98. CARREGAR LISTAGEM ADMINISTRATIVA
       ====================================================== */

    async function carregarListagem(

        numeroPagina = 1,

        permitirCorrecaoPagina = true

    ) {

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (

            !configuracao ||

            configuracao.tipo !== "listagem" ||

            !configuracao.implementado

        ) {

            throw criarErro(

                "ACAO_NAO_PERMITIDA"

            );

        }

        if (!paginaValida(numeroPagina)) {

            throw criarErro(

                "PAGINA_INVALIDA"

            );

        }

        const geracaoAtual = estado.geracao;

        const paginaAtual = estado.paginaAtual;

        estado.registros = [];

        estado.totalRegistros = 0;

        estado.numeroPagina = numeroPagina;

        apresentarCarregamentoTabela();

        const resposta = await consultarApi(

            configuracao.acao,

            numeroPagina

        );

        verificarOperacaoAtiva(

            geracaoAtual

        );

        if (

            estado.paginaAtual !== paginaAtual

        ) {

            throw criarErro(

                "OPERACAO_CANCELADA"

            );

        }

        const listagem = validarListagem(

            resposta,

            numeroPagina

        );

        const totalPaginas = Math.max(

            1,

            Math.ceil(

                listagem.total / LIMITE_PAGINA

            )

        );

        /*
         * Caso a quantidade de registros tenha
         * diminuido, retornar a ultima pagina valida.
         *
         * Permitir apenas uma correcao automatica.
         */

        if (numeroPagina > totalPaginas) {

            if (!permitirCorrecaoPagina) {

                throw criarErro(

                    "PAGINA_INVALIDA"

                );

            }

            return await carregarListagem(

                Math.min(

                    totalPaginas,

                    LIMITE_PAGINAS

                ),

                false

            );

        }

        const registros = normalizarRegistros(

            configuracao.acao,

            listagem.dados,

            configuracao.colunas

        );

        estado.registros = registros;

        estado.totalRegistros = listagem.total;

        estado.numeroPagina = listagem.pagina;

        renderizarListagemAtual();

        registrarAtualizacao();

        informar("");

    }


    /* ======================================================
       99. APRESENTAR ESTRUTURA DA PAGINA
       ====================================================== */

    function apresentarEstruturaPagina(pagina) {

        const configuracao = PAGINAS[pagina];

        ocultarPaginas();

        atualizarTituloPagina(pagina);

        if (

            configuracao.tipo === "dashboard"

        ) {

            DOM.dashboard.hidden = false;

            return;

        }

        if (

            configuracao.tipo === "listagem"

        ) {

            DOM.tituloListagem.textContent =

                configuracao.titulo;

            DOM.descricaoListagem.textContent =

                configuracao.descricao;

            if (

                configuracao.acao === "financeiro"

            ) {

                DOM.descricaoListagem.textContent +=

                    " — registros de homologação.";

            }

            DOM.pesquisa.placeholder =

                "Pesquisar nesta página";

            DOM.pesquisa.setAttribute(

                "aria-label",

                "Pesquisar registros da página atual"

            );

            DOM.listagem.hidden = false;

            return;

        }

        apresentarModuloIndisponivel(pagina);

    }


    /* ======================================================
       100. RESTAURAR INTERFACE AUTORIZADA

       Corrigir a restauracao da interface
       quando uma consulta termina apos
       a troca de aba.
       ====================================================== */

    async function restaurarInterface() {

        if (

            !estado.inicializado ||

            !estado.autorizado ||

            estado.encerrando ||

            estado.processando ||

            estado.validandoSessao ||

            document.hidden

        ) {

            return;

        }

        if (

            DOM.aplicacao.hidden ||

            Date.now() - estado.ultimaValidacao >=

                INTERVALO_VALIDACAO_SESSAO

        ) {

            await revalidarSessao(true);

        }

    }


    /* ======================================================
       101. EXECUTAR CONSULTA DA PAGINA ATUAL
       ====================================================== */

    async function consultarPaginaAtual(

        numeroPagina = estado.numeroPagina

    ) {

        if (

            !estado.inicializado ||

            !estado.autorizado ||

            estado.encerrando ||

            estado.processando ||

            estado.validandoSessao ||

            document.hidden

        ) {

            return;

        }

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (!configuracao?.implementado) {

            apresentarModuloIndisponivel(

                estado.paginaAtual

            );

            return;

        }

        /*
         * Evitar limpar os dados da interface
         * quando o servidor ainda estiver
         * limitando novas requisicoes.
         */

        try {

            verificarLimiteConsultas();

        } catch (erro) {

            await tratarErro(erro);

            return;

        }

        const geracaoAtual = estado.geracao;

        definirProcessamento(true);

        informar(

            "Consultando dados administrativos...",

            "info"

        );

        try {

            if (

                configuracao.tipo === "dashboard"

            ) {

                await carregarDashboard();

            } else if (

                configuracao.tipo === "listagem"

            ) {

                await carregarListagem(

                    numeroPagina

                );

            }

            verificarOperacaoAtiva(

                geracaoAtual

            );

        } catch (erro) {

            if (

                !estado.encerrando &&

                geracaoAtual === estado.geracao

            ) {

                estado.registros = [];

                estado.totalRegistros = 0;

                estado.ultimaAtualizacao = null;

                DOM.ultimaAtualizacao.textContent =

                    "Consulta não concluída";

                if (

                    configuracao.tipo === "dashboard"

                ) {

                    limparIndicadores();

                    DOM.tabelaRecentes.replaceChildren(

                        criarLinhaInformativa(

                            "Não foi possível consultar as solicitações recentes.",

                            COLUNAS_RECENTES.length

                        )

                    );

                } else {

                    apresentarErroTabela();

                }

                await tratarErro(erro);

            }

        } finally {

            if (

                geracaoAtual === estado.geracao &&

                !estado.encerrando

            ) {

                definirProcessamento(false);

                await restaurarInterface();

            }

        }

    }


    /* ======================================================
       102. NAVEGAR ENTRE MODULOS

       Nao utilizar nomes arbitrarios
       recebidos por parametros da URL.
       ====================================================== */

    async function navegarPagina(

        pagina,

        forcar = false

    ) {

        if (

            !estado.inicializado ||

            !estado.autorizado ||

            estado.encerrando ||

            estado.processando ||

            estado.validandoSessao ||

            document.hidden

        ) {

            return;

        }

        if (

            typeof pagina !== "string" ||

            !Object.hasOwn(PAGINAS, pagina)

        ) {

            informar(

                "Módulo administrativo não reconhecido.",

                "aviso"

            );

            return;

        }

        if (

            pagina === estado.paginaAtual &&

            !forcar

        ) {

            fecharMenu();

            return;

        }

        estado.geracao += 1;

        cancelarRequisicao();

        limparDados();

        informar("");

        estado.paginaAtual = pagina;

        estado.numeroPagina = 1;

        apresentarEstruturaPagina(pagina);

        fecharMenu();

        atualizarControles();

        const configuracao = PAGINAS[pagina];

        if (!configuracao.implementado) {

            return;

        }

        await consultarPaginaAtual(1);

    }


    /* ======================================================
       103. ATUALIZAR DADOS MANUALMENTE
       ====================================================== */

    async function atualizarDados() {

        if (

            !estado.autorizado ||

            estado.processando ||

            estado.validandoSessao ||

            estado.encerrando

        ) {

            return;

        }

        await consultarPaginaAtual(

            estado.numeroPagina

        );

    }


    /* ======================================================
       104. AVANCAR PAGINA
       ====================================================== */

    async function avancarPagina() {

        if (

            !estado.autorizado ||

            estado.processando ||

            estado.validandoSessao ||

            estado.encerrando

        ) {

            return;

        }

        const proximaPagina =

            estado.numeroPagina + 1;

        if (

            !paginaValida(proximaPagina) ||

            proximaPagina > obterTotalPaginas()

        ) {

            return;

        }

        await consultarPaginaAtual(

            proximaPagina

        );

    }


    /* ======================================================
       105. RETORNAR PAGINA
       ====================================================== */

    async function retornarPagina() {

        if (

            !estado.autorizado ||

            estado.processando ||

            estado.validandoSessao ||

            estado.encerrando

        ) {

            return;

        }

        const paginaAnterior =

            estado.numeroPagina - 1;

        if (!paginaValida(paginaAnterior)) {

            return;

        }

        await consultarPaginaAtual(

            paginaAnterior

        );

    }


    /* ======================================================
       106. PESQUISA ADMINISTRATIVA

       Nao realizar requisicoes a cada
       caractere digitado.

       O filtro utiliza apenas os dados
       ja carregados na pagina atual.
       ====================================================== */

    function pesquisarRegistros() {

        if (

            !estado.autorizado ||

            estado.processando ||

            estado.validandoSessao ||

            estado.encerrando

        ) {

            return;

        }

        const configuracao =

            PAGINAS[estado.paginaAtual];

        if (

            configuracao?.tipo !== "listagem"

        ) {

            return;

        }

        renderizarListagemAtual();

    }


    /* ======================================================
       107. VALIDAR MENU ADMINISTRATIVO
       ====================================================== */

    function validarMenu() {

        const itens = Array.from(

            DOM.menu.querySelectorAll(

                "[data-pagina]"

            )

        );

        const obrigatorios = [

            "dashboard",

            "solicitacoes",

            "clientes",

            "financeiro"

        ];

        const encontrados = new Set();

        for (const item of itens) {

            const pagina = item.dataset.pagina;

            if (

                !Object.hasOwn(PAGINAS, pagina)

            ) {

                throw criarErro(

                    "INTERFACE_INVALIDA"

                );

            }

            if (encontrados.has(pagina)) {

                throw criarErro(

                    "INTERFACE_INVALIDA"

                );

            }

            encontrados.add(pagina);

            if (item.tagName === "BUTTON") {

                item.type = "button";

            }

        }

        for (const pagina of obrigatorios) {

            if (!encontrados.has(pagina)) {

                throw criarErro(

                    "INTERFACE_INVALIDA"

                );

            }

        }

    }


    /* ======================================================
       108. CONFIGURAR EVENTOS DO MENU
       ====================================================== */

    function configurarEventosMenu() {

        DOM.menu.addEventListener(

            "click",

            evento => {

                const alvo = evento.target;

                if (!(alvo instanceof Element)) {

                    return;

                }

                const item = alvo.closest(

                    "[data-pagina]"

                );

                if (

                    !item ||

                    !DOM.menu.contains(item)

                ) {

                    return;

                }

                evento.preventDefault();

                if (

                    item.disabled ||

                    !estado.autorizado ||

                    estado.processando ||

                    estado.validandoSessao ||

                    estado.encerrando

                ) {

                    return;

                }

                void navegarPagina(

                    item.dataset.pagina

                );

            }

        );

        DOM.alternarMenu.addEventListener(

            "click",

            alternarMenu

        );

        document.addEventListener(

            "keydown",

            evento => {

                if (evento.key === "Escape") {

                    const aberto =

                        DOM.menu.classList.contains(

                            "aberto"

                        );

                    fecharMenu();

                    if (

                        aberto &&

                        !DOM.alternarMenu.disabled

                    ) {

                        DOM.alternarMenu.focus();

                    }

                }

            }

        );

        document.addEventListener(

            "click",

            evento => {

                if (

                    !DOM.menu.classList.contains(

                        "aberto"

                    )

                ) {

                    return;

                }

                const alvo = evento.target;

                if (!(alvo instanceof Node)) {

                    return;

                }

                if (

                    !DOM.menu.contains(alvo) &&

                    !DOM.alternarMenu.contains(alvo)

                ) {

                    fecharMenu();

                }

            }

        );

    }


    /* ======================================================
       109. CONFIGURAR EVENTOS DA INTERFACE
       ====================================================== */

    function configurarEventosInterface() {

        configurarEventosMenu();

        DOM.atualizar.addEventListener(

            "click",

            () => {

                void atualizarDados();

            }

        );

        DOM.sair.addEventListener(

            "click",

            () => {

                void encerrarSessao(

                    "Encerrando acesso administrativo..."

                );

            }

        );

        DOM.anterior.addEventListener(

            "click",

            () => {

                void retornarPagina();

            }

        );

        DOM.proxima.addEventListener(

            "click",

            () => {

                void avancarPagina();

            }

        );

        DOM.pesquisa.addEventListener(

            "input",

            pesquisarRegistros

        );

        if (DOM.botaoVoltarDashboard) {

            DOM.botaoVoltarDashboard.addEventListener(

                "click",

                evento => {

                    evento.preventDefault();

                    void navegarPagina(

                        "dashboard"

                    );

                }

            );

        }

        if (DOM.botaoVoltarLogin) {

            DOM.botaoVoltarLogin.addEventListener(

                "click",

                evento => {

                    evento.preventDefault();

                    if (estado.supabase) {

                        void encerrarSessao();

                    } else if (

                        estado.configuracao?.loginUrl

                    ) {

                        voltarLogin();

                    } else {

                        /*
                         * Retorno local de emergencia.
                         * Nao utilizar destinos externos.
                         */

                        window.location.replace(

                            new URL(

                                "./login.html",

                                window.location.href

                            ).href

                        );

                    }

                }

            );

        }

    }


    /* ======================================================
       110. CONFIGURAR EVENTOS DE SEGURANCA
       ====================================================== */

    function configurarEventosSeguranca() {

        document.addEventListener(

            "visibilitychange",

            protegerPaginaOculta

        );

        window.addEventListener(

            "pagehide",

            protegerSaidaPagina

        );

        window.addEventListener(

            "pageshow",

            protegerRestauracaoPagina

        );

        window.addEventListener(

            "offline",

            () => {

                if (

                    !estado.autorizado ||

                    estado.encerrando

                ) {

                    return;

                }

                estado.ultimaValidacao = 0;

                apresentarStatusSessao(

                    "Conexão indisponível",

                    "aviso"

                );

                informar(

                    "Conexão com a internet indisponível. Não é possível atualizar os registros.",

                    "aviso"

                );

            }

        );

        window.addEventListener(

            "online",

            () => {

                if (

                    !estado.autorizado ||

                    estado.encerrando

                ) {

                    return;

                }

                estado.ultimaValidacao = 0;

                void restaurarInterface();

            }

        );

        /*
         * Evitar impressao acidental
         * de dados administrativos.
         *
         * O admin.html e o CSS deverao
         * complementar esta protecao.
         *
         * Isso nao impede capturas de tela.
         */

        window.addEventListener(

            "beforeprint",

            () => {

                if (DOM.aplicacao) {

                    DOM.aplicacao.hidden = true;

                }

                if (DOM.validacao) {

                    DOM.validacao.hidden = false;

                }

                if (DOM.statusValidacao) {

                    DOM.statusValidacao.textContent =

                        "Impressão administrativa indisponível.";

                }

            }

        );

        window.addEventListener(

            "afterprint",

            () => {

                void restaurarInterface();

            }

        );

    }


    /* ======================================================
       111. CONFIGURAR PROTECAO CONTRA FORMULARIOS

       O painel atual e exclusivamente
       destinado a consultas administrativas.

       Nao permitir envios convencionais
       de formularios nao implementados.
       ====================================================== */

    function configurarProtecaoFormularios() {

        DOM.aplicacao.addEventListener(

            "submit",

            evento => {

                evento.preventDefault();

            }

        );

    }


    /* ======================================================
       112. PREPARAR INTERFACE INICIAL
       ====================================================== */

    function prepararInterfaceInicial() {

        DOM.aplicacao.hidden = true;

        DOM.validacao.hidden = false;

        DOM.statusValidacao.textContent =

            "Preparando ambiente administrativo...";

        DOM.nomeAdministrador.textContent =

            "Administrador";

        estado.paginaAtual = "dashboard";

        estado.numeroPagina = 1;

        limparDados();

        ocultarPaginas();

        fecharMenu();

        informar("");

        apresentarAmbiente();

        apresentarStatusSessao(

            "Aguardando autorização",

            "validando"

        );

        atualizarControles();

    }


    /* ======================================================
       113. LIBERAR INTERFACE ADMINISTRATIVA

       Somente apos autorizacao do servidor.
       ====================================================== */

    function liberarInterfaceAdministrativa() {

        if (

            !estado.autorizado ||

            !estado.administrador ||

            estado.encerrando

        ) {

            throw criarErro(

                "ACESSO_NEGADO"

            );

        }

        estado.inicializado = true;

        DOM.nomeAdministrador.textContent =

            estado.administrador.nome;

        apresentarAmbiente();

        apresentarStatusSessao(

            "Sessão administrativa autorizada",

            "autorizado"

        );

        if (document.hidden) {

            DOM.aplicacao.hidden = true;

            DOM.validacao.hidden = false;

            DOM.statusValidacao.textContent =

                "Aguardando retorno à página administrativa.";

            estado.ultimaValidacao = 0;

        } else {

            DOM.validacao.hidden = true;

            DOM.aplicacao.hidden = false;

        }

        atualizarControles();

    }


    /* ======================================================
       114. VERIFICAR EXISTENCIA DA SESSAO

       Nao criar uma sessao administrativa
       automaticamente.

       O acesso deve ser iniciado pelo login.js.
       ====================================================== */

    function verificarSessaoArmazenada() {

        const chave =

            estado.configuracao.chaveSessao;

        let sessao;

        try {

            sessao = sessionStorage.getItem(

                chave

            );

        } catch {

            throw criarErro(

                "ARMAZENAMENTO_INDISPONIVEL"

            );

        }

        if (!sessao) {

            throw criarErro(

                "SESSAO_INVALIDA"

            );

        }

        if (sessao.length > 262144) {

            throw criarErro(

                "SESSAO_INVALIDA"

            );

        }

        /*
         * A interpretacao definitiva
         * permanece com a biblioteca Supabase.
         */

    }


    /* ======================================================
       115. INICIALIZACAO PRINCIPAL

       Ordem:

       1. Carregar elementos.
       2. Validar configuracao.
       3. Validar armazenamento.
       4. Preparar interface.
       5. Configurar eventos.
       6. Verificar sessao.
       7. Criar cliente Supabase.
       8. Validar autenticacao.
       9. Validar autorizacao administrativa.
       10. Liberar interface.
       11. Iniciar monitoramento.
       12. Carregar dashboard.
       ====================================================== */

    async function inicializar() {

        if (

            estado.inicializado ||

            estado.encerrando

        ) {

            return;

        }

        try {

            /*
             * Ocultar a aplicacao antes
             * de validar toda a interface.
             */

            const aplicacaoInicial =

                document.getElementById(

                    "aplicacao"

                );

            if (aplicacaoInicial) {

                aplicacaoInicial.hidden = true;

            }

            carregarElementos();

            estado.configuracao =

                validarConfiguracao();

            validarArmazenamento();

            validarMenu();

            prepararInterfaceInicial();

            configurarEventosInterface();

            configurarEventosSeguranca();

            configurarProtecaoFormularios();

            verificarSessaoArmazenada();

            DOM.statusValidacao.textContent =

                "Carregando serviço de autenticação...";

            const geracaoAtual = estado.geracao;

            const cliente =

                await criarClienteSupabase();

            verificarOperacaoAtiva(

                geracaoAtual

            );

            estado.supabase = cliente;

            DOM.statusValidacao.textContent =

                "Validando sessão administrativa...";

            await obterSessaoAtual();

            verificarOperacaoAtiva(

                geracaoAtual

            );

            DOM.statusValidacao.textContent =

                "Consultando permissões administrativas...";

            await validarPermissaoAdministrativa();

            verificarOperacaoAtiva(

                geracaoAtual

            );

            observarAutenticacao();

            liberarInterfaceAdministrativa();

            iniciarMonitoramentoSessao();

            apresentarEstruturaPagina(

                "dashboard"

            );

            if (!document.hidden) {

                await navegarPagina(

                    "dashboard",

                    true

                );

            }

        } catch (erro) {

            await tratarFalhaInicializacao(

                erro

            );

        }

    }


    /* ======================================================
       116. CARREGAMENTO INICIAL EM ABA OCULTA

       Garantir que o dashboard seja consultado
       quando o administrador retornar a pagina
       apos uma inicializacao em segundo plano.
       ====================================================== */

    document.addEventListener(

        "visibilitychange",

        () => {

            if (

                document.hidden ||

                !estado.inicializado ||

                !estado.autorizado ||

                estado.encerrando

            ) {

                return;

            }

            void (async () => {

                if (

                    estado.processando ||

                    estado.validandoSessao

                ) {

                    return;

                }

                await restaurarInterface();

                if (

                    estado.autorizado &&

                    !estado.encerrando &&

                    !estado.processando &&

                    !estado.validandoSessao &&

                    estado.paginaAtual === "dashboard" &&

                    !estado.ultimaAtualizacao

                ) {

                    await consultarPaginaAtual(1);

                }

            })().catch(

                tratarErro

            );

        }

    );


    /* ======================================================
       117. PROTECAO DE RESTAURACAO DA INTERFACE

       A revalidacao iniciada pelo evento
       visibilitychange pode ocorrer antes
       do carregamento do dashboard.

       Observar a liberacao da interface
       para concluir a consulta inicial.
       ====================================================== */

    function observarLiberacaoInterface() {

        if (

            !DOM.aplicacao ||

            typeof MutationObserver !== "function"

        ) {

            return;

        }

        const observador = new MutationObserver(

            () => {

                if (

                    DOM.aplicacao.hidden ||

                    document.hidden ||

                    !estado.inicializado ||

                    !estado.autorizado ||

                    estado.encerrando ||

                    estado.processando ||

                    estado.validandoSessao ||

                    estado.ultimaAtualizacao ||

                    estado.paginaAtual !== "dashboard"

                ) {

                    return;

                }

                observador.disconnect();

                void consultarPaginaAtual(1);

            }

        );

        observador.observe(

            DOM.aplicacao,

            {

                attributes: true,

                attributeFilter: ["hidden"]

            }

        );

        window.addEventListener(

            "pagehide",

            () => {

                observador.disconnect();

            },

            { once: true }

        );

    }


    /* ======================================================
       118. INICIAR APLICACAO

       A configuracao central deve estar
       carregada antes deste arquivo.

       Nao expor tokens, cliente Supabase
       ou estado administrativo em window.
       ====================================================== */

    async function iniciarAplicacao() {

        await inicializar();

        if (

            estado.inicializado &&

            estado.autorizado &&

            !estado.encerrando &&

            !estado.ultimaAtualizacao &&

            document.hidden

        ) {

            observarLiberacaoInterface();

        }

    }


    /* ======================================================
       119. EXECUCAO SEGURA
       ====================================================== */

    function executarInicializacao() {

        void iniciarAplicacao().catch(

            erro => {

                void tratarFalhaInicializacao(

                    erro

                );

            }

        );

    }


    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            executarInicializacao,

            { once: true }

        );

    } else {

        executarInicializacao();

    }


    /* ======================================================
       FIM DO ADMIN.JS

       CASA CONTABIL
       VERSAO: 1.1.0
       ETAPA: 11
       BLOCOS: 03/03

       MODULOS PREPARADOS:

       01. Dashboard.
       02. Solicitacoes.
       03. Clientes.
       04. Financeiro.
       05. Pagamentos Pix.
       06. Cancelamentos.
       07. Estornos.
       08. Servicos.
       09. Configuracoes.

       CONTROLES IMPLEMENTADOS:

       - Configuracao central.
       - Autenticacao.
       - Autorizacao administrativa.
       - Controle de sessao.
       - Renovacao de tokens.
       - Validacao de respostas.
       - Controle de requisicoes.
       - Pesquisa local.
       - Paginacao.
       - Renderizacao segura.
       - Encerramento de sessao.
       - Separacao de ambientes.

       LIMITACOES ATUAIS:

       - API administrativa somente de leitura.
       - Ambiente de homologacao.
       - Nenhuma cobranca criada pelo painel.
       - Nenhum estorno executado pelo painel.
       - Nenhuma alteracao cadastral.
       - Nenhuma alteracao no banco de dados.
       - Nenhuma receita real calculada
         a partir de pagamentos de teste.
       - Pesquisa limitada a pagina atual.
       - Filtro Pix limitado a pagina atual.

       DEPENDENCIAS:

       config.js V3.4.0
       login.js V1.1.0
       login.html V1.1.0
       admin.html
       admin.css
       bright-function API V1.0.0

       SITUACAO:

       Elaboracao: concluida.
       Revisao integrada: pendente.
       Testes: pendentes.
       Integracao financeira: pendente.
       Liberacao de producao: pendente.

       ====================================================== */

})();
