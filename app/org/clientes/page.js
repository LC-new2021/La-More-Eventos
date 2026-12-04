"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function maskCpf(cpf) {
  if (!cpf) return "—";
  const c = cpf.replace(/\D/g, "");
  if (c.length !== 11) return cpf;
  return `${c.slice(0, 3)}.***.***-${c.slice(9)}`;
}

function maskPhone(phone) {
  if (!phone) return "—";
  const p = phone.replace(/\D/g, "");
  if (p.length === 11) return `(${p.slice(0, 2)}) *****-${p.slice(7)}`;
  if (p.length === 10) return `(${p.slice(0, 2)}) ****-${p.slice(6)}`;
  return phone;
}

export default function ClientesPage({ isMasterView = false }) {
  const { data: session, status } = useSession();
  const isSupport =
    session?.user?.role === "SUPORTE_OPERACIONAL" ||
    session?.user?.role === "CLIENTE" ||
    session?.user?.role === "SUPORTE";

  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("ativos"); // ativos | desativados | todos
  const [error, setError] = useState("");
  const [estornando, setEstornando] = useState(null);

  // States para Edição de Dados do Cliente
  const [clienteEdicao, setClienteEdicao] = useState(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  // States para Estorno Parcial / Ajuste de Saldo
  const [estornoModal, setEstornoModal] = useState(null);
  const [valorAjuste, setValorAjuste] = useState("");
  const [motivoAjuste, setMotivoAjuste] = useState("");
  const [salvandoEstorno, setSalvandoEstorno] = useState(false);

  const [eventoId, setEventoId] = useState(() => (typeof window !== "undefined" && isMasterView ? localStorage.getItem("activeEventoId") || null : null));
  const [eventos, setEventos] = useState([]);

  async function exportarClientesXLSX() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "La More Eventos";
    workbook.created = new Date();

    const ws = workbook.addWorksheet("Clientes", {
      properties: { tabColor: { argb: "FF1D3461" } },
    });
    ws.mergeCells("A1:G2");
    const titleCell = ws.getCell("A1");
    titleCell.value = "LA MORE EVENTOS - Relatório de Cadastro de Clientes";
    titleCell.font = { name: "Arial", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D3461" } };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };

    const headerRow = ws.getRow(4);
    headerRow.values = [
      "Status",
      "Nome",
      "Código Cartão",
      "CPF",
      "Celular",
      "Saldo Atual (R$)",
      "Cadastrado Por (Operador)",
    ];
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3B82F6" } };
    headerRow.alignment = { horizontal: "center" };

    clientes.forEach((c, index) => {
      const isMaster = isMasterView && session?.user?.role === "MASTER";
      const row = ws.addRow([
        c.status === "ENCERRADO" ? "DESATIVADO" : "ATIVO",
        c.cliente.nome,
        c.codigo,
        isMaster ? c.cliente.cpf || "" : maskCpf(c.cliente.cpf),
        isMaster ? c.cliente.celular || "" : maskPhone(c.cliente.celular),
        c.saldo,
        c.cadastradoPor || "Sistema",
      ]);
      if (index % 2 === 0)
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF9FAFB" } };
      row.getCell(6).numFmt = '"R$ "#,##0.00';
    });

    const totalSaldoXlsx = clientes.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
    const totRow = ws.addRow(["TOTAL", `${clientes.length} cartões`, "", "", "", totalSaldoXlsx, ""]);
    totRow.font = { bold: true };
    totRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    totRow.getCell(6).numFmt = '"R$ "#,##0.00';

    ws.columns = [
      { width: 15 },
      { width: 30 },
      { width: 15 },
      { width: 18 },
      { width: 18 },
      { width: 15 },
      { width: 30 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    saveAs(blob, "LaMore_Cadastro_Clientes.xlsx");
  }

  function exportarClientesPDF() {
    const doc = new jsPDF();
    doc.setFillColor(29, 52, 97);
    doc.rect(0, 0, 210, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("LA MORE EVENTOS", 14, 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const evNome = eventos.find((e) => e.id === eventoId)?.nome || "Evento Ativo";
    doc.text(`Cadastro de Clientes (${evNome}) | ${clientes.length} cartões`, 14, 20);

    const isMaster = isMasterView && session?.user?.role === "MASTER";
    const totalSaldoPdf = clientes.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
    const body = [
      ...clientes.map((c) => [
        c.status === "ENCERRADO" ? "DESATIVADO" : "ATIVO",
        c.cliente.nome,
        c.codigo,
        isMaster ? c.cliente.cpf || "—" : maskCpf(c.cliente.cpf),
        isMaster ? c.cliente.celular || "—" : maskPhone(c.cliente.celular),
        `R$ ${Number(c.saldo || 0).toFixed(2).replace(".", ",")}`,
        c.cadastradoPor || "Sistema",
      ]),
      ["TOTAL", `${clientes.length} cartões`, "", "", "", `R$ ${totalSaldoPdf.toFixed(2).replace(".", ",")}`, ""],
    ];

    autoTable(doc, {
      startY: 32,
      head: [["Status", "Nome", "Código", "CPF", "Celular", "Saldo (R$)", "Cadastrado Por"]],
      body,
      theme: "grid",
      headStyles: { fillColor: [29, 52, 97], textColor: [255, 255, 255], fontSize: 8 },
      styles: { fontSize: 7.8 },
      didParseCell: (data) => {
        if (data.row.index === body.length - 1) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [226, 232, 240];
        }
      },
    });

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(120, 130, 145);
      doc.text("La More Eventos • Cadastro de Clientes", 14, 289);
      doc.text(`Página ${i} de ${pageCount}`, 196, 289, { align: "right" });
    }

    doc.save(`LaMoreEventos_Cadastro_Clientes.pdf`);
  }

  useEffect(() => {
    if (session && session.user) {
      if (session.user.role === "MASTER" || isMasterView) {
        fetch("/api/eventos")
          .then((res) => res.json())
          .then((data) => {
            if (data && data.length > 0) {
              setEventos(data);
              const stored = typeof window !== "undefined" ? localStorage.getItem("activeEventoId") : null;
              const existe = data.find((e) => e.id === stored);
              const idToSet = existe ? stored : data[0].id;
              if (typeof window !== "undefined") localStorage.setItem("activeEventoId", idToSet);
              setEventoId(idToSet);
            } else {
              setLoading(false);
            }
          })
          .catch((err) => {
            console.error(err);
            setLoading(false);
          });
      } else {
        // Non-master: STRICTLY bound to session.user.eventoId. NEVER read localStorage or other events!
        if (session.user.eventoId) {
          setEventoId(session.user.eventoId);
        } else {
          setEventoId(null);
          setLoading(false);
        }
      }
    }
  }, [session, isMasterView]);

  useEffect(() => {
    if (eventoId) {
      carregarClientes();
    }
  }, [eventoId, busca]);

  const carregarClientes = async () => {
    try {
      const res = await fetch(`/api/clientes?eventoId=${eventoId}&q=${busca}`);
      const data = await res.json();
      if (data.error) setError(data.error);
      else setClientes(Array.isArray(data) ? data : []);
    } catch (e) {
      setError("Erro ao buscar lista de clientes");
    } finally {
      setLoading(false);
    }
  };

  const handleEstornar = async (codigo, saldo, nomeCliente) => {
    if (saldo <= 0) return alert("Este cartão não tem saldo para devolver.");
    if (
      !window.confirm(
        `Você quer realmente DEVOLVER e ZERAR o saldo de R$ ${saldo.toFixed(2).replace(".", ",")} do cliente "${nomeCliente}" (Cartão ${codigo})?`
      )
    )
      return;

    setEstornando(codigo);
    try {
      const res = await fetch(`/api/org/clientes/estorno`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      carregarClientes();
      alert("Saldo devolvido e zerado com sucesso!");
    } catch (e) {
      alert("Erro: " + e.message);
    } finally {
      setEstornando(null);
    }
  };

  // Salvar Edição de Dados do Cliente
  const handleSalvarEdicao = async (e) => {
    e.preventDefault();
    if (!clienteEdicao?.nome?.trim()) {
      alert("O nome do cliente é obrigatório.");
      return;
    }
    setSalvandoEdicao(true);
    try {
      const res = await fetch("/api/clientes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clienteId: clienteEdicao.id,
          nome: clienteEdicao.nome.trim(),
          cpf: clienteEdicao.cpf ? clienteEdicao.cpf.replace(/\D/g, "") : "",
          celular: clienteEdicao.celular ? clienteEdicao.celular.replace(/\D/g, "") : "",
          email: clienteEdicao.email ? clienteEdicao.email.trim() : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar alterações");
      alert("Dados do cliente atualizados com sucesso!");
      setClienteEdicao(null);
      carregarClientes();
    } catch (err) {
      alert("Erro: " + err.message);
    } finally {
      setSalvandoEdicao(false);
    }
  };

  // Executar Ajuste / Estorno Parcial de Saldo
  const handleExecutarAjusteEstorno = async (e) => {
    e.preventDefault();
    const valNum = parseFloat(valorAjuste.replace(",", "."));
    if (isNaN(valNum) || valNum <= 0) {
      alert("Por favor, informe um valor válido para estorno/ajuste.");
      return;
    }
    if (valNum > estornoModal.saldo) {
      alert(`O valor de ajuste (R$ ${valNum.toFixed(2)}) não pode ser superior ao saldo atual (R$ ${estornoModal.saldo.toFixed(2)}).`);
      return;
    }

    const confirmou = window.confirm(
      `Confirma o ESTORNO PARCIAL de R$ ${valNum.toFixed(2).replace(".", ",")} do cliente "${estornoModal.nomeCliente}"?\n\n` +
      `Saldo Atual: R$ ${estornoModal.saldo.toFixed(2).replace(".", ",")}\n` +
      `Novo Saldo Restante: R$ ${(estornoModal.saldo - valNum).toFixed(2).replace(".", ",")}`
    );
    if (!confirmou) return;

    setSalvandoEstorno(true);
    try {
      const res = await fetch("/api/org/clientes/estorno", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: estornoModal.codigo,
          valor: valNum,
          motivo: motivoAjuste.trim() || "Ajuste manual de saldo",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao processar estorno");
      alert(`Ajuste de R$ ${valNum.toFixed(2).replace(".", ",")} concluído com sucesso!\nNovo saldo: R$ ${data.novoSaldo.toFixed(2).replace(".", ",")}`);
      setEstornoModal(null);
      setValorAjuste("");
      setMotivoAjuste("");
      carregarClientes();
    } catch (err) {
      alert("Erro: " + err.message);
    } finally {
      setSalvandoEstorno(false);
    }
  };

  const handleExcluirCliente = async (cartaoId, nomeCliente = "", codigoCartao = "") => {
    const confirmou = window.confirm(
      `⚠️ CONFIRMAÇÃO DE EXCLUSÃO DEFINITIVA\n\n` +
      `Você quer realmente EXCLUIR DEFINITIVAMENTE o cliente "${nomeCliente}" (Cartão ${codigoCartao})?\n\n` +
      `• O cliente e o cartão serão removidos permanentemente da base de dados.\n` +
      `• Todas as movimentações deste cartão serão limpas.\n\n` +
      `Deseja realmente excluir em definitivo?`
    );
    if (!confirmou) return;

    try {
      const res = await fetch("/api/org/clientes/excluir", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cartaoId,
          codigo: codigoCartao,
          eventoId: eventoId || session?.user?.eventoId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao excluir cliente");

      alert(data.message || `Cliente "${nomeCliente}" excluído com sucesso!`);
      carregarClientes();
    } catch (err) {
      alert("Erro ao excluir cliente: " + err.message);
    }
  };

  const alterarStatusCartao = async (cartaoId, novoStatus, nomeCliente = "", codigoCartao = "") => {
    if (novoStatus === "CANCELADO") {
      if (isSupport) {
        alert("O perfil Suporte Operacional não possui permissão para excluir clientes.");
        return;
      }
      const confirmouExclusao = window.confirm(
        `⚠️ CONFIRMAÇÃO DE EXCLUSÃO\n\nVocê quer realmente cancelar/excluir o cliente "${nomeCliente}" (Cartão ${codigoCartao})?\n\n💡 Dica: Se quiser apenas bloquear/desativar o cartão temporariamente para reativar depois, clique em "Cancelar" e use o botão "Desativar".\n\nDeseja realmente EXCLUIR este cliente definitivamente? (Todas as movimentações já realizadas permanecerão salvas nos relatórios detalhados)`
      );
      if (!confirmouExclusao) return;
    }

    try {
      const res = await fetch("/api/org/clientes/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventoId, cartaoId, status: novoStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      carregarClientes();
    } catch (e) {
      alert("Erro: " + e.message);
    }
  };

  const alterarStatusTodosCartoes = async (novoStatus) => {
    const acao = novoStatus === "ATIVO" ? "REATIVAR" : "ENCERRAR";
    const promptMsg =
      novoStatus === "ATIVO"
        ? "ATENÇÃO: Isso irá REATIVAR TODOS OS CARTÕES deste evento, liberando novamente o acesso e consumo de todos os clientes.\n\nDigite 'REATIVAR' para confirmar:"
        : "ATENÇÃO: Isso irá ENCERRAR/DESATIVAR TODOS OS CARTÕES deste evento, bloqueando o acesso de todos os clientes à carteira digital.\n\nDigite 'ENCERRAR' para confirmar:";

    const p = prompt(promptMsg);
    if (p !== acao) return;

    try {
      const res = await fetch("/api/org/clientes/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventoId, status: novoStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      alert(
        data.message ||
          `${novoStatus === "ATIVO" ? "Reativação" : "Encerramento"} concluído com sucesso!`
      );
      carregarClientes();
    } catch (e) {
      alert("Erro: " + e.message);
    }
  };

  const zerarTodosSaldosEvento = async () => {
    if (!eventoId) {
      alert("Selecione um evento primeiro.");
      return;
    }
    const qtdComSaldo = clientes.filter((c) => Number(c.saldo || 0) > 0).length;
    if (qtdComSaldo === 0) {
      alert("Não há nenhum cartão com saldo positivo neste evento.");
      return;
    }
    const p = prompt(
      `⚠️ LIMPEZA GERAL DE SALDO (EXCLUSIVO MASTER)\n\n` +
      `Isso irá ZERAR o saldo de TODOS os ${qtdComSaldo} cartões com crédito neste evento (Total em aberto: R$ ${totalSaldo.toFixed(2).replace(".", ",")}), registrando cada baixa na auditoria.\n\n` +
      `Digite exatamente 'ZERAR' para confirmar:`
    );
    if (p !== "ZERAR") return;

    try {
      const res = await fetch("/api/master/clientes/zerar-saldos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventoId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao zerar saldos");
      alert(data.message || "Saldos zerados com sucesso!");
      carregarClientes();
    } catch (e) {
      alert("Erro: " + e.message);
    }
  };

  const totalSaldo = clientes.reduce((acc, c) => acc + (c.saldo || 0), 0);
  const totalAtivos = clientes.filter((c) => c.status !== "ENCERRADO").length;
  const totalEncerrados = clientes.filter((c) => c.status === "ENCERRADO").length;

  const clientesFiltrados = clientes.filter((c) => {
    if (c.status === "CANCELADO") return false;
    if (statusFiltro === "ativos") return c.status !== "ENCERRADO";
    if (statusFiltro === "desativados") return c.status === "ENCERRADO";
    return true;
  });

  if (status === "loading" || (loading && !clientes.length && !error)) {
    return (
      <div className="flex flex-col items-center justify-center py-24 min-h-[350px]">
        <div className="w-10 h-10 border-4 border-[#1D3461] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-[#1D3461] font-black text-base animate-pulse">Carregando dados de clientes...</p>
      </div>
    );
  }

  if (!eventoId) {
    return (
      <div className="bg-white rounded-3xl p-10 text-center border-2 border-gray-100 shadow-sm mt-8 max-w-lg mx-auto">
        <span className="text-5xl block mb-3">🎪</span>
        <h3 className="text-[#1D3461] text-xl font-black mb-1">Nenhum evento selecionado</h3>
        <p className="text-gray-500 font-medium text-sm">
          Selecione ou vincule um evento ativo para gerenciar a carteira de clientes.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-3xl sm:text-4xl font-black text-[#1D3461]">Clientes</h2>
          <p className="text-gray-500 text-base sm:text-lg font-semibold mt-1">
            {clientes.length} cartões ({totalAtivos} ativos · {totalEncerrados} desativados/encerrados)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isSupport && (
            <>
              <button
                onClick={() => alterarStatusTodosCartoes("ATIVO")}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm px-4 py-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Reativar todos os cartões do evento"
              >
                <span>🔓</span> Reativar Todos
              </button>
              <button
                onClick={() => alterarStatusTodosCartoes("ENCERRADO")}
                className="bg-gray-800 hover:bg-black text-white font-black text-sm px-4 py-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Desativar/Encerrar todos os cartões do evento"
              >
                <span>🔒</span> Desativar Todos
              </button>
              {session?.user?.role === "MASTER" && (
                <button
                  onClick={zerarTodosSaldosEvento}
                  className="bg-rose-700 hover:bg-rose-800 text-white font-black text-sm px-4 py-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                  title="Zerar em massa o saldo de todos os cartões deste evento (Exclusivo Master)"
                >
                  <span>💸</span> Zerar Todos os Saldos
                </button>
              )}
            </>
          )}
          <button
            onClick={exportarClientesXLSX}
            className="bg-green-600 text-white font-black text-sm px-4 py-3 rounded-xl hover:bg-green-700 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <span>📊</span> Excel
          </button>
          <button
            onClick={exportarClientesPDF}
            className="bg-red-600 text-white font-black text-sm px-4 py-3 rounded-xl hover:bg-red-700 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <span>📄</span> PDF
          </button>
        </div>
      </div>

      {/* SELETOR DE EVENTO PARA O PAINEL MASTER */}
      {(isMasterView || session?.user?.role === "MASTER") && eventos.length > 0 && (
        <div className="bg-white p-5 rounded-3xl border-2 border-gray-100 shadow-sm mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-auto flex-1">
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
              Filtrar Clientes por Evento
            </label>
            <select
              value={eventoId || ""}
              onChange={(e) => {
                setEventoId(e.target.value);
                localStorage.setItem("activeEventoId", e.target.value);
              }}
              className="w-full bg-gray-50 border-2 border-gray-200 focus:border-[#1D3461] rounded-xl px-4 py-2.5 font-bold text-[#1D3461] outline-none transition-all"
            >
              {eventos.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  🎪 {ev.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="text-right text-xs font-bold text-gray-400">
            Alternando base de clientes em tempo real
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border-2 border-red-500/20 text-red-700 p-4 rounded-2xl mb-6 font-bold">
          ⚠️ {error}
        </div>
      )}

      {/* Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-blue-50 border-2 border-blue-100 rounded-3xl p-5">
          <span className="text-3xl sm:text-4xl">👤</span>
          <p className="text-2xl sm:text-3xl font-black text-blue-700 mt-2">{clientes.length}</p>
          <p className="text-blue-600 font-bold text-sm sm:text-lg">Total de Cartões</p>
        </div>
        <div className="bg-yellow-50 border-2 border-yellow-100 rounded-3xl p-5">
          <span className="text-3xl sm:text-4xl">⏳</span>
          <p className="text-2xl sm:text-3xl font-black text-yellow-700 mt-2">
            R$ {totalSaldo.toFixed(2).replace(".", ",")}
          </p>
          <p className="text-yellow-600 font-bold text-sm sm:text-lg">Saldo em Aberto</p>
        </div>
        <div className="bg-green-50 border-2 border-green-100 rounded-3xl p-5">
          <span className="text-3xl sm:text-4xl">📱</span>
          <p className="text-2xl sm:text-3xl font-black text-green-700 mt-2">
            {clientes.filter((c) => c.cadastradoPor === "Sistema / Outro").length}
          </p>
          <p className="text-green-600 font-bold text-sm sm:text-lg">Auto-cadastro (QR)</p>
        </div>
        <div className="bg-purple-50 border-2 border-purple-100 rounded-3xl p-5">
          <span className="text-3xl sm:text-4xl">🏪</span>
          <p className="text-2xl sm:text-3xl font-black text-purple-700 mt-2">
            {clientes.filter((c) => c.cadastradoPor !== "Sistema / Outro").length}
          </p>
          <p className="text-purple-600 font-bold text-sm sm:text-lg">Cadastros no Caixa</p>
        </div>
      </div>

      {/* Abas Ativos vs Desativados + Busca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border-2 border-gray-100 shadow-sm">
          <button
            onClick={() => setStatusFiltro("ativos")}
            className={`px-4 py-2.5 rounded-xl font-black text-sm sm:text-base transition-all flex items-center gap-2 ${
              statusFiltro === "ativos"
                ? "bg-green-600 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <span>✅ Clientes Ativos</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                statusFiltro === "ativos"
                  ? "bg-white/20 text-white"
                  : "bg-green-100 text-green-800"
              }`}
            >
              {totalAtivos}
            </span>
          </button>

          <button
            onClick={() => setStatusFiltro("desativados")}
            className={`px-4 py-2.5 rounded-xl font-black text-sm sm:text-base transition-all flex items-center gap-2 ${
              statusFiltro === "desativados"
                ? "bg-amber-500 text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <span>⏸️ Clientes Desativados</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                statusFiltro === "desativados"
                  ? "bg-white/20 text-white"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {totalEncerrados}
            </span>
          </button>

          <button
            onClick={() => setStatusFiltro("todos")}
            className={`px-4 py-2.5 rounded-xl font-black text-sm sm:text-base transition-all flex items-center gap-2 ${
              statusFiltro === "todos"
                ? "bg-[#1D3461] text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <span>📋 Todos</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-black ${
                statusFiltro === "todos"
                  ? "bg-white/20 text-white"
                  : "bg-gray-100 text-gray-700"
              }`}
            >
              {clientes.length}
            </span>
          </button>
        </div>

        <div className="flex-1 max-w-md">
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="🔍 Buscar por nome, CPF ou código..."
            className="w-full bg-white border-2 border-gray-200 rounded-2xl px-4 py-2.5 text-sm sm:text-base font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"
          />
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-3xl border-2 border-gray-100 overflow-hidden shadow-sm">
        <div className="grid grid-cols-12 gap-4 px-6 py-4 bg-gray-50 border-b border-gray-100">
          <p className="col-span-7 md:col-span-4 text-xs font-black text-gray-400 uppercase tracking-widest">
            Cliente
          </p>
          <p className="hidden md:block md:col-span-2 text-xs font-black text-gray-400 uppercase tracking-widest">
            CPF
          </p>
          <p className="hidden md:block md:col-span-2 text-xs font-black text-gray-400 uppercase tracking-widest">
            Celular
          </p>
          <p className="col-span-5 md:col-span-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">
            Saldo / Ações
          </p>
        </div>

        <div className="divide-y divide-gray-50">
          {loading ? (
            <p className="text-center text-gray-400 font-semibold text-lg py-12">
              Carregando lista...
            </p>
          ) : clientesFiltrados.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-gray-400 font-semibold text-lg">
                {statusFiltro === "desativados"
                  ? "Nenhum cliente desativado no momento."
                  : "Nenhum cliente encontrado."}
              </p>
            </div>
          ) : (
            clientesFiltrados.map((c) => (
              <div
                key={c.id}
                className={`grid grid-cols-12 gap-4 px-5 sm:px-6 py-4 items-center transition-colors ${
                  c.status === "ENCERRADO"
                    ? "bg-amber-50/40 hover:bg-amber-50/70"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="col-span-7 md:col-span-4">
                  <p className="font-black text-gray-900 text-base sm:text-lg">{c.cliente.nome}</p>
                  <div className="flex flex-wrap gap-1 md:gap-2 items-center text-xs font-bold text-gray-400 mt-0.5">
                    <span className="uppercase font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">
                      Cód: {c.codigo}
                    </span>
                    <span>•</span>
                    <span className="text-blue-500/80">Reg: {c.cadastradoPor}</span>
                    {c.cliente.cpf && (
                      <span className="md:hidden">
                        • CPF:{" "}
                        {isMasterView && session?.user?.role === "MASTER"
                          ? c.cliente.cpf
                          : maskCpf(c.cliente.cpf)}
                      </span>
                    )}
                  </div>
                </div>
                <p className="hidden md:block md:col-span-2 text-gray-500 font-semibold text-sm">
                  {isMasterView && session?.user?.role === "MASTER" ? (
                    c.cliente.cpf || <span className="text-gray-300 italic">—</span>
                  ) : (
                    <span>{maskCpf(c.cliente.cpf)}</span>
                  )}
                </p>
                <p className="hidden md:block md:col-span-2 text-gray-500 font-semibold text-sm">
                  {isMasterView && session?.user?.role === "MASTER" ? (
                    c.cliente.celular || <span className="text-gray-300 italic">—</span>
                  ) : (
                    <span>{maskPhone(c.cliente.celular)}</span>
                  )}
                </p>
                <div className="col-span-5 md:col-span-4 flex flex-col items-end gap-1.5">
                  <p
                    className={`font-black text-lg sm:text-xl text-right ${
                      c.saldo > 0 ? "text-green-600" : "text-gray-400"
                    }`}
                  >
                    R$ {c.saldo.toFixed(2).replace(".", ",")}
                  </p>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider ${
                        c.status === "ENCERRADO"
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      }`}
                    >
                      {c.status === "ENCERRADO" ? "⏸️ Desativado" : "● Ativo"}
                    </span>

                    {/* Botão Editar Dados do Cliente (Master, Organizador, Suporte Operacional) */}
                    <button
                      onClick={() =>
                        setClienteEdicao({
                          id: c.cliente.id,
                          nome: c.cliente.nome || "",
                          cpf: c.cliente.cpf || "",
                          celular: c.cliente.celular || "",
                          email: c.cliente.email || "",
                        })
                      }
                      className="bg-blue-50 hover:bg-blue-100 text-[#1D3461] border border-blue-200 font-black text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm flex items-center gap-1 cursor-pointer"
                      title="Editar dados cadastrais do cliente (Nome, CPF, Telefone)"
                    >
                      <span>✏️</span> Editar
                    </button>

                    {/* Botões de Estorno Parcial e Devolução Total (Master e Organizador) */}
                    {(isMasterView || session?.user?.role === "MASTER" || session?.user?.role === "ORGANIZADOR") && c.saldo > 0 && (
                      <>
                        <button
                          onClick={() => {
                            setEstornoModal({
                              codigo: c.codigo,
                              saldo: c.saldo,
                              nomeCliente: c.cliente.nome,
                            });
                            setValorAjuste("");
                            setMotivoAjuste("");
                          }}
                          className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm cursor-pointer"
                          title="Ajuste / Estorno Parcial de Saldo (Editar valor a deduzir)"
                        >
                          ✏️ Ajustar Saldo
                        </button>
                        <button
                          onClick={() => handleEstornar(c.codigo, c.saldo, c.cliente.nome)}
                          disabled={estornando === c.codigo}
                          className="bg-rose-500 hover:bg-rose-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm disabled:opacity-50 cursor-pointer"
                          title="Devolver e zerar saldo integral"
                        >
                          {estornando === c.codigo ? "..." : "Zerar"}
                        </button>
                      </>
                    )}

                    {/* Botão Desativar / Reativar */}
                    {c.status === "ENCERRADO" ? (
                      <button
                        onClick={() =>
                          alterarStatusCartao(c.id, "ATIVO", c.cliente.nome, c.codigo)
                        }
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm flex items-center gap-1 cursor-pointer"
                        title="Reativar acesso e consumo deste cartão"
                      >
                        <span>✅</span> Reativar
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          alterarStatusCartao(c.id, "ENCERRADO", c.cliente.nome, c.codigo)
                        }
                        className="bg-amber-500 hover:bg-amber-600 text-white font-black text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm flex items-center gap-1 cursor-pointer"
                        title="Desativar/Bloquear temporariamente este cartão"
                      >
                        <span>⏸️</span> Desativar
                      </button>
                    )}

                    {/* Botão Excluir Cliente Definitivo */}
                    <button
                      onClick={() =>
                        handleExcluirCliente(c.id, c.cliente.nome, c.codigo)
                      }
                      className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-black text-[10px] px-2.5 py-1 rounded-lg transition-all shadow-sm flex items-center gap-1 cursor-pointer"
                      title="Excluir este cliente definitivamente da base"
                    >
                      <span>🗑️</span> Excluir
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MODAL DE EDIÇÃO DE CLIENTE */}
      {clienteEdicao && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-black text-[#1D3461] mb-1 flex items-center gap-2">
              <span>✏️</span> Editar Dados do Cliente
            </h3>
            <p className="text-gray-500 text-xs font-semibold mb-4">
              Corrija eventuais erros de digitação de nome, CPF ou contato.
            </p>

            <form onSubmit={handleSalvarEdicao} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={clienteEdicao.nome}
                  onChange={(e) =>
                    setClienteEdicao({ ...clienteEdicao, nome: e.target.value })
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"
                  placeholder="Nome do cliente"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  CPF
                </label>
                <input
                  type="text"
                  value={clienteEdicao.cpf}
                  onChange={(e) =>
                    setClienteEdicao({ ...clienteEdicao, cpf: e.target.value })
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"
                  placeholder="000.000.000-00"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Celular / WhatsApp
                </label>
                <input
                  type="text"
                  value={clienteEdicao.celular}
                  onChange={(e) =>
                    setClienteEdicao({ ...clienteEdicao, celular: e.target.value })
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"
                  placeholder="(00) 00000-0000"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  E-mail (opcional)
                </label>
                <input
                  type="email"
                  value={clienteEdicao.email}
                  onChange={(e) =>
                    setClienteEdicao({ ...clienteEdicao, email: e.target.value })
                  }
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"
                  placeholder="cliente@exemplo.com"
                />
              </div>

              <div className="flex gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setClienteEdicao(null)}
                  disabled={salvandoEdicao}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl transition-all text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEdicao}
                  className="flex-1 bg-[#1D3461] hover:bg-[#112244] text-white font-bold py-2.5 rounded-xl transition-all shadow-md text-xs cursor-pointer disabled:opacity-50"
                >
                  {salvandoEdicao ? "Salvando..." : "Salvar Alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE ESTORNO PARCIAL / AJUSTE DE SALDO */}
      {estornoModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-black text-amber-700 mb-1 flex items-center gap-2">
              <span>✏️</span> Ajuste / Estorno Parcial de Saldo
            </h3>
            <p className="text-gray-500 text-xs font-semibold mb-4">
              Subtraia apenas um valor específico do cliente em caso de erro de digitação do caixa.
            </p>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
              <p className="text-xs font-bold text-gray-600">Cliente:</p>
              <p className="text-base font-black text-gray-900">{estornoModal.nomeCliente}</p>
              <div className="flex justify-between items-center mt-2 pt-2 border-t border-amber-200/60">
                <span className="text-xs text-gray-600 font-bold">Saldo Atual:</span>
                <span className="text-lg font-black text-emerald-700">
                  R$ {estornoModal.saldo.toFixed(2).replace(".", ",")}
                </span>
              </div>
            </div>

            <form onSubmit={handleExecutarAjusteEstorno} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Valor a Estornar / Subtrair (R$) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={valorAjuste}
                  onChange={(e) => setValorAjuste(e.target.value)}
                  className="w-full bg-gray-50 border-2 border-gray-200 rounded-xl px-3 py-2.5 text-base font-black text-gray-900 focus:outline-none focus:border-amber-600 font-mono"
                  placeholder="Ex: 30,00"
                />
                {parseFloat(valorAjuste.replace(",", ".")) > 0 && (
                  <p className="text-[11px] font-bold text-emerald-600 mt-1">
                    Novo saldo restante após estorno: R$ {Math.max(0, estornoModal.saldo - (parseFloat(valorAjuste.replace(",", ".")) || 0)).toFixed(2).replace(".", ",")}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Motivo do Ajuste (Opcional)
                </label>
                <input
                  type="text"
                  value={motivoAjuste}
                  onChange={(e) => setMotivoAjuste(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-amber-600"
                  placeholder="Ex: Caixa digitou R$ 80 em vez de 50"
                />
              </div>

              <div className="flex gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setEstornoModal(null)}
                  disabled={salvandoEstorno}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl transition-all text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEstorno}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 rounded-xl transition-all shadow-md text-xs cursor-pointer disabled:opacity-50"
                >
                  {salvandoEstorno ? "Processando..." : "Confirmar Estorno"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
