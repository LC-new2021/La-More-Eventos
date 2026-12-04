"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { exportarPlanilhaProdutosMaster } from "@/lib/exportProdutosXlsx";
import {
  exportarDiaADiaXLSX,
  exportarDiaADiaPDF,
  exportarRecebimentosXLSX,
  exportarRecebimentosPDF,
  exportarGeralXLSX,
  exportarGeralPDF,
  exportarVendasXLSX,
  exportarVendasPDF,
  exportarProdutosXLSX,
  exportarProdutosPDF,
  exportarOperadoresXLSX,
  exportarOperadoresPDF,
  exportarCortesiasXLSX,
  exportarCortesiasPDF,
} from "@/lib/exportRelatorios";

const COLORS_GRUPO = ["#1D3461", "#3B82F6", "#F59E0B", "#10B981", "#8B5CF6"];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    return (
      <div className="bg-white p-3 border-2 border-gray-100 rounded-xl shadow-lg">
        <p className="font-bold text-gray-900">{label || payload[0].name}</p>
        <p className="font-black text-[#1D3461] text-lg">
          R$ {payload[0].value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          {item.percent !== undefined && (
            <span className="text-sm text-gray-500 ml-2">({item.percent}%)</span>
          )}
        </p>
      </div>
    );
  }
  return null;
};

