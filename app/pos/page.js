"use client";
import { useState, useEffect, useRef } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";

function formatarCpf(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}
function formatarTel(v) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
}

function PosHeader({ evento, session, voltarFn = null, tituloExtra = null, onNavegar, onSair }) {
  const role = session?.user?.role;
  const isMaster = role === "MASTER";
  const isOrg = role === "ORGANIZADOR";
  const isSupport = role === "SUPORTE_OPERACIONAL" || role === "CLIENTE" || role === "SUPORTE";
  const canSwitchSectors = isMaster || isOrg || isSupport;

  return (
    <div className="p-3 sm:p-4 bg-[#152849] border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5 sticky top-0 z-20 shadow-md mb-6 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6">
      <div className="flex items-center gap-2.5 min-w-0">
        {voltarFn && (
          <button 
            onClick={voltarFn}
            className="text-white font-bold text-xs sm:text-sm bg-white/10 hover:bg-white/20 px-3 py-2 rounded-xl border border-white/10 transition-all cursor-pointer shrink-0"
          >
            ← Voltar
          </button>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-lg sm:text-xl shrink-0">💳</span>
            <h1 className="text-sm sm:text-lg font-black text-white leading-tight truncate">
              {evento?.nome || "Caixa de Entrada (POS)"}
            </h1>
          </div>
          <p className="text-blue-300 text-[11px] sm:text-xs font-semibold truncate">
            {session?.user?.nome ? `Operador: ${session.user.nome}` : "Caixa"} {tituloExtra ? `• ${tituloExtra}` : ""}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
        {canSwitchSectors && (
          <>
            <button
              onClick={() => onNavegar(isMaster ? "/master" : "/org")}
              className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-black px-2.5 sm:px-3 py-2 rounded-xl transition-all flex items-center gap-1 shadow-sm cursor-pointer"
              title="Ir para o Painel Principal"
            >
              <span>{isMaster ? "👑" : "🛠️"}</span> <span className="hidden md:inline">{isMaster ? "Master" : "Retaguarda"}</span>
            </button>

            <button
              onClick={() => onNavegar("/bar")}
              className="bg-orange-600 hover:bg-orange-500 text-white text-xs font-black px-2.5 sm:px-3 py-2 rounded-xl transition-all flex items-center gap-1 shadow-sm cursor-pointer"
              title="Alternar para o Bar"
            >
              <span>🍺</span> <span className="hidden sm:inline">Bar</span>
            </button>

            <button
              onClick={() => onNavegar("/acessos")}
              className="bg-white/10 hover:bg-white/20 text-blue-200 hover:text-white text-xs font-bold px-2.5 sm:px-3 py-2 rounded-xl border border-white/10 transition-all flex items-center gap-1 cursor-pointer"
              title="Portal de Acessos"
            >
              <span>🏠</span> <span className="hidden md:inline">Acessos</span>
            </button>
          </>
        )}

        <button
          onClick={onSair}
          className="bg-red-600 hover:bg-red-700 text-white text-xs font-black px-3 sm:px-3.5 py-2 rounded-xl transition-all flex items-center gap-1 shadow-sm cursor-pointer"
          title="Sair do sistema e encerrar sessão"
        >
          <span>🚪</span> Sair
        </button>
      </div>
    </div>
  );
}

export default function PosApp() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [etapa, setEtapa] = useState("inicio");
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [celular, setCelular] = useState("");
  const [valorTotal, setValorTotal] = useState("");
  const [pagamentos, setPagamentos] = useState([]);
  const [metodoAtual, setMetodoAtual] = useState("");
  const [valorRecebido, setValorRecebido] = useState("");
  const [codigoCartao, setCodigoCartao] = useState("");
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  // Scanner de Cartão no Caixa (Recarga Rápida)
  const [scannerPosAtivo, setScannerPosAtivo] = useState(false);
  const [codigoManualPos, setCodigoManualPos] = useState("");
  const scannerPosRef = useRef(null);
  const html5QrPosRef = useRef(null);

  // Métodos de Pagamento Dinâmicos espelhados
  const [metodosPagamento, setMetodosPagamento] = useState([
    { id: "pix", label: "Pix", emoji: "🟢", ativo: true },
    { id: "cartao", label: "Cartão", emoji: "💳", ativo: true },
    { id: "dinheiro", label: "Dinheiro", emoji: "💵", ativo: true, troco: true },
    { id: "debito_offline", label: "Débito (Máquininha)", emoji: "💳", ativo: true },
    { id: "credito_offline", label: "Crédito (Máquininha)", emoji: "💳", ativo: true },
    { id: "pix_offline", label: "Pix (Offline)", emoji: "🟢", ativo: true },
    { id: "cortesia", label: "Cortesia", emoji: "🎁", ativo: true },
  ]);

  // Pix Dinâmico PagBank
  const [gerandoPix, setGerandoPix] = useState(false);
  const [pixQrCode, setPixQrCode] = useState("");
  const [pixCopiaCola, setPixCopiaCola] = useState("");
  const [pixTxid, setPixTxid] = useState("");
  const [pixGerado, setPixGerado] = useState(false);

  // Busca
  const [termoBusca, setTermoBusca] = useState("");
  const [resultadosBusca, setResultadosBusca] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [cartaoEncontrado, setCartaoEncontrado] = useState(null);
  
  // Cartão Salvo (Asaas Tokenization)
  const [savedCardToken, setSavedCardToken] = useState("");
  const [savedCardBrand, setSavedCardBrand] = useState("");
  const [savedCardLastDigits, setSavedCardLastDigits] = useState("");
  const [usarCartaoSalvo, setUsarCartaoSalvo] = useState(false);

  // Master Test support
  const [eventosMaster, setEventosMaster] = useState([]);
  const [selectedEventoId, setSelectedEventoId] = useState("");
  const [fallbackEventoId, setFallbackEventoId] = useState("");

  // Estado do evento completo
  const [evento, setEvento] = useState(null);

  const navegarPara = (url) => {
    window.location.href = url;
  };

  const sairDoSistema = async () => {
    try {
      await signOut({ redirect: false });
    } catch {}
    window.location.replace("/login");
  };

  // Cartão Online (Asaas)
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [processandoCartao, setProcessandoCartao] = useState(false);
  const [usarCheckoutOffline, setUsarCheckoutOffline] = useState(false);
  const [tipoCartaoPos, setTipoCartaoPos] = useState("CREDITO"); // "CREDITO" | "DEBITO"
  const [copiadoPixPos, setCopiadoPixPos] = useState(false);

  const isMaster = session?.user?.role === "MASTER";
  const eventoId = isMaster
    ? (selectedEventoId || session?.user?.eventoId || fallbackEventoId)
    : (session?.user?.eventoId || fallbackEventoId);
  const valorRestante = parseFloat(valorTotal || 0) - pagamentos.reduce((a, p) => a + p.valor, 0);

  const handleCardNumberChange = (val) => {
    const formatted = val.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ").slice(0, 19);
    setCardNumber(formatted);
  };

  const handleCardExpiryChange = (val) => {
    const d = val.replace(/\D/g, "");
    if (d.length >= 3) {
      setCardExpiry(d.slice(0, 2) + "/" + d.slice(2, 4));
    } else {
      setCardExpiry(d);
    }
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      window.location.replace("/login");
    }
  }, [status]);

  useEffect(() => {
    if (session && session.user) {
      if (isMaster) {
        const stored = typeof window !== "undefined" ? localStorage.getItem("activeEventoId") : null;
        if (stored && !selectedEventoId) {
          setFallbackEventoId(stored);
        }
        fetch("/api/eventos")
          .then(r => r.json())
          .then(data => {
            if (Array.isArray(data) && !data.error) {
              setEventosMaster(data);
              if (data.length > 0 && !stored) {
                setFallbackEventoId(data[0].id);
              }
            }
          })
          .catch(console.error);
      } else {
        // Non-master: strictly bound to session.user.eventoId
        setFallbackEventoId(session.user.eventoId || null);
      }
    }
  }, [session, isMaster]);

  useEffect(() => {
    if (eventoId) {
      fetch(`/api/eventos/${eventoId}`)
        .then(r => r.json())
        .then(data => {
          if (!data.error) {
            setEvento(data);
            let metodos = [];
            const defaultMethods = [
              { id: "pix", label: "Pix", emoji: "🟢", ativo: true },
              { id: "cartao", label: "Cartão", emoji: "💳", ativo: true },
              { id: "dinheiro", label: "Dinheiro", emoji: "💵", ativo: true, troco: true },
              { id: "debito_offline", label: "Débito (Máquininha)", emoji: "💳", ativo: true },
              { id: "credito_offline", label: "Crédito (Máquininha)", emoji: "💳", ativo: true },
              { id: "pix_offline", label: "Pix (Offline)", emoji: "🟢", ativo: true },
              { id: "cortesia", label: "Cortesia", emoji: "🎁", ativo: true },
            ];

            if (data.metodosPagamentoJson) {
              const list = JSON.parse(data.metodosPagamentoJson);
              defaultMethods.forEach(defM => {
                if (!list.find(m => m.id === defM.id)) {
                  list.push(defM);
                }
              });
              metodos = list.filter(p => p.ativo);
            } else {
              metodos = defaultMethods.filter(p => p.ativo);
            }
            
            // Restrição Rigorosa de Dinheiro e Cortesia
            const role = session?.user?.role;
            const canAcceptCash = role === "MASTER" || role === "TESOURARIA";
            if (!canAcceptCash) {
              metodos = metodos.filter(m => m.id !== "dinheiro" && m.id !== "cortesia");
            }

            // Modo Gerencial - Remove os métodos Online (API)
            if (data.modoOperacao === "GERENCIAL") {
              metodos = metodos.filter(m => m.id !== "pix" && m.id !== "cartao" && m.id !== "wallet");
            }
            
            setMetodosPagamento(metodos);
          }
        })
        .catch(console.error);
    }
  }, [eventoId, session?.user?.role]);

  useEffect(() => {
    if (codigoCartao && typeof window !== "undefined") {
      const url = `${window.location.origin}/cartao/${codigoCartao}`;
      QRCode.toDataURL(url, { width: 256, margin: 1 }).then(setQrCodeDataUrl);
    }
  }, [codigoCartao]);

  // Polling para confirmação automática (Pix e Cartão/Wallet)
  useEffect(() => {
    let intervalId;
    
    // Polling do Pix
    if (metodoAtual === "pix" && pixGerado && pixTxid && eventoId) {
      const checkStatus = async () => {
        try {
          const res = await fetch(`/api/pagamentos/status/${pixTxid}?eventoId=${eventoId}`);
          const data = await res.json();
          if (data.status === "CONFIRMED" || data.status === "RECEIVED") {
            setPagamentos(prev => {
              const jaAdicionado = prev.some(p => p.metodo === "pix" && p.gatewayId === pixTxid);
              if (jaAdicionado) return prev;
              return [...prev, { metodo: "pix", valor: valorRestante, gatewayId: pixTxid }];
            });
            setPixGerado(false);
            setMetodoAtual("");
            setErro("✨ Pix pago com sucesso!");
            setTimeout(() => setErro(prev => prev.startsWith("✨") ? "" : prev), 4000);
          }
        } catch (e) {
          console.error("Erro ao verificar status do Pix:", e);
        }
      };

      checkStatus();
      intervalId = setInterval(checkStatus, 3000);
    }
    
    // Polling do Cartão/Wallet
    if ((metodoAtual === "cartao" || metodoAtual === "wallet") && pixGerado && cartaoEncontrado?.codigo) {
      const checkStatusCartao = async () => {
        try {
          const res = await fetch(`/api/pagamentos/status-cartao/${cartaoEncontrado.codigo}`);
          const data = await res.json();
          if (data.status === "CONFIRMED") {
            setPagamentos(prev => {
              const gatewayId = data.gatewayId || cartaoEncontrado.codigo;
              const jaAdicionado = prev.some(p => (p.metodo === "cartao" || p.metodo === "wallet") && p.gatewayId === gatewayId);
              if (jaAdicionado) return prev;
              return [...prev, { metodo: metodoAtual, valor: valorRestante, gatewayId: gatewayId }];
            });
            setPixGerado(false);
            setMetodoAtual("");
            setErro("✨ Pagamento Digital aprovado com sucesso!");
            setTimeout(() => setErro(prev => prev.startsWith("✨") ? "" : prev), 4000);
          }
        } catch (e) {
          console.error("Erro ao verificar status do Cartão/Wallet:", e);
        }
      };

      checkStatusCartao();
      intervalId = setInterval(checkStatusCartao, 4000);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [pixGerado, pixTxid, eventoId, valorRestante, metodoAtual, cartaoEncontrado]);

  async function iniciarScannerPos() {
    if (html5QrPosRef.current) return;
    if (typeof window !== "undefined" && (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)) {
      setErro("Acesso à câmera indisponível ou conexão não segura. Digite o código do cartão abaixo.");
      return;
    }
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("qr-reader-pos");
      html5QrPosRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (texto) => {
          pararScannerPos();
          processarQRPos(texto);
        }
      );
    } catch (e) {
      console.error(e);
      setErro("Câmera indisponível. Digite o código do cartão abaixo.");
    }
  }

  async function pararScannerPos() {
    if (html5QrPosRef.current) {
      try {
        await html5QrPosRef.current.stop();
      } catch {}
      html5QrPosRef.current = null;
    }
    setScannerPosAtivo(false);
  }

  async function processarQRPos(texto) {
    if (!texto) return;
    let codigo = texto.trim();
    try {
      const url = new URL(texto);
      const partes = url.pathname.split("/");
      codigo = partes[partes.length - 1].toUpperCase();
    } catch {
      codigo = texto.toUpperCase();
    }

    setCarregando(true);
    setErro("");
    try {
      const res = await fetch(`/api/cartao/${codigo}?_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data.error) {
        setErro(data.error || "Cartão não encontrado.");
        setCarregando(false);
        return;
      }

      setCartaoEncontrado(data);
      setCodigoCartao(data.codigo);
      setNome(data.cliente?.nome || "");
      setCelular(data.cliente?.celular || "");
      setCpf(data.cliente?.cpf || "");
      if (data.cliente?.creditCardToken) {
        setSavedCardToken(data.cliente.creditCardToken);
        setSavedCardBrand(data.cliente.creditCardBrand || "");
        setSavedCardLastDigits(data.cliente.creditCardLastDigits || "");
        setUsarCartaoSalvo(true);
      } else {
        setSavedCardToken("");
        setSavedCardBrand("");
        setSavedCardLastDigits("");
        setUsarCartaoSalvo(false);
      }
      setPagamentos([]);
      setCarregando(false);
      await pararScannerPos();
      setEtapa("valor");
    } catch {
      setErro("Erro de conexão ao buscar cartão.");
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (etapa === "scanner_pos") {
      iniciarScannerPos();
    } else {
      pararScannerPos();
    }
    return () => {
      pararScannerPos();
    };
  }, [etapa]);

  async function buscarCliente() {
    if (!eventoId) {
      setErro("Nenhum evento ativo selecionado. Selecione o evento para buscas.");
      return;
    }
    setBuscando(true);
    setResultadosBusca([]);
    setCartaoEncontrado(null);
    setErro("");
    try {
      const res = await fetch(`/api/clientes?q=${encodeURIComponent(termoBusca)}&eventoId=${eventoId}&_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      setResultadosBusca(Array.isArray(data) ? data : []);
    } catch { setErro("Erro ao buscar cliente"); }
    finally { setBuscando(false); }
  }

  async function finalizarCadastro() {
    if (!nome.trim()) { setErro("Por favor informe o nome do cliente."); return; }
    if (!eventoId) { setErro("Erro: Nenhum evento vinculado. Selecione o evento no topo."); return; }
    if (valorRestante > 0.01) { setErro("Erro: Valor restante a pagar pendente."); return; }
    
    setCarregando(true);
    setErro("");
    try {
      const res = await fetch("/api/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, cpf: cpf.replace(/\D/g,""), celular: celular.replace(/\D/g,""), eventoId, valorRecarga: parseFloat(valorTotal), pagamentos, cartaoExistente: cartaoEncontrado?.codigo || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setErro(data.error || "Erro ao cadastrar"); return; }
      setCodigoCartao(data.codigo);
      setEtapa("cupom");
    } catch { setErro("Erro de conexão"); }
    finally { setCarregando(false); }
  }

  async function fazerRecarga() {
    if (!cartaoEncontrado) { setErro("Selecione o cartão para recarga."); return; }
    if (!eventoId) { setErro("Nenhum evento ativo."); return; }
    if (valorRestante > 0.01) { setErro("Aguardando confirmação de pagamento."); return; }

    setCarregando(true);
    setErro("");
    try {
      const res = await fetch("/api/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: cartaoEncontrado.cliente.nome,
          cpf: cartaoEncontrado.cliente.cpf,
          eventoId,
          valorRecarga: parseFloat(valorTotal),
          pagamentos,
          cartaoExistente: cartaoEncontrado.codigo,
        }),
      });
      const data = await res.json();
      if (!res.ok && res.status !== 409) { setErro(data.error || "Erro"); return; }
      setCodigoCartao(cartaoEncontrado.codigo);
      setEtapa("cupom");
    } catch { setErro("Erro de conexão"); }
    finally { setCarregando(false); }
  }

  function adicionarPagamento() {
    if (!metodoAtual) return;
    const metodoInfo = metodosPagamento.find(m => m.id === metodoAtual);
    const admiteTroco = metodoInfo?.troco || false;
    let vlr = Math.min(valorRestante, admiteTroco ? parseFloat(valorRecebido || 0) : valorRestante);
    if (admiteTroco && parseFloat(valorRecebido || 0) <= 0) return;
    setPagamentos([...pagamentos, { metodo: metodoAtual, valor: vlr, recebido: admiteTroco ? parseFloat(valorRecebido) : null }]);
    setMetodoAtual(""); setValorRecebido("");
  }

  function voltarParaValor() {
    setPagamentos([]);
    setMetodoAtual("");
    setValorRecebido("");
    setPixQrCode("");
    setPixCopiaCola("");
    setPixTxid("");
    setPixGerado(false);
    setCardName("");
    setCardNumber("");
    setCardExpiry("");
    setCardCvc("");
    setUsarCheckoutOffline(false);
    setSavedCardToken("");
    setSavedCardBrand("");
    setSavedCardLastDigits("");
    setUsarCartaoSalvo(false);
    setErro("");
    setEtapa("valor");
  }

  function novoAtendimento() {
    setNome(""); setCpf(""); setCelular(""); setValorTotal(""); setPagamentos([]);
    setMetodoAtual(""); setValorRecebido(""); setCodigoCartao(""); setQrCodeDataUrl("");
    setTermoBusca(""); setResultadosBusca([]); setCartaoEncontrado(null); setErro("");
    setPixQrCode(""); setPixCopiaCola(""); setPixTxid(""); setPixGerado(false);
    setCardName(""); setCardNumber(""); setCardExpiry(""); setCardCvc("");
    setUsarCheckoutOffline(false);
    setSavedCardToken("");
    setSavedCardBrand("");
    setSavedCardLastDigits("");
    setUsarCartaoSalvo(false);
    setCarregando(false);
    setGerandoPix(false);
    setProcessandoCartao(false);
    setEtapa("inicio");
  }

  async function iniciarPixDinamico() {
    setGerandoPix(true);
    setErro("");
    try {
      const res = await fetch("/api/pagamentos/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valor: valorRestante,
          clienteNome: nome || cartaoEncontrado?.cliente?.nome || "Cliente Consumidor",
          cpf: (cpf || cartaoEncontrado?.cliente?.cpf || "").replace(/\D/g, ""),
          eventoId,
          cartaoCodigo: cartaoEncontrado?.codigo || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.error || "Erro ao gerar Pix");
      } else {
        setPixQrCode(data.qrCodeUrl);
        setPixCopiaCola(data.pixPayload);
        setPixTxid(data.txid);
        setPixGerado(true);
      }
    } catch (err) {
      console.error("Erro ao gerar Pix:", err);
      setErro(`Erro de rede ao gerar Pix: ${err.message}`);
    } finally {
      setGerandoPix(false);
    }
  }

  async function iniciarCheckoutOnline() {
    if (!cartaoEncontrado?.codigo) {
      setErro("Você precisa criar e localizar o cartão do cliente primeiro antes de cobrar via Cartão Digital.");
      return;
    }
    setProcessandoCartao(true);
    setErro("");
    try {
      const res = await fetch("/api/pagamentos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: cartaoEncontrado.codigo,
          valor: valorRestante
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.error || "Erro ao gerar checkout");
      } else {
        setPixCopiaCola(data.url);
        setPixQrCode(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(data.url)}`);
        setPixGerado(true);
      }
    } catch (err) {
      setErro("Erro de rede ao gerar checkout: " + err.message);
    } finally {
      setProcessandoCartao(false);
    }
  }

  async function copiarTextoPos(texto) {
    if (!texto) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const ta = document.createElement("textarea");
        ta.value = texto;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiadoPixPos(true);
      setTimeout(() => setCopiadoPixPos(false), 3000);
    } catch (_) {
      setCopiadoPixPos(true);
      setTimeout(() => setCopiadoPixPos(false), 3000);
    }
  }

  async function processarCartaoAsaas() {
    const rawCpf = cpf ? cpf.replace(/\D/g, "") : "";
    if (!usarCartaoSalvo) {
      if (!cardName.trim() || !cardNumber.trim() || !cardExpiry.trim() || !cardCvc.trim()) {
        setErro("Preencha todos os campos do cartão (Nome, Número, Validade e CVC).");
        return;
      }
    }
    setProcessandoCartao(true);
    setErro("");
    try {
      const res = await fetch("/api/pagamentos/cartao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valor: valorRestante,
          clienteNome: nome || cartaoEncontrado?.cliente?.nome || "Consumidor La More",
          cpf: rawCpf,
          eventoId,
          cardName: usarCartaoSalvo ? undefined : cardName,
          cardNumber: usarCartaoSalvo ? undefined : cardNumber,
          cardExpiry: usarCartaoSalvo ? undefined : cardExpiry,
          cardCvc: usarCartaoSalvo ? undefined : cardCvc,
          tipoCartao: tipoCartaoPos,
          useSavedCard: usarCartaoSalvo,
          cartaoCodigo: cartaoEncontrado?.codigo || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.error || "Erro ao processar pagamento com cartão.");
      } else {
        const labelMetodo = tipoCartaoPos === "DEBITO" ? "Cartão Débito (API)" : "Cartão Crédito (API)";
        setPagamentos([...pagamentos, { metodo: labelMetodo, valor: valorRestante, gatewayId: data.txid }]);
        setMetodoAtual("");
        setCardName("");
        setCardNumber("");
        setCardExpiry("");
        setCardCvc("");
        setUsarCheckoutOffline(false);
      }
    } catch {
      setErro("Erro de conexão ao processar cartão.");
    } finally {
      setProcessandoCartao(false);
    }
  }

  async function verificarClienteExistente(rawCpf, rawCelular) {
    if ((rawCpf && rawCpf.length === 11) || (rawCelular && rawCelular.length >= 10)) {
      try {
        const queryParams = new URLSearchParams();
        if (rawCpf && rawCpf.length === 11) queryParams.set("cpf", rawCpf);
        if (rawCelular && rawCelular.length >= 10) queryParams.set("celular", rawCelular);
        if (eventoId) queryParams.set("eventoId", eventoId);

        const res = await fetch(`/api/clientes/consultar?${queryParams.toString()}&_t=${Date.now()}`, { cache: "no-store" });
        const data = await res.json();

        if (data.found && data.cliente) {
          if (!nome || nome.trim() === "") setNome(data.cliente.nome);
          if (data.cliente.celular && !celular) setCelular(formatarTel(data.cliente.celular));
          if (data.cliente.cpf && !cpf) setCpf(formatarCpf(data.cliente.cpf));

          if (data.cliente.creditCardToken) {
            setSavedCardToken(data.cliente.creditCardToken);
            setSavedCardBrand(data.cliente.creditCardBrand || "");
            setSavedCardLastDigits(data.cliente.creditCardLastDigits || "");
            setUsarCartaoSalvo(true);
          }

          if (data.cartaoExistente) {
            setCartaoEncontrado({
              ...data.cartaoExistente,
              cliente: data.cliente
            });
            setErro(`⚠️ Cliente já possui o cartão ${data.cartaoExistente.codigo} neste evento (Saldo: R$ ${data.cartaoExistente.saldo.toFixed(2).replace(".",",")}). A recarga será creditada neste cartão para não gerar duplicidade.`);
          } else {
            setCartaoEncontrado(null);
            setErro("✨ Cliente localizado no cadastro! Dados preenchidos.");
            setTimeout(() => setErro(prev => prev.startsWith("✨") ? "" : prev), 3500);
          }
        }
      } catch (e) {
        console.error("Erro ao verificar cliente existente:", e);
      }
    }
  }

  async function handleCpfChange(val) {
    const formatted = formatarCpf(val);
    setCpf(formatted);
    const rawCpf = val.replace(/\D/g, "");
    const rawCelular = celular.replace(/\D/g, "");
    verificarClienteExistente(rawCpf, rawCelular);
  }

  async function handleCelularChange(val) {
    const formatted = formatarTel(val);
    setCelular(formatted);
    const rawCpf = cpf.replace(/\D/g, "");
    const rawCelular = val.replace(/\D/g, "");
    verificarClienteExistente(rawCpf, rawCelular);
  }

  if (status === "loading") return <div className="min-h-screen bg-[#1D3461] flex items-center justify-center"><p className="text-white text-2xl">Carregando...</p></div>;

  // ── QR Code ──
  if (etapa === "qrcode") return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-sm text-center">
        <p className="text-blue-200 text-lg sm:text-xl font-bold mb-1">Cartão emitido para</p>
        <h2 className="text-3xl sm:text-4xl font-black text-white mb-2">{nome || cartaoEncontrado?.cliente?.nome}</h2>
        <p className="text-green-400 text-4xl sm:text-5xl font-black mb-6 sm:mb-8">R$ {parseFloat(valorTotal || cartaoEncontrado?.saldo || 0).toFixed(2).replace(".",",")}</p>
        <div className="bg-white rounded-3xl p-6 sm:p-8 mb-6 shadow-2xl inline-block">
          {qrCodeDataUrl ? <img src={qrCodeDataUrl} alt="QR Code" className="w-52 h-52 sm:w-56 sm:h-56 mx-auto" /> : <div className="w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center text-8xl">📱</div>}
          <p className="text-gray-500 font-bold mt-3 text-base sm:text-lg">QR Code do Cartão</p>
          <p className="text-gray-900 font-black text-lg sm:text-xl">{codigoCartao}</p>
        </div>
        <p className="text-blue-200 text-base sm:text-lg font-semibold mb-4">Peça para o cliente fotografar</p>
        <div className="bg-white/10 rounded-2xl p-4 mb-6 text-xs sm:text-sm text-blue-200 leading-normal">
          💡 <strong>Notificações no Celular:</strong> Oriente o cliente a escanear o QR Code e clicar no botão <strong>Ativar Notificações</strong> no celular para receber avisos de saldo na tela.
        </div>
        <div className="space-y-3">
          <a href={`/cartao/${codigoCartao}`} target="_blank" rel="noopener noreferrer" className="w-full bg-teal-500 text-white font-black text-lg sm:text-xl py-4 sm:py-5 rounded-3xl shadow-xl flex items-center justify-center gap-2" style={{minHeight:"52px"}}>🔗 Visualizar Cartão Virtual</a>
          <button onClick={novoAtendimento} className="w-full bg-white text-[#1D3461] font-black text-lg sm:text-xl py-4 sm:py-5 rounded-3xl shadow-xl cursor-pointer" style={{minHeight:"52px"}}>✅ Novo Atendimento</button>
        </div>
      </div>
    </div>
  );

  // ── Cupom ──
  if (etapa === "cupom") {
    const dataHora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    return (
      <div className="min-h-screen bg-gray-100 flex flex-col items-center py-8 sm:py-10 px-4">
        <div className="bg-white p-6 sm:p-8 rounded-none w-full max-w-[350px] shadow-lg font-mono text-sm leading-tight border-t-8 border-[#1D3461] text-gray-900" id="cupom-print">
          <div className="text-center mb-4">
            <h1 className="font-black text-xl">LA MORE EVENTOS</h1>
            <p>RECIBO DE RECARGA — NÃO FISCAL</p>
            <p className="text-xs mt-1">{dataHora}</p>
          </div>
          <p>---------------------------------</p>
          <p>CLIENTE: {(nome || cartaoEncontrado?.cliente?.nome || "").toUpperCase()}</p>
          {cpf && <p>CPF: {cpf}</p>}
          <p>---------------------------------</p>
          <div className="flex justify-between font-black text-lg"><span>RECARGA CARTÃO</span><span>{parseFloat(valorTotal).toFixed(2).replace(".",",")}</span></div>
          <p>---------------------------------</p>
          <div className="flex justify-between font-black text-lg mb-2"><span>TOTAL R$</span><span>{parseFloat(valorTotal).toFixed(2).replace(".",",")}</span></div>
          <p className="font-bold">PAGAMENTO(S):</p>
          {pagamentos.map((p,i) => (
            <div key={i} className="flex justify-between text-xs">
              <span>- {p.metodo.toUpperCase()}</span>
              <span>{p.valor.toFixed(2).replace(".",",")}</span>
            </div>
          ))}
          {pagamentos.filter(p=>p.metodo==="dinheiro"&&p.recebido>p.valor).map((p,i) => (
            <div key={`t${i}`} className="flex justify-between text-xs font-bold mt-1">
              <span>TROCO</span><span>{(p.recebido-p.valor).toFixed(2).replace(".",",")}</span>
            </div>
          ))}
          <div className="text-center mt-4">
            <p>Nº: {codigoCartao}</p>
            {qrCodeDataUrl && <img src={qrCodeDataUrl} alt="QR" className="w-24 h-24 mx-auto mt-2" />}
          </div>
          <p className="text-center text-xs mt-4">Obrigado pela preferência!</p>
        </div>
        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-xs sm:text-sm text-blue-800 leading-normal w-full max-w-[350px] mb-2 font-sans font-semibold mt-4">
          💡 <strong>Notificações no Celular:</strong> Oriente o cliente a escanear o QR Code e clicar no botão <strong>Ativar Notificações</strong> no celular para receber avisos de saldo na tela.
        </div>
        <div className="w-full max-w-[350px] mt-3 space-y-3">
          <a href={`/cartao/${codigoCartao}`} target="_blank" rel="noopener noreferrer" className="w-full bg-teal-600 text-white font-black text-lg sm:text-xl py-4 sm:py-5 rounded-2xl shadow-xl flex items-center justify-center gap-2" style={{minHeight:"52px"}}>🔗 Visualizar Cartão Virtual</a>
          <button onClick={novoAtendimento} className="w-full bg-white text-[#1D3461] font-black text-lg sm:text-xl py-4 sm:py-5 rounded-2xl shadow-xl border-2 border-[#1D3461]/10 cursor-pointer" style={{minHeight:"52px"}}>✅ Novo Atendimento</button>
        </div>
      </div>
    );
  }

  // ── Pagamento ──
  if (etapa === "pagamento") return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
      <PosHeader evento={evento} session={session} onNavegar={navegarPara} onSair={sairDoSistema} voltarFn={voltarParaValor} tituloExtra="Pagamento" />
      <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">Pagamento</h2>
      <div className="bg-white/10 rounded-3xl p-4 sm:p-5 mb-5 flex justify-between">
        <div><p className="text-blue-200 text-xs sm:text-sm font-bold uppercase">Total</p><p className="text-white text-2xl sm:text-3xl font-black">R$ {parseFloat(valorTotal).toFixed(2).replace(".",",")}</p></div>
        <div className="text-right"><p className="text-blue-200 text-xs sm:text-sm font-bold uppercase">Falta</p><p className={`text-2xl sm:text-3xl font-black ${valorRestante > 0 ? "text-yellow-400" : "text-green-400"}`}>R$ {Math.max(0, valorRestante).toFixed(2).replace(".",",")}</p></div>
      </div>
      {pagamentos.length > 0 && (
        <div className="mb-4 space-y-2">
          {pagamentos.map((p,i) => (
            <div key={i} className="bg-white rounded-2xl p-3.5 sm:p-4 flex justify-between items-center">
              <span className="font-black text-gray-900 text-base sm:text-lg capitalize">{metodosPagamento.find(m=>m.id===p.metodo)?.emoji || "💳"} {metodosPagamento.find(m=>m.id===p.metodo)?.label || p.metodo}</span>
              <div className="flex items-center gap-3">
                <span className="font-black text-gray-900">R$ {p.valor.toFixed(2).replace(".",",")}</span>
                <button onClick={() => setPagamentos(pagamentos.filter((_,j)=>j!==i))} className="text-red-500 bg-red-50 p-2 rounded-xl cursor-pointer">❌</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {valorRestante > 0.01 ? (
        <div className="bg-white rounded-3xl p-4 sm:p-6">
          <p className="font-black text-lg sm:text-xl text-gray-900 mb-4">Como pagar o restante?</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
            {metodosPagamento.map(m => (
              <button key={m.id} onClick={() => {setMetodoAtual(m.id); setValorRecebido("");}} className={`py-3 px-2 rounded-2xl font-black border-2 flex flex-col items-center cursor-pointer ${metodoAtual===m.id?"bg-[#1D3461] text-white border-[#1D3461]":"bg-gray-50 text-gray-700 border-gray-200"}`}>
                <span className="text-2xl sm:text-3xl mb-1">{m.emoji}</span><span className="text-xs sm:text-sm text-center leading-tight">{m.label}</span>
              </button>
            ))}
          </div>
          {metodoAtual && metodosPagamento.find(m => m.id === metodoAtual)?.troco && (
            <div className="mb-4 p-4 bg-gray-50 rounded-2xl">
              <label className="font-black text-gray-900 block mb-2">Valor recebido (R$)</label>
              <input type="number" value={valorRecebido} onChange={e=>setValorRecebido(e.target.value)} placeholder="0,00" className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-2xl sm:text-3xl font-black focus:outline-none focus:border-[#1D3461] text-gray-900" />
              {parseFloat(valorRecebido||0) > valorRestante && (
                <div className="mt-3 p-3 bg-green-100 rounded-xl flex justify-between">
                  <span className="text-green-800 font-black">Troco:</span>
                  <span className="text-green-700 font-black text-xl">R$ {(parseFloat(valorRecebido)-valorRestante).toFixed(2).replace(".",",")}</span>
                </div>
              )}
            </div>
          )}

          {metodoAtual === "pix" && !pixGerado && (
            <div className="mb-4 text-center">
              <p className="text-gray-500 font-bold mb-3 text-sm sm:text-base">
                {evento?.gatewayActive === "ASAAS"
                  ? "Cobrança Pix Oficial integrada com Asaas"
                  : evento?.gatewayActive === "MERCADO_PAGO"
                  ? "Cobrança Pix Oficial integrada com Mercado Pago"
                  : evento?.gatewayActive === "PAGBANK"
                  ? "Cobrança Pix integrada com PagBank"
                  : "Cobrança Pix Oficial (QR Code & Copia e Cola)"}
              </p>
              {erro && (
                <div className="bg-red-100 border-2 border-red-200 text-red-700 p-3 rounded-2xl mb-3 font-bold text-sm">
                  ⚠️ {erro}
                </div>
              )}
              <button
                type="button"
                onClick={iniciarPixDinamico}
                disabled={gerandoPix}
                className="w-full bg-teal-500 text-white font-black text-base sm:text-lg py-4 rounded-2xl hover:bg-teal-600 transition-colors cursor-pointer"
                style={{minHeight: "52px"}}
              >
                {gerandoPix
                  ? "Gerando Pix..."
                  : `⚡ Gerar QR Code Pix (${
                      evento?.gatewayActive === "ASAAS"
                        ? "Asaas"
                        : evento?.gatewayActive === "MERCADO_PAGO"
                        ? "Mercado Pago"
                        : evento?.gatewayActive === "PAGBANK"
                        ? "PagBank"
                        : "Pix Direto"
                    })`}
              </button>
            </div>
          )}

          {metodoAtual === "pix" && pixGerado && (
            <div className="mb-4 p-4 sm:p-5 bg-gray-50 rounded-3xl text-center border-2 border-dashed border-teal-200">
              <p className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Peça para o cliente escanear o QR Code abaixo</p>
              <img 
                src={pixQrCode} 
                alt="QR Code Pix" 
                className="w-48 h-48 sm:w-56 sm:h-56 mx-auto mb-3 border border-gray-200 rounded-xl bg-white p-2" 
              />
              <div className="mb-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={pixCopiaCola}
                    onClick={(e) => {
                      e.target.select();
                      copiarTextoPos(pixCopiaCola);
                    }}
                    className="flex-1 min-w-0 bg-white text-teal-800 border border-teal-200 rounded-xl px-3 py-2 text-xs font-mono cursor-pointer truncate"
                    title="Clique para copiar"
                  />
                  <button
                    type="button"
                    onClick={() => copiarTextoPos(pixCopiaCola)}
                    className={`px-3 sm:px-4 py-2 rounded-xl font-black text-xs transition-all cursor-pointer shrink-0 ${
                      copiadoPixPos ? "bg-emerald-600 text-white" : "bg-[#1D3461] text-white hover:bg-[#152A66]"
                    }`}
                  >
                    {copiadoPixPos ? "✓ Copiado!" : "📋 Copiar Pix"}
                  </button>
                </div>
                <p className="text-gray-400 text-[10px] mt-1">Código Pix Copia e Cola (Padrão Banco Central)</p>
              </div>

              <div className="flex items-center justify-center gap-2 mt-4 text-teal-600 font-bold text-sm animate-pulse">
                <svg className="w-5 h-5 animate-spin shrink-0" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Aguardando confirmação automática do banco...
              </div>
            </div>
          )}

          {metodoAtual === "cartao" && !pixGerado && (
            <div className="mb-4 text-left bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-gray-800 font-black text-xs sm:text-sm">
                  💳 Cartão Integrado ({evento?.gatewayActive === "MERCADO_PAGO" ? "Mercado Pago" : "Asaas"})
                </p>
                <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full shrink-0">
                  Chave API Ativa
                </span>
              </div>

              {/* Seletor Crédito vs Débito Integrado */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTipoCartaoPos("CREDITO")}
                  className={`py-2.5 rounded-xl font-black text-xs border-2 transition-all cursor-pointer ${
                    tipoCartaoPos === "CREDITO"
                      ? "bg-[#1D3461] text-white border-[#1D3461]"
                      : "bg-white text-gray-700 border-gray-200"
                  }`}
                >
                  💳 Crédito Integrado
                </button>
                <button
                  type="button"
                  onClick={() => setTipoCartaoPos("DEBITO")}
                  className={`py-2.5 rounded-xl font-black text-xs border-2 transition-all cursor-pointer ${
                    tipoCartaoPos === "DEBITO"
                      ? "bg-[#1D3461] text-white border-[#1D3461]"
                      : "bg-white text-gray-700 border-gray-200"
                  }`}
                >
                  💳 Débito Integrado
                </button>
              </div>

              {erro && (
                <div className="bg-red-100 border border-red-200 text-red-700 p-2.5 rounded-xl text-xs font-bold">
                  ⚠️ {erro}
                </div>
              )}

              {savedCardToken && usarCartaoSalvo ? (
                <div className="bg-white p-3 rounded-xl border border-blue-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black text-gray-900">Cartão Salvo ({savedCardBrand || "Cartão"})</p>
                    <p className="text-xs text-gray-500 font-mono">•••• •••• •••• {savedCardLastDigits}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUsarCartaoSalvo(false)}
                    className="text-xs text-blue-600 font-bold underline cursor-pointer"
                  >
                    Usar outro
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-gray-600 font-bold text-xs mb-0.5">Nome Impresso no Cartão</label>
                    <input
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value.toUpperCase())}
                      placeholder="JOAO S SILVA"
                      className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-sm font-semibold text-gray-900"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 font-bold text-xs mb-0.5">Número do Cartão</label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => handleCardNumberChange(e.target.value)}
                      placeholder="0000 0000 0000 0000"
                      className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-gray-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-gray-600 font-bold text-xs mb-0.5">Validade (MM/AA)</label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => handleCardExpiryChange(e.target.value)}
                        placeholder="MM/AA"
                        maxLength={5}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-gray-900 text-center"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-600 font-bold text-xs mb-0.5">CVC / CVV</label>
                      <input
                        type="text"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="123"
                        maxLength={4}
                        className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-sm font-mono font-semibold text-gray-900 text-center"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={processarCartaoAsaas}
                disabled={processandoCartao}
                className="w-full bg-emerald-600 text-white font-black text-sm sm:text-base py-3.5 rounded-2xl hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                style={{minHeight: "48px"}}
              >
                {processandoCartao
                  ? "Processando na API..."
                  : `⚡ Cobrar R$ ${valorRestante.toFixed(2).replace(".", ",")} no ${tipoCartaoPos === "DEBITO" ? "Débito" : "Crédito"}`}
              </button>

              {cartaoEncontrado?.codigo && (
                <button
                  type="button"
                  onClick={iniciarCheckoutOnline}
                  disabled={processandoCartao}
                  className="w-full bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs py-2.5 rounded-xl hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  🔗 Ou Gerar Link de Checkout para o Celular do Cliente
                </button>
              )}
            </div>
          )}

          {metodoAtual === "cartao" && pixGerado && (
            <div className="mb-4 p-4 sm:p-5 bg-gray-50 rounded-3xl text-center border-2 border-dashed border-blue-200">
              <p className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Checkout Gerado com Sucesso</p>
              
              <div className="mb-4">
                <input
                  type="text"
                  readOnly
                  value={pixCopiaCola}
                  onClick={(e) => {
                    e.target.select();
                    navigator.clipboard.writeText(pixCopiaCola);
                    alert("Link copiado!");
                  }}
                  className="w-full bg-gray-100 text-blue-600 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-center cursor-pointer overflow-ellipsis"
                  title="Clique para copiar"
                />
                <p className="text-gray-400 text-[10px] mt-1">Clique acima para copiar o Link de Pagamento Digital</p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.open(pixCopiaCola, "_blank")}
                  className="w-full bg-gray-800 text-white font-black text-base sm:text-lg py-4 rounded-2xl hover:bg-gray-900 transition-colors cursor-pointer"
                  style={{minHeight: "52px"}}
                >
                  🔗 Abrir Link de Pagamento
                </button>
              </div>
              <div className="flex items-center justify-center gap-2 mt-4 text-blue-600 font-bold text-sm animate-pulse">
                <svg className="w-5 h-5 animate-spin shrink-0" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Aguardando confirmação do cartão...
              </div>
            </div>
          )}

          {metodoAtual === "wallet" && !pixGerado && (
            <div className="mb-4 text-center">
              <p className="text-gray-500 font-bold mb-3">Cobrança via Carteira Digital</p>
              {erro && <p className="text-red-500 text-sm font-bold mb-3">{erro}</p>}
              <button
                type="button"
                onClick={iniciarCheckoutOnline}
                disabled={processandoCartao}
                className="w-full bg-purple-600 text-white font-black text-base sm:text-lg py-4 rounded-2xl hover:bg-purple-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                style={{minHeight: "52px"}}
              >
                {processandoCartao ? "Gerando QR Code..." : "📱 Gerar QR Code para o Cliente"}
              </button>
            </div>
          )}

          {metodoAtual === "wallet" && pixGerado && (
            <div className="mb-4 p-4 sm:p-5 bg-gray-50 rounded-3xl text-center border-2 border-dashed border-purple-200">
              <p className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Peça para o cliente escanear o QR Code abaixo</p>
              <img 
                src={pixQrCode} 
                alt="QR Code Carteira Digital" 
                className="w-48 h-48 sm:w-56 sm:h-56 mx-auto mb-3 border border-gray-200 rounded-xl" 
              />
              <p className="text-gray-400 text-[10px] mt-1 mb-4">O cliente será direcionado para o Apple Pay / Google Pay / Mercado Pago no celular dele.</p>

              <div className="flex items-center justify-center gap-2 mt-4 text-purple-600 font-bold text-sm animate-pulse">
                <svg className="w-5 h-5 animate-spin shrink-0" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Aguardando pagamento no celular...
              </div>
            </div>
          )}

          {metodoAtual && metodoAtual !== "pix" && metodoAtual !== "cartao" && metodoAtual !== "wallet" && (
            <div className="mb-4 text-center">
              <button 
                onClick={adicionarPagamento} 
                disabled={metodosPagamento.find(m => m.id === metodoAtual)?.troco && parseFloat(valorRecebido||0)<=0}
                className="w-full bg-blue-600 text-white font-black text-lg sm:text-xl py-4 rounded-2xl disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
                style={{minHeight: "52px"}}
              >
                {metodoAtual === "dinheiro" ? "💰 Receber Dinheiro" : "✅ Confirmar Pagamento"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-auto bg-green-500 rounded-3xl p-5 sm:p-6 text-center text-white">
          <span className="text-5xl sm:text-6xl block mb-2">✅</span>
          <h3 className="text-2xl sm:text-3xl font-black mb-4">Pagamento Completo!</h3>
          {erro && <p className="bg-red-600 text-white p-3 rounded-xl mb-4 font-bold border border-red-500 text-sm">{erro}</p>}
          <button onClick={cartaoEncontrado ? fazerRecarga : finalizarCadastro} disabled={carregando} className="w-full bg-white text-green-700 font-black text-xl sm:text-2xl py-4 sm:py-5 rounded-2xl disabled:opacity-50 cursor-pointer">
            {carregando ? "Salvando..." : "✅ Confirmar e Emitir Cartão"}
          </button>
        </div>
      )}
    </div>
  );

  // ── Scanner POS (Recarga Rápida) ──
  if (etapa === "scanner_pos") {
    return (
      <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
        <PosHeader
          evento={evento}
          session={session}
          voltarFn={() => {
            pararScannerPos();
            setEtapa("inicio");
          }}
          onNavegar={navegarPara}
          onSair={sairDoSistema}
          tituloExtra="Bipar Cartão"
        />

        <div className="flex-1 flex flex-col items-center justify-center max-w-md mx-auto w-full">
          <div className="w-full bg-white/10 p-5 rounded-3xl border border-white/10 text-center space-y-4">
            <h2 className="text-xl sm:text-2xl font-black text-white">📷 Bipar QR Code do Cartão</h2>
            <p className="text-blue-200 text-xs sm:text-sm font-semibold">
              Aponte a câmera para o QR Code do cliente para recarregar direto
            </p>

            <div className="relative w-full aspect-square max-w-[280px] mx-auto bg-black/40 rounded-2xl overflow-hidden border-2 border-white/20 flex items-center justify-center">
              <div id="qr-reader-pos" ref={scannerPosRef} className="w-full h-full" />
              {carregando && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white font-bold text-sm">
                  <span className="text-2xl animate-spin mb-2">⏳</span>
                  Localizando cartão...
                </div>
              )}
            </div>

            {erro && (
              <div className="bg-red-500/20 border border-red-500/30 text-red-200 p-3 rounded-xl text-xs font-bold">
                ⚠️ {erro}
              </div>
            )}

            {/* Fallback de digitação rápida do código */}
            <div className="pt-2 border-t border-white/10">
              <label className="block text-blue-200 text-xs font-bold uppercase mb-2">
                Ou digite o código do cartão:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={codigoManualPos}
                  onChange={(e) => setCodigoManualPos(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && codigoManualPos.trim()) {
                      processarQRPos(codigoManualPos.trim());
                    }
                  }}
                  placeholder="Ex: ABC123"
                  className="flex-1 bg-white text-gray-900 font-black text-center text-lg px-3 py-3 rounded-xl uppercase tracking-wider outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (codigoManualPos.trim()) {
                      processarQRPos(codigoManualPos.trim());
                    }
                  }}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white font-black px-4 py-3 rounded-xl text-sm transition-all cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                pararScannerPos();
                setEtapa("inicio");
              }}
              className="w-full bg-white/10 hover:bg-white/20 text-white font-bold py-3 rounded-xl text-sm transition-all cursor-pointer"
            >
              ← Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Valor ──
  if (etapa === "valor") return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
      <PosHeader evento={evento} session={session} onNavegar={navegarPara} onSair={sairDoSistema} voltarFn={() => { setValorTotal(""); setEtapa(cartaoEncontrado ? "busca" : "novo_cliente"); }} tituloExtra="Valor da Recarga" />
      <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">Valor da Recarga</h2>
      <p className="text-blue-200 text-lg sm:text-xl font-semibold mb-6">Cliente: <span className="text-white font-black">{nome || cartaoEncontrado?.cliente?.nome}</span></p>
      <div className="bg-white/10 rounded-3xl p-5 sm:p-6 mb-6">
        <p className="text-blue-200 font-bold mb-2">Valor (R$)</p>
        <input type="number" value={valorTotal} onChange={e=>setValorTotal(e.target.value)} placeholder="0,00" className="w-full bg-transparent text-white text-4xl sm:text-5xl font-black focus:outline-none placeholder-white/30 text-center" />
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mb-8">
        {["30","50","80","100","150","200"].map(v => (
          <button key={v} onClick={() => setValorTotal(v)} className={`py-3.5 sm:py-4 rounded-2xl font-black text-lg sm:text-xl cursor-pointer ${valorTotal===v?"bg-white text-[#1D3461]":"bg-white/10 text-white"}`} style={{minHeight:"52px"}}>R$ {v}</button>
        ))}
      </div>
      <button onClick={() => {
        setPagamentos([]);
        setMetodoAtual("");
        setValorRecebido("");
        setPixQrCode("");
        setPixCopiaCola("");
        setPixTxid("");
        setPixGerado(false);
        setCardName("");
        setCardNumber("");
        setCardExpiry("");
        setCardCvc("");
        setUsarCheckoutOffline(false);
        setSavedCardToken("");
        setSavedCardBrand("");
        setSavedCardLastDigits("");
        setUsarCartaoSalvo(false);
        setErro("");
        setEtapa("pagamento");
      }} disabled={!valorTotal||parseFloat(valorTotal)<=0} className="w-full bg-green-500 text-white font-black text-xl sm:text-2xl py-5 sm:py-6 rounded-3xl shadow-2xl disabled:opacity-40 mt-auto cursor-pointer" style={{minHeight:"68px"}}>Avançar p/ Pagamento →</button>
    </div>
  );

  // ── Novo Cliente ──
  if (etapa === "novo_cliente") return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
      <PosHeader evento={evento} session={session} onNavegar={navegarPara} onSair={sairDoSistema} voltarFn={() => setEtapa("inicio")} tituloExtra="Novo Cliente" />
      <h2 className="text-2xl sm:text-3xl font-black text-white mb-6">Novo Cliente</h2>
      {erro && <p className="bg-red-600 text-white p-3 rounded-xl mb-4 font-bold border border-red-500 text-sm">{erro}</p>}
      <div className="space-y-4 sm:space-y-5 flex-1">
        <div>
          <label className="text-white font-black text-lg sm:text-xl mb-2 block">Nome completo <span className="text-red-400">*</span></label>
          <input type="text" value={nome} onChange={e=>setNome(e.target.value)} placeholder="Ex: João Silva" className="w-full bg-white/10 border-2 border-white/20 text-white placeholder-blue-300 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 text-lg sm:text-xl font-semibold focus:outline-none focus:border-white" />
        </div>
        <div>
          <label className="text-white font-black text-lg sm:text-xl mb-2 block">CPF <span className="text-blue-300 text-sm sm:text-base font-semibold">(opcional)</span></label>
          <input type="text" value={cpf} onChange={e=>handleCpfChange(e.target.value)} placeholder="000.000.000-00" className="w-full bg-white/10 border-2 border-white/20 text-white placeholder-blue-300 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 text-lg sm:text-xl font-semibold focus:outline-none focus:border-white" />
        </div>
        <div>
          <label className="text-white font-black text-lg sm:text-xl mb-2 block">Celular <span className="text-blue-300 text-sm sm:text-base font-semibold">(opcional)</span></label>
          <input type="tel" value={celular} onChange={e=>handleCelularChange(e.target.value)} placeholder="(11) 99999-9999" className="w-full bg-white/10 border-2 border-white/20 text-white placeholder-blue-300 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 text-lg sm:text-xl font-semibold focus:outline-none focus:border-white" />
        </div>
      </div>
      <button onClick={() => setEtapa("valor")} disabled={!nome.trim()} className="w-full bg-white text-[#1D3461] font-black text-xl sm:text-2xl py-5 sm:py-6 rounded-3xl shadow-2xl disabled:opacity-40 mt-8 cursor-pointer" style={{minHeight:"68px"}}>Avançar →</button>
    </div>
  );

  // ── Busca de Cliente ──
  if (etapa === "busca") return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
      <PosHeader evento={evento} session={session} onNavegar={navegarPara} onSair={sairDoSistema} voltarFn={() => setEtapa("inicio")} tituloExtra="Buscar Cliente" />
      <h2 className="text-2xl sm:text-3xl font-black text-white mb-1">Buscar Cliente</h2>
      <p className="text-blue-200 text-base sm:text-lg mb-5">Para recarga ou reemissão de QR</p>
      {erro && <p className="bg-red-600 text-white p-3 rounded-xl mb-4 font-bold border border-red-500 text-sm">{erro}</p>}
      <div className="flex gap-2.5 mb-6">
        <input value={termoBusca} onChange={e=>setTermoBusca(e.target.value)} onKeyDown={e=>e.key==="Enter"&&buscarCliente()} placeholder="Nome, CPF ou Celular..." className="flex-1 min-w-0 bg-white/10 border-2 border-white/20 text-white placeholder-blue-300 rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 text-base sm:text-xl font-semibold focus:outline-none focus:border-white" />
        <button onClick={buscarCliente} disabled={buscando} className="bg-white text-[#1D3461] font-black px-5 sm:px-6 py-3.5 sm:py-4 rounded-2xl cursor-pointer shrink-0">🔍</button>
      </div>
      <div className="space-y-3">
        {buscando && <p className="text-blue-200 text-center">Buscando...</p>}
        {resultadosBusca.map(c => (
          <div key={c.id} className="bg-white rounded-3xl p-4 sm:p-5">
            <div className="flex justify-between items-start mb-3 gap-2">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-black text-gray-900 truncate">{c.cliente.nome}</h3>
                {c.cliente.cpf && <p className="text-gray-400 text-xs sm:text-sm">{c.cliente.cpf}</p>}
              </div>
              <p className="text-green-600 font-black text-xl sm:text-2xl shrink-0">R$ {c.saldo.toFixed(2).replace(".",",")}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => {
                setCartaoEncontrado(c);
                setNome(c.cliente.nome);
                setCpf(c.cliente.cpf || "");
                if (c.cliente.creditCardToken) {
                  setSavedCardToken(c.cliente.creditCardToken);
                  setSavedCardBrand(c.cliente.creditCardBrand || "");
                  setSavedCardLastDigits(c.cliente.creditCardLastDigits || "");
                  setUsarCartaoSalvo(true);
                } else {
                  setSavedCardToken("");
                  setSavedCardBrand("");
                  setSavedCardLastDigits("");
                  setUsarCartaoSalvo(false);
                }
                setPagamentos([]);
                setEtapa("valor");
              }} className="bg-[#1D3461] text-white font-black py-3 rounded-2xl text-sm sm:text-base cursor-pointer" style={{minHeight:"48px"}}>💳 Recarregar</button>
              <button onClick={() => { setCartaoEncontrado(c); setCodigoCartao(c.codigo); setEtapa("qrcode"); }} className="bg-gray-100 text-gray-900 font-black py-3 rounded-2xl text-sm sm:text-base cursor-pointer" style={{minHeight:"48px"}}>📱 Ver QR</button>
            </div>
          </div>
        ))}
        {!buscando && resultadosBusca.length === 0 && termoBusca && <p className="text-blue-300 text-center">Nenhum cliente encontrado</p>}
      </div>
    </div>
  );

  // ── Início ──
  return (
    <div className="min-h-screen bg-[#1D3461] flex flex-col p-4 sm:p-6">
      <PosHeader evento={evento} session={session} onNavegar={navegarPara} onSair={sairDoSistema} />

      {/* Master Event Selector */}
      {isMaster && (
        <div className="bg-white/10 p-4 rounded-2xl mb-6 border border-white/10 text-center">
          <label className="block text-blue-200 text-xs font-bold uppercase tracking-widest mb-1.5">Operando como MASTER. Selecione o Evento para Testes:</label>
          <select
            value={selectedEventoId}
            onChange={(e) => {
              setSelectedEventoId(e.target.value);
              if (e.target.value) localStorage.setItem("activeEventoId", e.target.value);
            }}
            className="w-full max-w-xs bg-white text-gray-900 font-bold px-3 py-2 rounded-xl outline-none"
          >
            <option value="">Selecione o Evento...</option>
            {eventosMaster.map(evt => (
              <option key={evt.id} value={evt.id}>{evt.nome}</option>
            ))}
          </select>
        </div>
      )}

      {/* Warning banner for regular operators without an event */}
      {!eventoId && !isMaster && (
        <div className="bg-red-500/20 border-2 border-red-400/40 text-red-200 p-4 rounded-2xl mb-6 font-bold text-center text-sm">
          ⚠️ Alerta: Este operador não possui nenhum evento vinculado. Vincule-o a um evento no painel Master para realizar transações.
        </div>
      )}

      <div className="flex-1 flex flex-col justify-center space-y-4">
        <button
          onClick={() => {
            novoAtendimento();
            setCodigoManualPos("");
            setEtapa("scanner_pos");
            setScannerPosAtivo(true);
          }}
          disabled={!eventoId}
          className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xl sm:text-2xl py-7 sm:py-8 rounded-3xl shadow-2xl flex items-center justify-center gap-4 disabled:opacity-50 cursor-pointer transition-all"
          style={{ minHeight: "76px" }}
        >
          <span className="text-3xl sm:text-4xl">📷</span> Bipar QR Code (Recarga Rápida)
        </button>
        <button onClick={() => { novoAtendimento(); setEtapa("novo_cliente"); }} disabled={!eventoId} className="w-full bg-white text-[#1D3461] font-black text-xl sm:text-2xl py-7 sm:py-8 rounded-3xl shadow-2xl flex items-center justify-center gap-4 disabled:opacity-50 cursor-pointer" style={{minHeight:"76px"}}>
          <span className="text-3xl sm:text-4xl">👤</span> Novo Cliente
        </button>
        <button onClick={() => { novoAtendimento(); setEtapa("busca"); }} disabled={!eventoId} className="w-full bg-white/10 text-white border-2 border-white/20 font-black text-xl sm:text-2xl py-7 sm:py-8 rounded-3xl flex items-center justify-center gap-4 disabled:opacity-50 cursor-pointer" style={{minHeight:"76px"}}>
          <span className="text-3xl sm:text-4xl">🔍</span> Buscar Cliente
        </button>
      </div>
      <p className="text-blue-300 text-center text-sm sm:text-base font-semibold mt-8">La More Eventos • Caixa</p>
    </div>
  );
}
