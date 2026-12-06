"use strict";

/* ==========================================================
   CASA CONTABIL
   ARQUIVO: login.js
   VERSAO: 1.1.0
   ETAPA: 09

   AUTENTICACAO ADMINISTRATIVA

   OBJETIVOS:

   - Centralizar configuracoes.
   - Separar ambientes.
   - Validar autenticacao.
   - Validar permissoes administrativas.
   - Controlar sessoes temporarias.
   - Proteger credenciais.
   - Evitar requisicoes duplicadas.
   - Tratar falhas de comunicacao.

   IMPORTANTE:

   A autenticacao do usuario nao representa,
   isoladamente, autorizacao administrativa.

   A permissao deve ser validada pelo servidor.

   Nenhuma chave service_role deve ser
   disponibilizada neste arquivo.
   ========================================================== */

(() => {

    /* ======================================================
       01. CONFIGURACAO GERAL
       ====================================================== */

    const CONFIG = window.CC_CONFIG || null;

    const VERSAO = "1.1.0";

    const VERSAO_API_ADMIN = "1.0.0";

    const TIMEOUT_PADRAO = 15000;

    const TIMEOUT_AUTENTICACAO = 20000;

    const TIMEOUT_ENCERRAMENTO = 5000;

    const LIMITE_EMAIL = 254;

    const LIMITE_SENHA = 4096;

    const LIMITE_RESPOSTA = 65536;

    const LIMITE_TOKEN = 16384;

    const MARGEM_EXPIRACAO_SEGUNDOS = 15;

    const INTERVALO_TENTATIVAS = 1500;

    const BIBLIOTECA_SUPABASE =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";


    /* ======================================================
       02. ESTADO INTERNO
       ====================================================== */

    const estado = {

        configuracao: null,

        supabase: null,

        inicializado: false,

        processando: false,

        redirecionando: false,

        ultimaTentativa: 0,

        bloqueadoAte: 0,

        controlador: null,

        encerrando: false,

        geracao: 0

    };


    /* ======================================================
       03. ELEMENTOS DA INTERFACE

       Preservar os identificadores
       existentes no login.html.
       ====================================================== */

    const elementos = {

        form: null,

        email: null,

        senha: null,

        botao: null,

        mensagem: null,

        alternarSenha: null,

        avisoAmbiente: null

    };


    /* ======================================================
       04. FUNCOES AUXILIARES
       ====================================================== */

    function criarErro(codigo) {

        return new Error(codigo);

    }


    function textoValido(valor, limite = 200) {

        return (

            typeof valor === "string" &&

            valor.trim().length > 0 &&

            valor.length <= limite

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


    function objetoValido(valor) {

        return (

            valor !== null &&

            typeof valor === "object" &&

            !Array.isArray(valor)

        );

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


    function normalizarEmail(valor) {

        return String(valor || "")

            .trim()

            .toLowerCase();

    }


    function emailValido(valor) {

        return (

            textoValido(valor, LIMITE_EMAIL) &&

            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)

        );

    }


    function tokenValido(token) {

        return (

            textoValido(token, LIMITE_TOKEN) &&

            /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
                token
            )

        );

    }


    /* ======================================================
       05. VALIDAR CHAVE PUBLICA

       Aceitar somente:

       - Chave publishable.
       - Chave anon legada.

       Nunca aceitar service_role ou sb_secret.
       ====================================================== */

    function validarChavePublica(chave, supabaseUrl) {

        if (!textoValido(chave, 8192)) {

            return false;

        }

        if (

            chave.startsWith("sb_secret_") ||

            chave.includes("COLE_SUA") ||

            chave.includes("SERVICE_ROLE")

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
       06. VALIDAR CONFIGURACAO CENTRAL

       Nao utilizar valores de ambiente
       fornecidos pela URL ou formulario.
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

        const loginUrl = obterURL(

            CONFIG.paginas?.login || "login.html",

            base.href

        );

        const adminUrl = obterURL(

            CONFIG.paginas?.admin || "admin.html",

            base.href

        );

        const loginEsperado = new URL(

            "login.html",

            base.href

        );

        const adminEsperado = new URL(

            "admin.html",

            base.href

        );

        if (

            loginUrl.href !== loginEsperado.href ||

            adminUrl.href !== adminEsperado.href

        ) {

            throw criarErro("URL_INVALIDA");

        }

        if (

            window.location.origin !==
                loginUrl.origin ||

            window.location.pathname !==
                loginUrl.pathname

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

        /*
         * Compatibilidade com os nomes
         * previstos para a chave publica.
         *
         * Nao aceitar chaves privadas.
         */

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

        const sessaoEsperada = ambiente === "teste"

            ? "cc_admin_sessao_teste_v1"

            : "cc_admin_sessao_producao_v1";

        if (chaveSessao !== sessaoEsperada) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const timeoutConfigurado =

            CONFIG.administrador?.timeoutRequisicaoMs ??

            CONFIG.admin?.timeoutRequisicaoMs ??

            TIMEOUT_PADRAO;

        if (

            !Number.isInteger(timeoutConfigurado) ||

            timeoutConfigurado < 1000 ||

            timeoutConfigurado > 30000

        ) {

            throw criarErro("CONFIGURACAO_INVALIDA");

        }

        const versaoApi =

            CONFIG.administrador?.versaoApi ??

            CONFIG.admin?.versaoApi ??

            VERSAO_API_ADMIN;

        if (versaoApi !== VERSAO_API_ADMIN) {

            throw criarErro("VERSAO_INCOMPATIVEL");

        }

        return Object.freeze({

            ambiente,

            siteUrl: base.href,

            loginUrl: loginUrl.href,

            adminUrl: adminUrl.href,

            supabaseUrl: supabaseUrl.origin,

            chavePublica,

            adminApi: adminApi.href,

            chaveSessao,

            timeout: timeoutConfigurado,

            versaoApi

        });

    }


    /* ======================================================
       07. VALIDAR INTERFACE
       ====================================================== */

    function carregarElementos() {

        const obrigatorios = {

            form: "form-login",

            email: "email",

            senha: "senha",

            botao: "botao-entrar",

            mensagem: "mensagem",

            alternarSenha: "alternar-senha"

        };

        for (

            const [propriedade, id]

            of Object.entries(obrigatorios)

        ) {

            const encontrados =

                document.querySelectorAll(

                    `[id="${id}"]`

                );

            if (encontrados.length !== 1) {

                throw criarErro("INTERFACE_INVALIDA");

            }

            elementos[propriedade] = encontrados[0];

        }

        if (

            elementos.form.tagName !== "FORM" ||

            elementos.email.tagName !== "INPUT" ||

            elementos.senha.tagName !== "INPUT" ||

            elementos.botao.tagName !== "BUTTON" ||

            elementos.alternarSenha.tagName !== "BUTTON"

        ) {

            throw criarErro("INTERFACE_INVALIDA");

        }

        if (

            !elementos.form.contains(elementos.email) ||

            !elementos.form.contains(elementos.senha) ||

            !elementos.form.contains(elementos.botao)

        ) {

            throw criarErro("INTERFACE_INVALIDA");

        }

        elementos.avisoAmbiente =

            document.getElementById("aviso-ambiente");

        elementos.email.type = "email";

        elementos.email.maxLength = LIMITE_EMAIL;

        elementos.email.autocomplete = "username";

        elementos.email.required = true;

        elementos.senha.type = "password";

        elementos.senha.maxLength = LIMITE_SENHA;

        elementos.senha.autocomplete = "current-password";

        elementos.senha.required = true;

        elementos.botao.type = "submit";

        elementos.alternarSenha.type = "button";

        elementos.form.method = "post";

        elementos.form.setAttribute(

            "aria-busy",

            "false"

        );

        elementos.mensagem.setAttribute(

            "role",

            "status"

        );

        elementos.mensagem.setAttribute(

            "aria-live",

            "polite"

        );

        elementos.mensagem.setAttribute(

            "aria-atomic",

            "true"

        );

        elementos.alternarSenha.setAttribute(

            "aria-controls",

            "senha"

        );

        elementos.alternarSenha.setAttribute(

            "aria-pressed",

            "false"

        );

    }


    /* ======================================================
       08. MENSAGENS DA INTERFACE

       Utilizar textContent.

       Nunca inserir mensagens do servidor
       diretamente como HTML.
       ====================================================== */

    function informar(texto = "", tipo = "") {

        if (!elementos.mensagem) {

            return;

        }

        const tiposPermitidos = [

            "erro",

            "sucesso",

            "aviso",

            "info"

        ];

        elementos.mensagem.textContent = texto;

        elementos.mensagem.className = "mensagem";

        if (tiposPermitidos.includes(tipo)) {

            elementos.mensagem.classList.add(tipo);

        }

        elementos.mensagem.dataset.status =

            tipo || "neutro";

        elementos.mensagem.setAttribute(

            "role",

            tipo === "erro" ? "alert" : "status"

        );

        elementos.mensagem.hidden = !texto;

    }


    /* ======================================================
       09. CONTROLE DE CARREGAMENTO
       ====================================================== */

    function atualizarControles() {

        const ocupado =

            estado.processando ||

            estado.redirecionando ||

            estado.encerrando;

        const indisponivel =

            ocupado || !estado.inicializado;

        if (elementos.botao) {

            elementos.botao.disabled = indisponivel;

            elementos.botao.textContent =

                estado.redirecionando

                    ? "Abrindo painel..."

                    : ocupado

                        ? "Validando acesso..."

                        : "Entrar no painel";

        }

        if (elementos.email) {

            elementos.email.disabled = indisponivel;

        }

        if (elementos.senha) {

            elementos.senha.disabled = indisponivel;

        }

        if (elementos.alternarSenha) {

            elementos.alternarSenha.disabled =

                indisponivel;

        }

        if (elementos.form) {

            elementos.form.setAttribute(

                "aria-busy",

                String(ocupado)

            );

        }

    }


    function carregando(ativo) {

        estado.processando = Boolean(ativo);

        atualizarControles();

    }


    /* ======================================================
       10. IDENTIFICACAO DO AMBIENTE
       ====================================================== */

    function apresentarAmbiente() {

        if (!elementos.avisoAmbiente) {

            return;

        }

        const teste =

            estado.configuracao.ambiente === "teste";

        elementos.avisoAmbiente.dataset.ambiente =

            estado.configuracao.ambiente;

        elementos.avisoAmbiente.textContent = teste

            ? "Ambiente de homologação. Acesso administrativo de testes."

            : "";

        elementos.avisoAmbiente.hidden = !teste;

    }


    /* ======================================================
       11. VISIBILIDADE DA SENHA
       ====================================================== */

    function ocultarSenha() {

        if (!elementos.senha) {

            return;

        }

        elementos.senha.type = "password";

        if (elementos.alternarSenha) {

            elementos.alternarSenha.textContent =

                "Mostrar";

            elementos.alternarSenha.setAttribute(

                "aria-pressed",

                "false"

            );

        }

    }


    function alternarVisibilidadeSenha() {

        if (

            estado.processando ||

            estado.redirecionando ||

            !estado.inicializado

        ) {

            return;

        }

        const mostrar =

            elementos.senha.type === "password";

        elementos.senha.type =

            mostrar ? "text" : "password";

        elementos.alternarSenha.textContent =

            mostrar ? "Ocultar" : "Mostrar";

        elementos.alternarSenha.setAttribute(

            "aria-pressed",

            String(mostrar)

        );

    }


    /* ======================================================
       12. LIMPEZA DE CREDENCIAIS
       ====================================================== */

    function limparSenha() {

        if (elementos.senha) {

            elementos.senha.value = "";

        }

        ocultarSenha();

    }


    /* ======================================================
       13. VERIFICAR ARMAZENAMENTO TEMPORARIO

       Nao utilizar localStorage como
       alternativa para tokens administrativos.
       ====================================================== */

    function validarArmazenamento() {

        const chaveTeste =

            "cc_admin_storage_check";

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
       14. ADAPTADOR DE ARMAZENAMENTO

       O formato de sessao continua sendo
       administrado pela biblioteca Supabase.

       Preservar compatibilidade com admin.js.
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

            },

            liberar() {

                permitirGravacao = true;

            }

        };

    }

    let armazenamento = null;


    /* ======================================================
       15. CONTROLE DE TEMPO DAS REQUISICOES
       ====================================================== */

    function cancelarRequisicao() {

        if (estado.controlador) {

            estado.controlador.abort();

            estado.controlador = null;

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
       16. FETCH CONTROLADO PARA AUTENTICACAO

       Restringir comunicacoes ao projeto
       Supabase configurado.

       Nao registrar tokens ou credenciais.
       ====================================================== */

    async function fetchAutenticacao(

        recurso,

        opcoes = {}

    ) {

        const endereco =

            recurso instanceof Request

                ? recurso.url

                : String(recurso);

        const url = new URL(endereco);

        if (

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
       17. VALIDAR SESSAO LOCAL

       Esta validacao e preliminar.

       A autenticidade do token deve ser
       confirmada pelo servidor.
       ====================================================== */

    function validarSessaoLocal(sessao) {

        if (!objetoValido(sessao)) {

            throw criarErro("SESSAO_INVALIDA");

        }

        if (

            !tokenValido(sessao.access_token) ||

            !textoValido(sessao.refresh_token, LIMITE_TOKEN) ||

            !uuidValido(sessao.user?.id)

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        if (

            !Number.isSafeInteger(sessao.expires_at)

        ) {

            throw criarErro("SESSAO_INVALIDA");

        }

        const agora =

            Math.floor(Date.now() / 1000);

        if (

            sessao.expires_at <=

            agora + MARGEM_EXPIRACAO_SEGUNDOS

        ) {

            throw criarErro("SESSAO_EXPIRADA");

        }

        return sessao;

    }


    /* ======================================================
       18. CONTROLE DE TENTATIVAS

       Controle local de usabilidade.

       Nao substitui rate limiting
       implementado pelo servidor.
       ====================================================== */

    function registrarTentativa() {

        const agora = Date.now();

        if (agora < estado.bloqueadoAte) {

            throw criarErro("LIMITE_REQUISICOES");

        }

        if (

            agora - estado.ultimaTentativa <

            INTERVALO_TENTATIVAS

        ) {

            throw criarErro("AGUARDE_TENTATIVA");

        }

        estado.ultimaTentativa = agora;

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


    /* ======================================================
       19. LEITURA CONTROLADA DE JSON
       ====================================================== */

    async function lerRespostaJSON(response) {

        const tipo =

            response.headers.get("content-type") || "";

        if (

            !/^application\/json(?:\s*;|$)/i.test(tipo)

        ) {

            throw criarErro("RESPOSTA_INVALIDA");

        }

        const tamanhoInformado = Number(

            response.headers.get("content-length") || 0

        );

        if (tamanhoInformado > LIMITE_RESPOSTA) {

            throw criarErro("RESPOSTA_INVALIDA");

        }

        let texto = "";

        if (response.body?.getReader) {

            const leitor = response.body.getReader();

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

                    if (tamanho > LIMITE_RESPOSTA) {

                        await leitor.cancel();

                        throw criarErro(

                            "RESPOSTA_INVALIDA"

                        );

                    }

                    texto += decoder.decode(value, {

                        stream: true

                    });

                }

                texto += decoder.decode();

            } finally {

                leitor.releaseLock();

            }

        } else {

            texto = await response.text();

            if (

                new TextEncoder().encode(texto).length >

                LIMITE_RESPOSTA

            ) {

                throw criarErro("RESPOSTA_INVALIDA");

            }

        }

        try {

            const dados = JSON.parse(texto);

            if (!objetoValido(dados)) {

                throw criarErro("RESPOSTA_INVALIDA");

            }

            return dados;

        } catch {

            throw criarErro("RESPOSTA_INVALIDA");

        }

    }


    /* ======================================================
       20. VALIDAR AUTORIZACAO ADMINISTRATIVA

       Preservar o contrato existente:

       Endpoint: bright-function
       Acao: sessao
       API: 1.0.0

       Nenhuma permissao e concedida
       exclusivamente pelo navegador.
       ====================================================== */

    async function validarAdministrador(sessao) {

        validarSessaoLocal(sessao);

        cancelarRequisicao();

        const controller = new AbortController();

        estado.controlador = controller;

        const geracaoAtual = estado.geracao;

        const timer = setTimeout(

            () => controller.abort(),

            estado.configuracao.timeout

        );

        try {

            const response = await fetch(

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

                        acao: "sessao",

                        ambiente:

                            estado.configuracao.ambiente

                    }),

                    credentials: "omit",

                    cache: "no-store",

                    redirect: "error",

                    referrerPolicy: "no-referrer",

                    signal: controller.signal

                }

            );

            if (response.status === 401) {

                throw criarErro("SESSAO_INVALIDA");

            }

            if (response.status === 403) {

                throw criarErro("ACESSO_NEGADO");

            }

            if (response.status === 429) {

                aplicarEspera(

                    interpretarRetryAfter(

                        response.headers.get("Retry-After")

                    )

                );

                throw criarErro("LIMITE_REQUISICOES");

            }

            if (!response.ok) {

                throw criarErro("API_INDISPONIVEL");

            }

            const dados =

                await lerRespostaJSON(response);

            if (

                geracaoAtual !== estado.geracao

            ) {

                throw criarErro("OPERACAO_CANCELADA");

            }

            if (

                dados.sucesso !== true ||

                dados.versao !==
                    estado.configuracao.versaoApi ||

                dados.ambiente !==
                    estado.configuracao.ambiente ||

                !objetoValido(dados.administrador) ||

                dados.administrador.ativo !== true ||

                dados.administrador.usuario_id !==
                    sessao.user.id ||

                !textoValido(

                    dados.administrador.nome,

                    200

                )

            ) {

                throw criarErro("RESPOSTA_INVALIDA");

            }

            validarSessaoLocal(sessao);

            return Object.freeze({

                usuarioId:

                    dados.administrador.usuario_id,

                nome:

                    dados.administrador.nome.trim(),

                ativo: true

            });

        } catch (erro) {

            if (erro?.name === "AbortError") {

                throw criarErro("TEMPO_ESGOTADO");

            }

            if (erro instanceof TypeError) {

                throw criarErro("FALHA_CONEXAO");

            }

            throw erro;

        } finally {

            clearTimeout(timer);

            if (estado.controlador === controller) {

                estado.controlador = null;

            }

        }

    }


    /* ======================================================
       21. LIMPEZA DO ARMAZENAMENTO ADMINISTRATIVO

       Nao remover:

       - Carrinho.
       - Sessao de pagamento.
       - Sessao de cliente.
       - Dados de outros ambientes.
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

                // Nao registrar dados da sessao.

            }

        }

    }


    /* ======================================================
       22. ENCERRAMENTO DE SESSAO

       Encerrar a sessao local.

       Nao prometer revogacao imediata de
       todos os access tokens ja emitidos.
       ====================================================== */

    async function limparSessao() {

        estado.encerrando = true;

        estado.geracao += 1;

        cancelarRequisicao();

        armazenamento?.bloquear();

        atualizarControles();

        try {

            if (estado.supabase) {

                await executarComLimite(

                    () => estado.supabase.auth.signOut({

                        scope: "local"

                    }),

                    TIMEOUT_ENCERRAMENTO

                );

            }

        } catch {

            // Mesmo em falha de comunicacao,
            // remover a sessao local.

        } finally {

            removerDadosSessao();

            limparSenha();

            estado.encerrando = false;

            atualizarControles();

        }

    }


    /* ======================================================
       23. TRADUZIR ERROS

       Nao apresentar detalhes internos,
       respostas brutas ou credenciais.
       ====================================================== */

    function traduzirErro(erro) {

        switch (erro?.message) {

            case "CREDENCIAIS_INVALIDAS":

                return "E-mail ou senha inválidos.";

            case "EMAIL_INVALIDO":

                return "Informe um e-mail válido.";

            case "SENHA_INVALIDA":

                return "Informe sua senha.";

            case "ACESSO_NEGADO":

                return "Acesso administrativo não autorizado.";

            case "SESSAO_INVALIDA":

                return "Não foi possível validar sua sessão.";

            case "SESSAO_EXPIRADA":

                return "Sua sessão expirou. Entre novamente.";

            case "API_INDISPONIVEL":

                return "Serviço administrativo temporariamente indisponível.";

            case "LIMITE_REQUISICOES":

                return "Muitas tentativas. Aguarde antes de tentar novamente.";

            case "AGUARDE_TENTATIVA":

                return "Aguarde alguns instantes antes de tentar novamente.";

            case "RESPOSTA_INVALIDA":

                return "Não foi possível confirmar a autorização administrativa.";

            case "TEMPO_ESGOTADO":

                return "O serviço demorou para responder. Tente novamente.";

            case "FALHA_CONEXAO":

                return "Não foi possível conectar ao serviço de autenticação.";

            case "ARMAZENAMENTO_INDISPONIVEL":

                return "O navegador não permite armazenar a sessão temporária.";

            case "AMBIENTE_INVALIDO":

                return "Ambiente administrativo inválido.";

            case "CONFIGURACAO_AUSENTE":

            case "CONFIGURACAO_INVALIDA":

            case "CHAVE_PUBLICA_INVALIDA":

            case "VERSAO_INCOMPATIVEL":

            case "URL_INVALIDA":

                return "A configuração administrativa precisa ser revisada.";

            case "INTERFACE_INVALIDA":

                return "A interface administrativa está indisponível.";

            case "BIBLIOTECA_INDISPONIVEL":

                return "Não foi possível carregar o serviço de autenticação.";

            case "OPERACAO_CANCELADA":

                return "A operação foi interrompida.";

            default:

                return "Não foi possível acessar o sistema. Tente novamente.";

        }

    }


    /* ======================================================
       24. TRATAR ERROS DE AUTENTICACAO
       ====================================================== */

    function interpretarErroAutenticacao(erro) {

        if (!erro) {

            return;

        }

        const status = Number(erro.status);

        if (

            status === 429 ||

            erro.code === "over_request_rate_limit" ||

            erro.code === "over_email_send_rate_limit"

        ) {

            aplicarEspera(60);

            throw criarErro("LIMITE_REQUISICOES");

        }

        if (

            erro.name === "AuthRetryableFetchError" ||

            status === 0 ||

            status >= 500

        ) {

            throw criarErro("API_INDISPONIVEL");

        }

        /*
         * Manter mensagem generica para
         * evitar exposicao da existencia
         * ou situacao de uma conta.
         */

        throw criarErro("CREDENCIAIS_INVALIDAS");

    }


    /* ======================================================
       25. REDIRECIONAMENTO ADMINISTRATIVO

       Nao aceitar parametros como:

       redirect
       next
       returnUrl

       Utilizar exclusivamente a pagina
       administrativa validada.
       ====================================================== */

    function abrirPainel() {

        if (

            estado.redirecionando ||

            !estado.configuracao

        ) {

            return;

        }

        limparSenha();

        estado.redirecionando = true;

        atualizarControles();

        informar(

            "Acesso autorizado. Abrindo painel...",

            "sucesso"

        );

        try {

            window.location.replace(

                estado.configuracao.adminUrl

            );

        } catch {

            estado.redirecionando = false;

            throw criarErro("URL_INVALIDA");

        }

    }


    /* ======================================================
       26. REALIZAR AUTENTICACAO
       ====================================================== */

    async function realizarLogin(event) {

        event.preventDefault();

        if (

            estado.processando ||

            estado.redirecionando ||

            estado.encerrando ||

            !estado.inicializado ||

            !estado.supabase

        ) {

            return;

        }

        const emailInformado = normalizarEmail(

            elementos.email.value

        );

        let senhaInformada =

            elementos.senha.value;

        try {

            if (!emailValido(emailInformado)) {

                elementos.email.setAttribute(

                    "aria-invalid",

                    "true"

                );

                elementos.email.focus();

                throw criarErro("EMAIL_INVALIDO");

            }

            if (

                !senhaInformada ||

                senhaInformada.length > LIMITE_SENHA

            ) {

                elementos.senha.setAttribute(

                    "aria-invalid",

                    "true"

                );

                elementos.senha.focus();

                throw criarErro("SENHA_INVALIDA");

            }

            registrarTentativa();

        } catch (erro) {

            informar(

                traduzirErro(erro),

                "erro"

            );

            return;

        }

        elementos.email.removeAttribute(

            "aria-invalid"

        );

        elementos.senha.removeAttribute(

            "aria-invalid"

        );

        elementos.email.value = emailInformado;

        carregando(true);

        armazenamento?.liberar();

        const geracaoAtual = ++estado.geracao;

        informar(

            "Autenticando usuário...",

            "info"

        );

        try {

            const { data, error } =

                await estado.supabase.auth.signInWithPassword({

                    email: emailInformado,

                    password: senhaInformada

                });

            senhaInformada = "";

            limparSenha();

            if (

                geracaoAtual !== estado.geracao

            ) {

                throw criarErro("OPERACAO_CANCELADA");

            }

            interpretarErroAutenticacao(error);

            const sessao = validarSessaoLocal(

                data?.session

            );

            if (

                !uuidValido(data?.user?.id) ||

                data.user.id !== sessao.user.id

            ) {

                throw criarErro("SESSAO_INVALIDA");

            }

            informar(

                "Verificando permissões administrativas...",

                "info"

            );

            await validarAdministrador(sessao);

            if (

                geracaoAtual !== estado.geracao

            ) {

                throw criarErro("OPERACAO_CANCELADA");

            }

            /*
             * Conferir a sessao efetivamente
             * armazenada pela biblioteca.
             */

            const sessaoAtual =

                await estado.supabase.auth.getSession();

            if (sessaoAtual.error) {

                throw criarErro("SESSAO_INVALIDA");

            }

            const sessaoConfirmada = validarSessaoLocal(

                sessaoAtual.data?.session

            );

            if (

                sessaoConfirmada.user.id !== sessao.user.id

            ) {

                throw criarErro("SESSAO_INVALIDA");

            }

            /*
             * Se o token foi renovado durante
             * a autenticacao, validar novamente.
             */

            if (

                sessaoConfirmada.access_token !==
                    sessao.access_token

            ) {

                await validarAdministrador(

                    sessaoConfirmada

                );

            }

            if (

                geracaoAtual !== estado.geracao

            ) {

                throw criarErro("OPERACAO_CANCELADA");

            }

            abrirPainel();

        } catch (erro) {

            await limparSessao();

            informar(

                traduzirErro(erro),

                "erro"

            );

        } finally {

            senhaInformada = "";

            limparSenha();

            carregando(false);

            if (!estado.redirecionando) {

                elementos.senha.focus();

            }

        }

    }


    /* ======================================================
       27. CRIAR CLIENTE SUPABASE

       Biblioteca com versao fixada.

       Nao utilizar uma referencia flutuante
       como @2 ou @latest.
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

        armazenamento = criarArmazenamentoSessao();

        return biblioteca.createClient(

            estado.configuracao.supabaseUrl,

            estado.configuracao.chavePublica,

            {

                auth: {

                    storage: armazenamento,

                    storageKey:

                        estado.configuracao.chaveSessao,

                    persistSession: true,

                    autoRefreshToken: false,

                    detectSessionInUrl: false

                },

                global: {

                    fetch: fetchAutenticacao

                }

            }

        );

    }


    /* ======================================================
       28. VERIFICAR SESSAO EXISTENTE

       Nao redirecionar apenas pela
       existencia de um token armazenado.
       ====================================================== */

    async function verificarSessaoExistente() {

        if (!estado.supabase) {

            return false;

        }

        informar(

            "Verificando sessão administrativa...",

            "info"

        );

        try {

            const { data, error } =

                await executarComLimite(

                    () => estado.supabase.auth.getSession(),

                    TIMEOUT_AUTENTICACAO

                );

            if (error) {

                throw criarErro("SESSAO_INVALIDA");

            }

            if (!data?.session) {

                return false;

            }

            const sessao = validarSessaoLocal(

                data.session

            );

            await validarAdministrador(sessao);

            abrirPainel();

            return true;

        } catch (erro) {

            await limparSessao();

            if (

                erro?.message === "SESSAO_EXPIRADA" ||

                erro?.message === "SESSAO_INVALIDA"

            ) {

                informar(

                    "Entre novamente para acessar o painel.",

                    "aviso"

                );

            } else {

                informar(

                    traduzirErro(erro),

                    "erro"

                );

            }

            return false;

        }

    }


    /* ======================================================
       29. EVENTOS DA INTERFACE
       ====================================================== */

    function configurarEventos() {

        elementos.form.addEventListener(

            "submit",

            realizarLogin

        );

        elementos.alternarSenha.addEventListener(

            "click",

            alternarVisibilidadeSenha

        );

        elementos.email.addEventListener(

            "input",

            () => {

                elementos.email.removeAttribute(

                    "aria-invalid"

                );

            }

        );

        elementos.senha.addEventListener(

            "input",

            () => {

                elementos.senha.removeAttribute(

                    "aria-invalid"

                );

            }

        );

        document.addEventListener(

            "visibilitychange",

            () => {

                if (document.hidden) {

                    ocultarSenha();

                }

            }

        );

        window.addEventListener(

            "pagehide",

            () => {

                limparSenha();

                if (!estado.redirecionando) {

                    estado.geracao += 1;

                    armazenamento?.bloquear();

                    cancelarRequisicao();

                }

            }

        );

        /*
         * Evitar restauracao de uma interface
         * antiga pelo cache de navegacao.
         */

        window.addEventListener(

            "pageshow",

            (event) => {

                if (event.persisted) {

                    limparSenha();

                    window.location.reload();

                }

            }

        );

    }


    /* ======================================================
       30. BLOQUEIO PREVENTIVO

       Impedir envio de credenciais
       antes da inicializacao.
       ====================================================== */

    function bloquearFormularioInicial() {

        const formulario =

            document.getElementById("form-login");

        if (formulario?.tagName === "FORM") {

            formulario.method = "post";

            formulario.addEventListener(

                "submit",

                (event) => {

                    if (

                        !estado.inicializado ||

                        estado.processando ||

                        estado.redirecionando

                    ) {

                        event.preventDefault();

                    }

                }

            );

        }

        const botao =

            document.getElementById("botao-entrar");

        if (botao) {

            botao.disabled = true;

        }

    }


    /* ======================================================
       31. INICIALIZACAO
       ====================================================== */

    async function iniciar() {

        bloquearFormularioInicial();

        try {

            carregarElementos();

            configurarEventos();

            carregando(true);

            informar(

                "Preparando ambiente administrativo...",

                "info"

            );

            estado.configuracao =

                validarConfiguracao();

            validarArmazenamento();

            apresentarAmbiente();

            estado.supabase =

                await criarClienteSupabase();

            const sessaoExistente =

                await verificarSessaoExistente();

            if (sessaoExistente) {

                return;

            }

            armazenamento?.liberar();

            estado.inicializado = true;

            if (

                elementos.mensagem.dataset.status === "info" ||

                elementos.mensagem.dataset.status === "neutro"

            ) {

                informar("");

            }

        } catch (erro) {

            estado.inicializado = false;

            armazenamento?.bloquear();

            removerDadosSessao();

            limparSenha();

            /*
             * Caso a interface esteja incompleta,
             * tentar utilizar a area de mensagens
             * sem revelar detalhes tecnicos.
             */

            if (!elementos.mensagem) {

                elementos.mensagem =

                    document.getElementById("mensagem");

            }

            informar(

                traduzirErro(erro),

                "erro"

            );

        } finally {

            carregando(false);

            if (

                estado.inicializado &&

                !estado.redirecionando

            ) {

                elementos.email.focus();

            }

        }

    }


    /* ======================================================
       32. INICIAR APOS CARREGAMENTO DO DOM
       ====================================================== */

    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            iniciar,

            { once: true }

        );

    } else {

        iniciar();

    }


    /* ======================================================
       FIM DO LOGIN.JS

       CASA CONTABIL
       VERSAO: 1.1.0

       DEPENDENCIAS:

       config.js V3.4.0
       login.html
       admin.js
       admin.html

       API ADMINISTRATIVA:

       bright-function
       versao 1.0.0

       REGRAS:

       - Nenhuma senha persistida.

       - Nenhuma chave service_role.

       - Nenhum token em localStorage.

       - Nenhum token em URL.

       - Nenhuma autorizacao administrativa
         concedida exclusivamente pelo navegador.

       - Nenhum redirecionamento arbitrario.

       - Nenhuma mensagem bruta do servidor.

       - Nenhuma operacao financeira.

       - Nenhuma alteracao no banco de dados.

       SITUACAO:

       Elaboracao: concluida.
       Revisao integrada: pendente.
       Validacao de dependencias: pendente.
       Testes de autenticacao: pendentes.
       Testes de seguranca: pendentes.
       Integracao de producao: pendente.

       ====================================================== */

})();