export default function MasterRelatoriosPage() {
  const { data: session, status } = useSession();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [aba, setAba] = useState("bi"); // bi | vendas | produtos | operadores | recebimentos | cortesias
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [buscaCortesia, setBuscaCortesia] = useState("");
  const [exportandoPlanilhaMaster, setExportandoPlanilhaMaster] = useState(false);

  const [eventoId, setEventoId] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("activeEventoId") || null : null));
  const [eventos, setEventos] = useState([]);

  useEffect(() => {
    if (session) {
      if (session.user.role === 'MASTER') {
        fetch("/api/eventos")
          .then((res) => res.json())
          .then((data) => {
            if (data && data.length > 0) {
              setEventos(data);
              const stored = localStorage.getItem("activeEventoId");
              const existe = data.find(e => e.id === stored);
              const idToSet = existe ? stored : data[0].id;
              localStorage.setItem("activeEventoId", idToSet);
              setEventoId(idToSet);
            }
          })
          .catch(console.error);
      } else {
        setEventoId(session.user.eventoId);
      }
    }
  }, [session]);

  useEffect(() => {
    if (eventoId) {
      carregarRelatorios();
    }
  }, [eventoId, dataInicio, dataFim]);

  const carregarRelatorios = async () => {
    try {
      let url = `/api/org/relatorios?eventoId=${eventoId}`;
      if (dataInicio) url += `&dataInicio=${dataInicio}`;
      if (dataFim) url += `&dataFim=${dataFim}`;
      const res = await fetch(url);
      const result = await res.json();
      if (result.error) setError(result.error);
      else setData(result);
    } catch (e) {
      setError("Erro ao carregar relatórios do evento");
    } finally {
      setLoading(false);
    }
  };

  if (status === "loading" || (loading && !data && !error)) {
    return (
      <div className="flex flex-col items-center justify-center py-24 min-h-[350px]">
        <div className="w-10 h-10 border-4 border-[#1D3461] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-[#1D3461] font-black text-base animate-pulse">Carregando dados de relatórios e BI...</p>
      </div>
    );
  }

  if (!eventoId) {
    return (
      <div className="bg-white rounded-3xl p-10 text-center border-2 border-gray-100 shadow-sm mt-8 max-w-lg mx-auto">
        <span className="text-5xl block mb-3">🎪</span>
        <h3 className="text-[#1D3461] text-xl font-black mb-1">Nenhum evento selecionado</h3>
        <p className="text-gray-500 font-medium text-sm">
          Selecione um evento ativo no topo para visualizar os relatórios e métricas de BI.
        </p>
      </div>
    );
  }

  const {
    eventoNome = "Evento",
    summary,
    vendasPorGrupo,
    vendasPorProduto,
    vendasPorOperador = [],
    vendasPorHora,
    recebimentos,
    resumoDiario = [],
    vendasMestre,
    cortesiasConsolidadas = [],
  } = data || {
    eventoNome: "Evento",
    summary: { totalRecarregado: 0, totalDebito: 0, totalEstorno: 0, saldoEmAberto: 0, totalCartoes: 0, totalPedidos: 0, ticketMedio: 0, totalCortesiasValor: 0, totalCortesiasConsumido: 0, totalCortesiasDevolvido: 0, totalCortesiasCartoesQtd: 0 },
    vendasPorGrupo: [],
    vendasPorProduto: [],
    vendasPorOperador: [],
    vendasPorHora: [],
    recebimentos: [],
    resumoDiario: [],
    vendasMestre: [],
    cortesiasConsolidadas: []
  };

  const handleExportarPlanilhaProdutosMaster = async () => {
    if (!eventoId) return;
    try {
      setExportandoPlanilhaMaster(true);
      const evObj = eventos.find((e) => e.id === eventoId);
      await exportarPlanilhaProdutosMaster({
        eventoId,
        eventoNome: evObj?.nome || eventoNome || "Evento",
      });
    } catch (e) {
      alert(e.message || "Erro ao exportar planilha de produtos.");
    } finally {
      setExportandoPlanilhaMaster(false);
    }
  };

  const cortesiasFiltradas = cortesiasConsolidadas.filter(p => {
    if (!buscaCortesia.trim()) return true;
    const q = buscaCortesia.toLowerCase();
    return p.clienteNome?.toLowerCase().includes(q) ||
           p.cartaoCodigo?.toLowerCase().includes(q) ||
           p.clienteCpf?.includes(q) ||
           p.clienteCelular?.includes(q);
  });

  const exportPayload = {
    eventoNome,
    dataInicio,
    dataFim,
    summary,
    resumoDiario,
    recebimentos,
    vendasMestre,
    vendasPorProduto,
    vendasPorOperador,
    cortesiasConsolidadas,
  };

  const handleExportarPDF = () => {
    if (aba === "diario") return exportarDiaADiaPDF(exportPayload);
    if (aba === "cortesias") return exportarCortesiasPDF(exportPayload);
    if (aba === "vendas") return exportarVendasPDF(exportPayload);
    if (aba === "produtos") return exportarProdutosPDF(exportPayload);
    if (aba === "operadores") return exportarOperadoresPDF(exportPayload);
    if (aba === "recebimentos") return exportarRecebimentosPDF(exportPayload);
    return exportarGeralPDF(exportPayload);
  };

  const handleExportarXLSX = () => {
    if (aba === "diario") return exportarDiaADiaXLSX(exportPayload);
    if (aba === "cortesias") return exportarCortesiasXLSX(exportPayload);
    if (aba === "vendas") return exportarVendasXLSX(exportPayload);
    if (aba === "produtos") return exportarProdutosXLSX(exportPayload);
    if (aba === "operadores") return exportarOperadoresXLSX(exportPayload);
    if (aba === "recebimentos") return exportarRecebimentosXLSX(exportPayload);
    return exportarGeralXLSX(exportPayload);
  };

  const getNomeAbaAtual = () => {
    switch (aba) {
      case "bi": return { titulo: "Visão Geral de BI", desc: "Painel de indicadores gerenciais e balanço financeiro" };
      case "diario": return { titulo: "Fechamento Dia a Dia", desc: "Movimento detalhado de cada dia do evento (recargas, meios de pagamento e consumos)" };
      case "vendas": return { titulo: "Vendas Gerais de Tabela", desc: "Extrato cronológico detalhado de todas as transações (incluindo itens/clientes/operadores desativados ou excluídos)" };
      case "produtos": return { titulo: "Relatório de Produtos", desc: "Ranking completo de vendas com produtos ativos, desativados, excluídos e histórico de valores" };
      case "operadores": return { titulo: "Relatório de Operadores", desc: "Movimentação consolidada por operador/usuário (ativos, desativados e excluídos)" };
      case "recebimentos": return { titulo: "Relatório de Recebimentos", desc: "Distribuição das recargas por forma de pagamento (consolidado e dia a dia)" };
      case "cortesias": return { titulo: "Cortesias por Pessoa", desc: "Consolidação de cortesias, recargas e consumo individual" };
      default: return { titulo: "Relatórios e BI", desc: "Dados consolidados do evento" };
    }
  };

  const infoAba = getNomeAbaAtual();

  return (
    <div className="max-w-6xl mx-auto pb-10">
      {/* Header e Filtros */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 bg-white p-6 rounded-3xl border-2 border-gray-100 shadow-sm">
        <div>
          <h2 className="text-3xl sm:text-4xl font-black text-[#1D3461]">{infoAba.titulo}</h2>
          <p className="text-gray-500 text-base sm:text-lg font-semibold mt-1">{infoAba.desc}</p>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          {session?.user?.role === 'MASTER' && eventos.length > 0 && (
            <div className="min-w-[220px]">
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Filtrar por Evento</label>
              <select
                value={eventoId || ""}
                onChange={(e) => {
                  setEventoId(e.target.value);
                  localStorage.setItem("activeEventoId", e.target.value);
                }}
                className="w-full bg-gray-50 border-2 border-gray-200 focus:border-[#1D3461] rounded-xl px-4 py-2 font-bold text-[#1D3461] outline-none transition-all"
              >
                {eventos.map(ev => (
                  <option key={ev.id} value={ev.id}>{ev.nome}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Data Inicial</label>
              <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="bg-gray-50 border-2 border-gray-200 rounded-xl px-4 py-2 font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"/>
            </div>
            <span className="text-gray-300 font-bold mb-2">-</span>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Data Final</label>
              <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="bg-gray-50 border-2 border-gray-200 rounded-xl px-4 py-2 font-semibold text-gray-900 focus:outline-none focus:border-[#1D3461]"/>
            </div>
            {(dataInicio || dataFim) && (
              <button
                type="button"
                onClick={() => { setDataInicio(""); setDataFim(""); }}
                className="mt-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs px-3 py-2.5 rounded-xl cursor-pointer transition-all"
                title="Mostrar todos os dias do evento"
              >
                ✕ Limpar Datas
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportarPlanilhaProdutosMaster}
              disabled={exportandoPlanilhaMaster}
              className="bg-amber-500 text-white font-black text-sm px-4 py-3 rounded-xl hover:bg-amber-600 transition-all flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
              title="Exclusivo Master: Baixar planilha de produtos ativos, desativados e alterações de valores"
            >
              <span>📋</span> {exportandoPlanilhaMaster ? "Exportando..." : "Planilha de Produtos (XLSX)"}
            </button>
            <button onClick={handleExportarXLSX} className="bg-green-600 text-white font-black text-sm px-5 py-3 rounded-xl hover:bg-green-700 transition-all flex items-center gap-2 shadow-sm cursor-pointer">
              <span>📊</span> {
                aba === 'diario' ? 'Excel (Dia a Dia)' :
                aba === 'cortesias' ? 'Excel (Cortesias)' :
                aba === 'vendas' ? 'Excel (Vendas Gerais)' :
                aba === 'produtos' ? 'Excel (Vendas Produtos)' :
                aba === 'operadores' ? 'Excel (Operadores)' :
                aba === 'recebimentos' ? 'Excel (Recebimentos)' :
                'Excel (BI Geral)'
              }
            </button>
            <button onClick={handleExportarPDF} className="bg-red-600 text-white font-black text-sm px-5 py-3 rounded-xl hover:bg-red-700 transition-all flex items-center gap-2 shadow-sm cursor-pointer">
              <span>📄</span> {
                aba === 'diario' ? 'PDF (Dia a Dia)' :
                aba === 'cortesias' ? 'PDF (Cortesias)' :
                aba === 'vendas' ? 'PDF (Vendas Gerais)' :
                aba === 'produtos' ? 'PDF (Produtos)' :
                aba === 'operadores' ? 'PDF (Operadores)' :
                aba === 'recebimentos' ? 'PDF (Recebimentos)' :
                'PDF (BI Geral)'
              }
            </button>
          </div>
        </div>
      </div>

      {/* Navegação de Abas */}
      <div className="flex gap-2 mb-8 overflow-x-auto pb-2 scrollbar-hide">
        {[
          { id: "bi", label: "📈 Visão Geral de BI" },
          { id: "diario", label: "📅 Dia a Dia" },
          { id: "vendas", label: "🧾 Vendas Gerais de Tabela" },
          { id: "produtos", label: "🍔 Produtos" },
          { id: "operadores", label: "👥 Operadores" },
          { id: "recebimentos", label: "💳 Recebimentos" },
          { id: "cortesias", label: "🎁 Cortesias por Pessoa" },
        ].map((a) => (
          <button
            key={a.id}
            onClick={() => setAba(a.id)}
            className={`px-5 py-3.5 rounded-2xl font-black text-base sm:text-lg whitespace-nowrap transition-all cursor-pointer ${
              aba === a.id ? "bg-[#1D3461] text-white shadow-lg" : "bg-white text-gray-500 border-2 border-gray-100 hover:border-gray-300"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      {/* ABA: FECHAMENTO DIA A DIA */}
      {aba === "diario" && (
        <div className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 bg-[#1D3461] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-2xl font-black">Fechamento Dia a Dia do Evento</h3>
              <p className="text-blue-200 text-sm font-semibold mt-0.5">
                Compare exatamente quanto foi recarregado (por forma de pagamento) e consumido em cada dia
              </p>
            </div>
            <span className="bg-white/20 text-white font-bold px-3 py-1 rounded-xl text-sm shrink-0">
              {resumoDiario.length} {resumoDiario.length === 1 ? "dia" : "dias"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-gray-50 border-b-2 border-gray-100 text-gray-500 uppercase text-[11px] font-black">
                  <th className="p-3.5">Data</th>
                  <th className="p-3.5 text-center">Novos Cartões</th>
                  <th className="p-3.5 text-center">Qtd Rec.</th>
                  <th className="p-3.5 text-right">Total Recarregado</th>
                  <th className="p-3.5 text-right">Pix</th>
                  <th className="p-3.5 text-right">Débito</th>
                  <th className="p-3.5 text-right">Crédito</th>
                  <th className="p-3.5 text-right">Dinheiro</th>
                  <th className="p-3.5 text-right">Total Consumido</th>
                  <th className="p-3.5 text-right">Estornos</th>
                  <th className="p-3.5 text-center">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {resumoDiario.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-gray-400 font-bold">
                      Nenhuma movimentação encontrada para o período selecionado.
                    </td>
                  </tr>
                ) : (
                  <>
                    {resumoDiario.map((d) => (
                      <tr key={d.dataKey} className="hover:bg-blue-50/50 transition-colors">
                        <td className="p-3.5 font-black text-[#1D3461] whitespace-nowrap">{d.data}</td>
                        <td className="p-3.5 text-center font-bold text-gray-700">{d.novosCartoes}</td>
                        <td className="p-3.5 text-center font-bold text-gray-700">{d.qtdRecargas}</td>
                        <td className="p-3.5 text-right font-black text-emerald-700 whitespace-nowrap">
                          R$ {d.totalRecarregado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {(d.pix + (d.cartaoOnline || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.debito.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.credito.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.dinheiro.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-black text-blue-700 whitespace-nowrap">
                          R$ {d.totalConsumido.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-bold text-red-600 whitespace-nowrap">
                          R$ {d.totalEstornado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-center">
                          <button
                            onClick={() => {
                              setDataInicio(d.dataKey);
                              setDataFim(d.dataKey);
                            }}
                            className="bg-blue-50 hover:bg-[#1D3461] text-[#1D3461] hover:text-white font-bold text-xs px-2.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap"
                          >
                            🔍 Filtrar Dia
                          </button>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-gray-100 font-black text-gray-900 border-t-2 border-gray-200">
                      <td className="p-3.5">TOTAL</td>
                      <td className="p-3.5 text-center">{resumoDiario.reduce((s, d) => s + d.novosCartoes, 0)}</td>
                      <td className="p-3.5 text-center">{resumoDiario.reduce((s, d) => s + d.qtdRecargas, 0)}</td>
                      <td className="p-3.5 text-right text-emerald-700 whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.totalRecarregado, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.pix + (d.cartaoOnline || 0), 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.debito, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.credito, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.dinheiro, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right text-blue-700 whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.totalConsumido, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-right text-red-600 whitespace-nowrap">
                        R$ {resumoDiario.reduce((s, d) => s + d.totalEstornado, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5"></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA: CORTESIAS POR PESSOA */}
      {aba === "cortesias" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-purple-50 border-2 border-purple-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">🎁</span>
              <p className="text-3xl font-black text-purple-700">R$ {(summary.totalCortesiasValor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              <p className="text-purple-600 font-bold text-sm mt-1">Total Concedido em Cortesia</p>
            </div>
            <div className="bg-blue-50 border-2 border-blue-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">👥</span>
              <p className="text-3xl font-black text-blue-700">{summary.totalCortesiasCartoesQtd || 0}</p>
              <p className="text-blue-600 font-bold text-sm mt-1">Pessoas Beneficiadas</p>
            </div>
            <div className="bg-emerald-50 border-2 border-emerald-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">🍔</span>
              <p className="text-3xl font-black text-emerald-700">R$ {(summary.totalCortesiasConsumido || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              <p className="text-emerald-600 font-bold text-sm mt-1">Total Consumido em Produtos</p>
            </div>
            <div className="bg-amber-50 border-2 border-amber-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">⏳</span>
              <p className="text-3xl font-black text-amber-700">
                R$ {Math.max(0, (summary.totalCortesiasValor || 0) - (summary.totalCortesiasConsumido || 0) - (summary.totalCortesiasDevolvido || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
              <p className="text-amber-600 font-bold text-sm mt-1">
                Saldo Restante {summary.totalCortesiasDevolvido > 0 && `(Devolvido: R$ ${summary.totalCortesiasDevolvido.toFixed(2).replace('.', ',')})`}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border-2 border-gray-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="w-full md:w-auto flex-1">
              <input
                type="text"
                value={buscaCortesia}
                onChange={(e) => setBuscaCortesia(e.target.value)}
                placeholder="🔍 Filtrar cortesia por nome da pessoa, código do cartão ou CPF..."
                className="w-full bg-gray-50 border-2 border-gray-200 focus:border-[#1D3461] rounded-2xl px-5 py-3 font-semibold text-gray-900 outline-none"
              />
            </div>
            <div className="flex gap-2 w-full md:w-auto">
              <button
                onClick={exportarCortesiasXLSX}
                className="flex-1 md:flex-none bg-green-700 hover:bg-green-800 text-white font-black text-sm px-5 py-3 rounded-2xl transition-all shadow-sm flex items-center gap-2 justify-center cursor-pointer"
              >
                <span>📊</span> Baixar Planilha (.xlsx)
              </button>
              <button
                onClick={exportarCortesiasPDF}
                className="flex-1 md:flex-none bg-red-700 hover:bg-red-800 text-white font-black text-sm px-5 py-3 rounded-2xl transition-all shadow-sm flex items-center gap-2 justify-center cursor-pointer"
              >
                <span>📄</span> Baixar PDF (.pdf)
              </button>
            </div>
          </div>

          {cortesiasFiltradas.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-gray-100 p-12 text-center">
              <p className="text-gray-400 font-bold text-lg">Nenhuma cortesia encontrada com os filtros selecionados.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {cortesiasFiltradas.map((pessoa, idx) => (
                <div key={pessoa.id || idx} className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
                  <div className="p-6 bg-gradient-to-r from-purple-900 to-[#1D3461] text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-2xl font-black shrink-0">
                        👤
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-2xl font-black">{pessoa.clienteNome}</h3>
                          <span className="bg-purple-400/20 text-purple-200 border border-purple-400/30 text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg">
                            Cartão: {pessoa.cartaoCodigo}
                          </span>
                          {pessoa.cartaoStatus && pessoa.cartaoStatus !== "ATIVO" && (
                            <span className="bg-amber-400/30 text-amber-100 text-[11px] font-black uppercase px-2 py-0.5 rounded">
                              {pessoa.cartaoStatus === "CANCELADO" ? "Excluído" : "Desativado"}
                            </span>
                          )}
                        </div>
                        <p className="text-blue-200 text-xs font-semibold mt-1">
                          Operador Principal: <b>{pessoa.operadorPrincipal}</b> {pessoa.clienteCpf && `• CPF: ${pessoa.clienteCpf}`} {pessoa.clienteCelular && `• Tel: ${pessoa.clienteCelular}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 bg-black/20 p-3 rounded-2xl border border-white/10">
                      <div className="text-center px-3">
                        <p className="text-[10px] uppercase font-bold text-purple-200">Cortesia</p>
                        <p className="text-lg font-black text-purple-300">R$ {pessoa.totalCortesiaConcedida.toFixed(2).replace('.', ',')}</p>
                      </div>
                      {pessoa.totalRecargasPagas > 0 && (
                        <>
                          <div className="w-px h-8 bg-white/20"></div>
                          <div className="text-center px-3">
                            <p className="text-[10px] uppercase font-bold text-blue-200">+ Recarga Paga</p>
                            <p className="text-lg font-black text-blue-300">R$ {pessoa.totalRecargasPagas.toFixed(2).replace('.', ',')}</p>
                          </div>
                        </>
                      )}
                      <div className="w-px h-8 bg-white/20"></div>
                      <div className="text-center px-3">
                        <p className="text-[10px] uppercase font-bold text-emerald-200">Consumido</p>
                        <p className="text-lg font-black text-emerald-400">R$ {pessoa.totalConsumido.toFixed(2).replace('.', ',')}</p>
                      </div>
                      {pessoa.totalDevolvido > 0 && (
                        <>
                          <div className="w-px h-8 bg-white/20"></div>
                          <div className="text-center px-3">
                            <p className="text-[10px] uppercase font-bold text-red-200">Devolvido</p>
                            <p className="text-lg font-black text-red-400">R$ {pessoa.totalDevolvido.toFixed(2).replace('.', ',')}</p>
                          </div>
                        </>
                      )}
                      <div className="w-px h-8 bg-white/20"></div>
                      <div className="text-center px-3">
                        <p className="text-[10px] uppercase font-bold text-amber-200">Saldo Restante</p>
                        <p className="text-lg font-black text-amber-300">R$ {pessoa.saldoRestante.toFixed(2).replace('.', ',')}</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 space-y-4">
                    {pessoa.recargas && pessoa.recargas.length > 0 && (
                      <div>
                        <h4 className="text-sm font-black text-purple-800 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <span>💳</span> Recargas Efetuadas no Cartão ({pessoa.recargas.length})
                        </h4>
                        <div className="overflow-x-auto rounded-2xl border border-purple-100 bg-purple-50/20">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="bg-purple-50/60 text-purple-900 text-xs uppercase font-black">
                                <th className="p-3">Data / Hora</th>
                                <th className="p-3">Tipo de Recarga</th>
                                <th className="p-3">Operador / Caixa</th>
                                <th className="p-3 text-right">Valor Creditado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-purple-100">
                              {pessoa.recargas.map((r) => (
                                <tr key={r.id}>
                                  <td className="p-3 text-xs font-bold text-gray-600">{r.data} {r.hora}</td>
                                  <td className="p-3 text-sm font-bold text-purple-900">
                                    <span className={`px-2 py-0.5 rounded-md text-xs font-black ${r.tipoRecarga === 'Cortesia' ? 'bg-purple-200 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>
                                      {r.tipoRecarga}
                                    </span>
                                  </td>
                                  <td className="p-3 text-xs font-semibold text-gray-600">{r.operador}</td>
                                  <td className="p-3 text-sm font-black text-purple-900 text-right">R$ {r.valor.toFixed(2).replace('.', ',')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div>
                      <h4 className="text-sm font-black text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <span>🍔</span> Extrato de Consumo ({pessoa.consumos.length} {pessoa.consumos.length === 1 ? 'item' : 'itens'})
                      </h4>

                      {pessoa.consumos.length === 0 ? (
                        <div className="p-6 bg-gray-50 rounded-2xl text-center border-2 border-dashed border-gray-200">
                          <p className="text-gray-400 font-bold text-sm">Esta pessoa não realizou nenhum consumo nos bares ou barracas com este cartão.</p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-gray-100">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="bg-gray-50 text-gray-400 text-xs uppercase font-black">
                                <th className="p-3">Data / Hora</th>
                                <th className="p-3">Produto Consumido</th>
                                <th className="p-3">Categoria</th>
                                <th className="p-3">Ponto / Atendente</th>
                                <th className="p-3 text-right">Valor Debitado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {pessoa.consumos.map((item) => (
                                <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                                  <td className="p-3 text-xs font-bold text-gray-500 whitespace-nowrap">{item.data} {item.hora}</td>
                                  <td className="p-3 text-sm font-black text-gray-900">{item.produtoNome}</td>
                                  <td className="p-3 text-xs font-semibold text-gray-500 uppercase">{item.produtoGrupo}</td>
                                  <td className="p-3 text-xs font-semibold text-gray-600">{item.operador}</td>
                                  <td className="p-3 text-sm font-black text-gray-900 text-right">R$ {item.valor.toFixed(2).replace('.', ',')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {pessoa.devolucoes && pessoa.devolucoes.length > 0 && (
                      <div className="pt-2">
                        <h4 className="text-sm font-black text-red-600 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <span>🔄</span> Estornos / Devoluções de Saldo Realizadas ({pessoa.devolucoes.length})
                        </h4>
                        <div className="overflow-x-auto rounded-2xl border border-red-100 bg-red-50/30">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="bg-red-50 text-red-700 text-xs uppercase font-black">
                                <th className="p-3">Data / Hora</th>
                                <th className="p-3">Operação</th>
                                <th className="p-3">Responsável</th>
                                <th className="p-3 text-right">Valor Estornado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-red-100">
                              {pessoa.devolucoes.map((d) => (
                                <tr key={d.id}>
                                  <td className="p-3 text-xs font-bold text-gray-600">{d.data} {d.hora}</td>
                                  <td className="p-3 text-sm font-bold text-red-700">{d.descricao || 'Devolução de Saldo'}</td>
                                  <td className="p-3 text-xs font-semibold text-gray-600">{d.operador}</td>
                                  <td className="p-3 text-sm font-black text-red-700 text-right">R$ {d.valor.toFixed(2).replace('.', ',')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA: VISÃO GERAL (BI) */}
      {aba === "bi" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-green-50 border-2 border-green-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">💰</span>
              <p className="text-4xl font-black text-green-700">R$ {summary.totalRecarregado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              <p className="text-green-600 font-bold text-lg mt-1">Total Recebido (Recargas)</p>
            </div>
            <div className="bg-blue-50 border-2 border-blue-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">🍔</span>
              <p className="text-4xl font-black text-blue-700">R$ {summary.totalDebito.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              <p className="text-blue-600 font-bold text-lg mt-1">Total Consumido (Produtos)</p>
            </div>
            <div className="bg-yellow-50 border-2 border-yellow-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">⏳</span>
              <p className="text-4xl font-black text-yellow-700">R$ {summary.saldoEmAberto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              <p className="text-yellow-600 font-bold text-lg mt-1">Saldo em Aberto (Cartões)</p>
            </div>
            <div className="bg-purple-50 border-2 border-purple-100 rounded-3xl p-6">
              <span className="text-4xl block mb-2">💳</span>
              <p className="text-4xl font-black text-purple-700">{summary.totalCartoes}</p>
              <p className="text-purple-600 font-bold text-lg mt-1">Total de Cartões Emitidos</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border-2 border-gray-100 p-8 shadow-sm h-[400px]">
              <h3 className="text-2xl font-black text-[#1D3461] mb-6">Faturamento por Categoria (R$)</h3>
              {vendasPorGrupo.length === 0 ? (
                <p className="text-center text-gray-400 font-bold py-12">Nenhuma venda registrada por categoria.</p>
              ) : (
                <ResponsiveContainer width="100%" height="80%">
                  <BarChart data={vendasPorGrupo}>
                    <XAxis dataKey="name" stroke="#9CA3AF" />
                    <YAxis stroke="#9CA3AF" />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                    <Bar dataKey="value" radius={[12, 12, 0, 0]}>
                      {vendasPorGrupo.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS_GRUPO[index % COLORS_GRUPO.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="bg-white rounded-3xl border-2 border-gray-100 p-8 shadow-sm h-[400px]">
              <h3 className="text-2xl font-black text-[#1D3461] mb-6">Fluxo de Consumo por Hora</h3>
              {vendasPorHora.length === 0 ? (
                <p className="text-center text-gray-400 font-bold py-12">Nenhum dado horário disponível.</p>
              ) : (
                <ResponsiveContainer width="100%" height="80%">
                  <BarChart data={vendasPorHora}>
                    <XAxis dataKey="hora" stroke="#9CA3AF" />
                    <YAxis stroke="#9CA3AF" />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                    <Bar dataKey="valor" fill="#3B82F6" radius={[12, 12, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ABA: VENDAS GERAIS */}
      {aba === "vendas" && (
        <div className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 bg-[#1D3461] text-white flex justify-between items-center">
            <h3 className="text-2xl font-black">Extrato Detalhado de Vendas</h3>
            <span className="bg-white/20 text-white font-bold px-3 py-1 rounded-xl text-sm">{vendasMestre.length} registros</span>
          </div>
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-gray-50 border-b-2 border-gray-100 z-10">
                <tr>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Data & Hora</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Cliente</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Item / Ação</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Categoria</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Operador</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Tipo</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {vendasMestre.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-gray-400 font-bold">Nenhuma transação encontrada.</td></tr>
                ) : (
                  vendasMestre.map(v => (
                    <tr key={v.id} className="hover:bg-blue-50/50 transition-colors">
                      <td className="p-4 font-bold text-gray-600 text-sm whitespace-nowrap">{v.data} {v.hora}</td>
                      <td className="p-4 font-black text-gray-900">{v.cliente}</td>
                      <td className="p-4 font-bold text-blue-900">{v.produto}</td>
                      <td className="p-4 text-xs font-semibold text-gray-500 uppercase">{v.categoria}</td>
                      <td className="p-4 text-sm font-semibold text-gray-600">{v.operador}</td>
                      <td className="p-4">
                        <span className={`text-xs font-bold px-2 py-1 rounded-md ${v.pagto === 'Entrada' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                          {v.pagto}
                        </span>
                      </td>
                      <td className={`p-4 font-black text-right ${v.pagto === 'Entrada' ? 'text-green-600' : 'text-gray-900'}`}>
                        R$ {v.valor.toFixed(2).replace('.', ',')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA: PRODUTOS */}
      {aba === "produtos" && (
        <div className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 bg-[#1D3461] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-2xl font-black">Ranking de Vendas por Produto (Ativos, Desativados e Excluídos)</h3>
              <p className="text-blue-200 text-sm font-semibold mt-0.5">Contagem exata de unidades físicas, faturamento e histórico de valores</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleExportarPlanilhaProdutosMaster}
                disabled={exportandoPlanilhaMaster}
                className="bg-amber-500 hover:bg-amber-600 text-white font-black text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <span>📊</span> {exportandoPlanilhaMaster ? "Exportando..." : "Planilha de Produtos e Valores (XLSX)"}
              </button>
              <span className="bg-white/20 text-white font-bold px-3 py-1 rounded-xl text-sm">{vendasPorProduto.length} itens</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b-2 border-gray-100">
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Produto / Item</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Status Atual</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Preço Unit.</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Transações (Bipadas)</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Unidades Físicas (Qtd Real)</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-right">Faturamento Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {vendasPorProduto.map((p, idx) => (
                  <tr key={p.id || p.name} className="hover:bg-blue-50/50 transition-colors">
                    <td className="p-4 font-black text-gray-900">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{idx + 1}. {p.name}</span>
                        {p.grupo && <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-500">{p.grupo}</span>}
                        {Array.isArray(p.historicoPrecos) && p.historicoPrecos.length > 0 && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                            💲 {p.historicoPrecos.length} alt. de preço
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        p.statusProduto === 'EXCLUÍDO' ? 'bg-red-100 text-red-700' :
                        p.statusProduto === 'DESATIVADO' ? 'bg-amber-100 text-amber-800' :
                        'bg-green-100 text-green-800'
                      }`}>
                        {p.statusProduto || 'ATIVO'}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-gray-600 text-center">
                      R$ {(p.precoUnitario || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-4 font-bold text-gray-500 text-center">{p.pedidos || p.qtd}</td>
                    <td className="p-4 font-black text-[#1D3461] text-center text-lg bg-blue-50/30">
                      {p.qtd} <span className="text-xs font-semibold text-gray-500">un</span>
                    </td>
                    <td className="p-4 font-black text-gray-900 text-right">
                      R$ {p.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      <span className="text-xs text-gray-400 ml-2 font-bold">
                        ({summary.totalDebito > 0 ? ((p.value / summary.totalDebito) * 100).toFixed(1) : 0}%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA: OPERADORES */}
      {aba === "operadores" && (
        <div className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 bg-[#1D3461] text-white flex justify-between items-center">
            <div>
              <h3 className="text-2xl font-black">Movimentação por Operador / Usuário</h3>
              <p className="text-blue-200 text-sm font-semibold mt-0.5">Inclui operadores ativos, desativados e excluídos que atuaram no evento</p>
            </div>
            <span className="bg-white/20 text-white font-bold px-3 py-1 rounded-xl text-sm">{vendasPorOperador.length} operadores</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b-2 border-gray-100">
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Operador / Usuário</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Função</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Status Atual</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Recargas (Qtd / Total)</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Vendas Bar (Qtd / Total)</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-right">Estornos / Devoluções</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {vendasPorOperador.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400 font-bold">Nenhum operador encontrado.</td>
                  </tr>
                ) : (
                  vendasPorOperador.map((op) => (
                    <tr key={op.id} className="hover:bg-blue-50/50 transition-colors">
                      <td className="p-4">
                        <p className="font-black text-gray-900">{op.nome}</p>
                        {op.email && op.email !== '—' && <p className="text-xs text-gray-500 font-semibold">{op.email}</p>}
                      </td>
                      <td className="p-4 text-center">
                        <span className="text-xs font-bold bg-blue-50 text-blue-800 px-2.5 py-1 rounded-full">
                          {op.role}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          op.status === 'EXCLUÍDO' ? 'bg-red-100 text-red-700' :
                          op.status === 'DESATIVADO' ? 'bg-amber-100 text-amber-800' :
                          'bg-green-100 text-green-800'
                        }`}>
                          {op.status}
                        </span>
                      </td>
                      <td className="p-4 text-center font-bold text-green-700">
                        {op.qtdRecargas}x — R$ {(op.totalRecargas || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-center font-bold text-[#1D3461]">
                        {op.qtdVendasBar}x — R$ {(op.totalVendasBar || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-right font-bold text-red-600">
                        {op.qtdEstornos}x — R$ {(op.totalEstornos || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ABA: RECEBIMENTOS */}
      {aba === "recebimentos" && (
        <div className="bg-white rounded-3xl border-2 border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 bg-[#1D3461] text-white flex justify-between items-center">
            <h3 className="text-2xl font-black">Origem das Recargas (Formas de Pagamento)</h3>
            <span className="bg-white/20 text-white font-bold px-3 py-1 rounded-xl text-sm">{recebimentos.length} formas</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b-2 border-gray-100">
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs">Forma de Pagamento</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-center">Transações</th>
                  <th className="p-4 font-bold text-gray-400 uppercase text-xs text-right">Faturamento Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recebimentos.map((r) => (
                  <tr key={r.name} className="hover:bg-blue-50/50 transition-colors">
                    <td className="p-4 font-black text-gray-900 flex items-center gap-2">
                      <span>{r.name === 'Pix' ? '⚡' : r.name === 'Cortesia' ? '🎁' : r.name === 'Dinheiro' ? '💵' : '💳'}</span>
                      {r.name}
                    </td>
                    <td className="p-4 font-black text-[#1D3461] text-center">{r.qtd}</td>
                    <td className="p-4 font-black text-gray-900 text-right">
                      R$ {r.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      <span className="text-xs text-gray-400 ml-2 font-bold">
                        ({summary.totalRecarregado > 0 ? ((r.value / summary.totalRecarregado) * 100).toFixed(1) : 0}%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {resumoDiario.length > 0 && (
            <div className="border-t-4 border-gray-100">
              <div className="p-5 bg-gray-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-lg font-black text-[#1D3461]">Recebimentos por Forma de Pagamento — Dia a Dia</h4>
                  <p className="text-xs font-semibold text-gray-500">Detalhamento diário para conferência de maquininhas, Pix e dinheiro</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[11px] font-black">
                      <th className="p-3.5">Data</th>
                      <th className="p-3.5 text-center">Qtd Recargas</th>
                      <th className="p-3.5 text-right">Total do Dia</th>
                      <th className="p-3.5 text-right">Pix</th>
                      <th className="p-3.5 text-right">Débito</th>
                      <th className="p-3.5 text-right">Crédito</th>
                      <th className="p-3.5 text-right">Dinheiro</th>
                      <th className="p-3.5 text-right">Cortesia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {resumoDiario.map((d) => (
                      <tr key={d.dataKey} className="hover:bg-blue-50/50 transition-colors">
                        <td className="p-3.5 font-black text-[#1D3461]">{d.data}</td>
                        <td className="p-3.5 text-center font-bold text-gray-700">{d.qtdRecargas}</td>
                        <td className="p-3.5 text-right font-black text-emerald-700 whitespace-nowrap">
                          R$ {d.totalRecarregado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {(d.pix + (d.cartaoOnline || 0)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.debito.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.credito.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-gray-700 whitespace-nowrap">
                          R$ {d.dinheiro.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-purple-700 whitespace-nowrap">
                          R$ {d.cortesia.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
