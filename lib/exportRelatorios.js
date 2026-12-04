import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const NAVY = [29, 52, 97];
const GOLD = [217, 119, 6];
const LIGHT_BG = [243, 246, 251];
const TOTAL_BG = [226, 232, 240];
const CURRENCY_FMT = '"R$ "#,##0.00';

const brl = (v) => `R$ ${Number(v || 0).toFixed(2).replace(".", ",")}`;

const formatPeriodo = (dataInicio, dataFim) => {
  const fmt = (d) => (d ? d.split("-").reverse().join("/") : null);
  if (dataInicio && dataFim) return `${fmt(dataInicio)} até ${fmt(dataFim)}`;
  if (dataInicio) return `A partir de ${fmt(dataInicio)}`;
  if (dataFim) return `Até ${fmt(dataFim)}`;
  return "Todo o período do evento";
};

function addPdfHeader(doc, titulo, eventoNome, dataInicio, dataFim) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 28, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, 28, pageW, 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("LA MORE EVENTOS", 14, 12);

  doc.setFontSize(11);
  doc.setTextColor(219, 234, 254);
  doc.text(titulo, 14, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Evento: ${eventoNome || "Evento"}  |  Período: ${formatPeriodo(dataInicio, dataFim)}  |  Gerado em: ${new Date().toLocaleString("pt-BR")}`,
    14,
    25
  );
}

function addPdfFooters(doc, eventoNome) {
  const pageCount = doc.internal.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 145);
    doc.text(`La More Eventos • ${eventoNome || "Relatório Oficial"}`, 14, pageH - 8);
    doc.text(`Página ${i} de ${pageCount}`, pageW - 14, pageH - 8, { align: "right" });
  }
}

function setupXlsxSheet(workbook, sheetName, tabColor, title, subTitle, colCount) {
  const ws = workbook.addWorksheet(sheetName, { properties: { tabColor: { argb: tabColor } } });
  const lastCol = String.fromCharCode(64 + colCount);
  ws.mergeCells(`A1:${lastCol}1`);
  const tCell = ws.getCell("A1");
  tCell.value = title;
  tCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  tCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D3461" } };
  tCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(1).height = 28;

  ws.mergeCells(`A2:${lastCol}2`);
  const sCell = ws.getCell("A2");
  sCell.value = subTitle;
  sCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF334155" } };
  sCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  sCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(2).height = 20;

  return ws;
}

function styleXlsxHeaderRow(row, bgColor = "FF2B4C7E") {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });
}

function styleXlsxDataRow(row, isEven, currencyCols = []) {
  row.eachCell((cell, colNumber) => {
    cell.font = { name: "Calibri", size: 10, color: { argb: "FF1E293B" } };
    if (isEven) {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    }
    cell.border = {
      top: { style: "thin", color: { argb: "FFE2E8F0" } },
      left: { style: "thin", color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      right: { style: "thin", color: { argb: "FFE2E8F0" } },
    };
    if (currencyCols.includes(colNumber)) {
      cell.numFmt = CURRENCY_FMT;
    }
  });
}

function styleXlsxTotalRow(row, currencyCols = []) {
  row.height = 22;
  row.eachCell((cell, colNumber) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.border = {
      top: { style: "medium", color: { argb: "FF1D3461" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: "FF1D3461" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    if (currencyCols.includes(colNumber)) {
      cell.numFmt = CURRENCY_FMT;
    }
  });
}

async function downloadWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    filename
  );
}

// ==================== 1. FECHAMENTO DIA A DIA ====================
export async function exportarDiaADiaXLSX({ eventoNome, dataInicio, dataFim, resumoDiario = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const ws = setupXlsxSheet(
    wb,
    "Fechamento Dia a Dia",
    "FF1D3461",
    `LA MORE EVENTOS — FECHAMENTO DIA A DIA (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)} | Dias com movimento: ${resumoDiario.length}`,
    12
  );

  const header = ws.getRow(4);
  header.values = [
    "Data",
    "Novos Cartões",
    "Qtd Recargas",
    "Total Recarregado",
    "Pix",
    "Débito",
    "Crédito",
    "Dinheiro",
    "Cortesia",
    "Qtd Consumos",
    "Total Consumido",
    "Estornos",
  ];
  styleXlsxHeaderRow(header);

  resumoDiario.forEach((d, idx) => {
    const row = ws.addRow([
      d.data,
      d.novosCartoes,
      d.qtdRecargas,
      d.totalRecarregado,
      d.pix + (d.cartaoOnline || 0),
      d.debito,
      d.credito,
      d.dinheiro,
      d.cortesia,
      d.qtdConsumos,
      d.totalConsumido,
      d.totalEstornado,
    ]);
    styleXlsxDataRow(row, idx % 2 === 0, [4, 5, 6, 7, 8, 9, 11, 12]);
  });

  const tot = resumoDiario.reduce(
    (acc, d) => ({
      novos: acc.novos + d.novosCartoes,
      qtdRec: acc.qtdRec + d.qtdRecargas,
      rec: acc.rec + d.totalRecarregado,
      pix: acc.pix + d.pix + (d.cartaoOnline || 0),
      deb: acc.deb + d.debito,
      cred: acc.cred + d.credito,
      din: acc.din + d.dinheiro,
      cort: acc.cort + d.cortesia,
      qtdCons: acc.qtdCons + d.qtdConsumos,
      cons: acc.cons + d.totalConsumido,
      est: acc.est + d.totalEstornado,
    }),
    { novos: 0, qtdRec: 0, rec: 0, pix: 0, deb: 0, cred: 0, din: 0, cort: 0, qtdCons: 0, cons: 0, est: 0 }
  );

  const totRow = ws.addRow([
    "TOTAL",
    tot.novos,
    tot.qtdRec,
    tot.rec,
    tot.pix,
    tot.deb,
    tot.cred,
    tot.din,
    tot.cort,
    tot.qtdCons,
    tot.cons,
    tot.est,
  ]);
  styleXlsxTotalRow(totRow, [4, 5, 6, 7, 8, 9, 11, 12]);

  ws.columns = [
    { width: 13 }, { width: 14 }, { width: 13 }, { width: 18 },
    { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 },
    { width: 14 }, { width: 14 }, { width: 18 }, { width: 14 },
  ];
  await downloadWorkbook(wb, `LaMore_Fechamento_Dia_a_Dia.xlsx`);
}

export function exportarDiaADiaPDF({ eventoNome, dataInicio, dataFim, resumoDiario = [] }) {
  const doc = new jsPDF("landscape");
  addPdfHeader(doc, "Fechamento Diário (Dia a Dia)", eventoNome, dataInicio, dataFim);

  const tot = resumoDiario.reduce(
    (acc, d) => ({
      novos: acc.novos + d.novosCartoes,
      qtdRec: acc.qtdRec + d.qtdRecargas,
      rec: acc.rec + d.totalRecarregado,
      pix: acc.pix + d.pix + (d.cartaoOnline || 0),
      deb: acc.deb + d.debito,
      cred: acc.cred + d.credito,
      din: acc.din + d.dinheiro,
      cort: acc.cort + d.cortesia,
      qtdCons: acc.qtdCons + d.qtdConsumos,
      cons: acc.cons + d.totalConsumido,
      est: acc.est + d.totalEstornado,
    }),
    { novos: 0, qtdRec: 0, rec: 0, pix: 0, deb: 0, cred: 0, din: 0, cort: 0, qtdCons: 0, cons: 0, est: 0 }
  );

  const body = [
    ...resumoDiario.map((d) => [
      d.data,
      d.novosCartoes,
      d.qtdRecargas,
      brl(d.totalRecarregado),
      brl(d.pix + (d.cartaoOnline || 0)),
      brl(d.debito),
      brl(d.credito),
      brl(d.dinheiro),
      brl(d.cortesia),
      d.qtdConsumos,
      brl(d.totalConsumido),
      brl(d.totalEstornado),
    ]),
    [
      "TOTAL",
      tot.novos,
      tot.qtdRec,
      brl(tot.rec),
      brl(tot.pix),
      brl(tot.deb),
      brl(tot.cred),
      brl(tot.din),
      brl(tot.cort),
      tot.qtdCons,
      brl(tot.cons),
      brl(tot.est),
    ],
  ];

  autoTable(doc, {
    startY: 34,
    margin: { left: 10, right: 10 },
    head: [[
      "Data", "Novos\nCart.", "Qtd\nRec.", "Total\nRecarregado", "Pix", "Débito",
      "Crédito", "Dinheiro", "Cortesia", "Qtd\nCons.", "Total\nConsumido", "Estornos"
    ]],
    body,
    theme: "grid",
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8, halign: "center" },
    bodyStyles: { fontSize: 8, halign: "center", textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: LIGHT_BG },
    didParseCell: (data) => {
      if (data.row.index === body.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = TOTAL_BG;
      }
    },
  });

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Fechamento_Dia_a_Dia.pdf");
}

// ==================== 2. RECEBIMENTOS (CONSOLIDADO + DIA A DIA) ====================
export async function exportarRecebimentosXLSX({ eventoNome, dataInicio, dataFim, recebimentos = [], summary = {}, resumoDiario = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";

  // Aba 1: Consolidado
  const ws = setupXlsxSheet(
    wb,
    "Resumo Recebimentos",
    "FF3B82F6",
    `LA MORE EVENTOS — RECEBIMENTOS POR FORMA DE PAGAMENTO (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)}`,
    4
  );
  const header = ws.getRow(4);
  header.values = ["Forma de Pagamento", "Qtd Transações", "Faturamento Total (R$)", "% do Total"];
  styleXlsxHeaderRow(header, "FF3B82F6");

  recebimentos.forEach((r, idx) => {
    const perc = summary.totalRecarregado > 0 ? (r.value / summary.totalRecarregado) * 100 : 0;
    const row = ws.addRow([r.name, r.qtd, r.value, `${perc.toFixed(1).replace(".", ",")}%`]);
    styleXlsxDataRow(row, idx % 2 === 0, [3]);
  });

  const totQtd = recebimentos.reduce((s, r) => s + (r.qtd || 0), 0);
  const totVal = recebimentos.reduce((s, r) => s + (r.value || 0), 0);
  const totRow = ws.addRow(["TOTAL GERAL", totQtd, totVal, "100,0%"]);
  styleXlsxTotalRow(totRow, [3]);
  ws.columns = [{ width: 28 }, { width: 18 }, { width: 24 }, { width: 16 }];

  // Aba 2: Dia a Dia por Forma de Pagamento
  if (resumoDiario.length > 0) {
    const wsDia = setupXlsxSheet(
      wb,
      "Recebimentos Dia a Dia",
      "FF1D3461",
      `LA MORE EVENTOS — RECEBIMENTOS DIA A DIA (${(eventoNome || "EVENTO").toUpperCase()})`,
      `Período: ${formatPeriodo(dataInicio, dataFim)}`,
      8
    );
    const hDia = wsDia.getRow(4);
    hDia.values = ["Data", "Qtd Recargas", "Total do Dia", "Pix", "Débito", "Crédito", "Dinheiro", "Cortesia"];
    styleXlsxHeaderRow(hDia);

    resumoDiario.forEach((d, idx) => {
      const row = wsDia.addRow([d.data, d.qtdRecargas, d.totalRecarregado, d.pix + (d.cartaoOnline || 0), d.debito, d.credito, d.dinheiro, d.cortesia]);
      styleXlsxDataRow(row, idx % 2 === 0, [3, 4, 5, 6, 7, 8]);
    });

    const totDia = wsDia.addRow([
      "TOTAL",
      resumoDiario.reduce((s, d) => s + d.qtdRecargas, 0),
      resumoDiario.reduce((s, d) => s + d.totalRecarregado, 0),
      resumoDiario.reduce((s, d) => s + d.pix + (d.cartaoOnline || 0), 0),
      resumoDiario.reduce((s, d) => s + d.debito, 0),
      resumoDiario.reduce((s, d) => s + d.credito, 0),
      resumoDiario.reduce((s, d) => s + d.dinheiro, 0),
      resumoDiario.reduce((s, d) => s + d.cortesia, 0),
    ]);
    styleXlsxTotalRow(totDia, [3, 4, 5, 6, 7, 8]);
    wsDia.columns = [{ width: 14 }, { width: 15 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 15 }];
  }

  await downloadWorkbook(wb, "LaMore_Relatorio_Recebimentos.xlsx");
}

export function exportarRecebimentosPDF({ eventoNome, dataInicio, dataFim, recebimentos = [], summary = {}, resumoDiario = [] }) {
  const doc = new jsPDF("landscape");
  addPdfHeader(doc, "Relatório de Recebimentos por Forma de Pagamento", eventoNome, dataInicio, dataFim);

  const totQtd = recebimentos.reduce((s, r) => s + (r.qtd || 0), 0);
  const totVal = recebimentos.reduce((s, r) => s + (r.value || 0), 0);
  const body = [
    ...recebimentos.map((r) => [
      r.name,
      r.qtd,
      brl(r.value),
      `${summary.totalRecarregado > 0 ? ((r.value / summary.totalRecarregado) * 100).toFixed(1).replace(".", ",") : "0,0"}%`,
    ]),
    ["TOTAL GERAL", totQtd, brl(totVal), "100,0%"],
  ];

  autoTable(doc, {
    startY: 35,
    head: [["Forma de Pagamento", "Qtd Transações", "Faturamento Total", "% do Total"]],
    body,
    theme: "grid",
    headStyles: { fillColor: [59, 130, 246], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9.5 },
    alternateRowStyles: { fillColor: LIGHT_BG },
    didParseCell: (data) => {
      if (data.row.index === body.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = TOTAL_BG;
      }
    },
  });

  if (resumoDiario.length > 0) {
    const startY2 = doc.lastAutoTable.finalY + 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.text("Detalhamento Dia a Dia por Forma de Pagamento", 14, startY2);

    const bodyDia = [
      ...resumoDiario.map((d) => [
        d.data,
        d.qtdRecargas,
        brl(d.totalRecarregado),
        brl(d.pix + (d.cartaoOnline || 0)),
        brl(d.debito),
        brl(d.credito),
        brl(d.dinheiro),
        brl(d.cortesia),
      ]),
      [
        "TOTAL",
        resumoDiario.reduce((s, d) => s + d.qtdRecargas, 0),
        brl(resumoDiario.reduce((s, d) => s + d.totalRecarregado, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.pix + (d.cartaoOnline || 0), 0)),
        brl(resumoDiario.reduce((s, d) => s + d.debito, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.credito, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.dinheiro, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.cortesia, 0)),
      ],
    ];

    autoTable(doc, {
      startY: startY2 + 4,
      head: [["Data", "Qtd Rec.", "Total do Dia", "Pix", "Débito", "Crédito", "Dinheiro", "Cortesia"]],
      body: bodyDia,
      theme: "grid",
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5, halign: "center" },
      bodyStyles: { fontSize: 8.5, halign: "center" },
      alternateRowStyles: { fillColor: LIGHT_BG },
      didParseCell: (data) => {
        if (data.row.index === bodyDia.length - 1) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = TOTAL_BG;
        }
      },
    });
  }

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Relatorio_Recebimentos.pdf");
}

// ==================== 3. BALANÇO GERAL BI ====================
export async function exportarGeralXLSX({ eventoNome, dataInicio, dataFim, summary = {}, resumoDiario = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const ws = setupXlsxSheet(
    wb,
    "Balanço Geral BI",
    "FF10B981",
    `LA MORE EVENTOS — BALANÇO GERAL BI (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)}`,
    3
  );

  const header = ws.getRow(4);
  header.values = ["Indicador Financeiro", "Valor", "Observação"];
  styleXlsxHeaderRow(header, "FF059669");

  const kpis = [
    { indicador: "Total de Receitas (Recargas)", valor: summary.totalRecarregado || 0, obs: "Total bruto injetado nos cartões no período", isCurrency: true },
    { indicador: "Total de Débitos (Consumo Bar / Food)", valor: summary.totalDebito || 0, obs: "Total consumido pelos clientes nas barracas no período", isCurrency: true },
    { indicador: "Total de Devoluções (Estornos)", valor: summary.totalEstorno || 0, obs: "Total estornado / devolvido no período", isCurrency: true },
    { indicador: "Saldo em Aberto (Cartões do Evento)", valor: summary.saldoEmAberto || 0, obs: "Crédito restante acumulado nos cartões emitidos", isCurrency: true },
    { indicador: "Novos Cartões no Período", valor: summary.novosCartoesPeriodo ?? summary.totalCartoes ?? 0, obs: `Total geral no evento: ${summary.totalCartoes || 0} cartões`, isCurrency: false },
    { indicador: "Total de Pedidos (Consumo)", valor: summary.totalPedidos || 0, obs: "Quantidade de transações no bar/barracas", isCurrency: false },
    { indicador: "Ticket Médio por Consumo", valor: summary.ticketMedio || 0, obs: "Média de valor gasto por pedido", isCurrency: true },
  ];

  kpis.forEach((k, idx) => {
    const row = ws.addRow([k.indicador, k.valor, k.obs]);
    styleXlsxDataRow(row, idx % 2 === 0, k.isCurrency ? [2] : []);
  });
  ws.columns = [{ width: 38 }, { width: 22 }, { width: 48 }];

  if (resumoDiario.length > 0) {
    const wsDia = setupXlsxSheet(
      wb,
      "Movimento Dia a Dia",
      "FF1D3461",
      `RESUMO DIA A DIA — ${(eventoNome || "EVENTO").toUpperCase()}`,
      `Período: ${formatPeriodo(dataInicio, dataFim)}`,
      6
    );
    const h2 = wsDia.getRow(4);
    h2.values = ["Data", "Novos Cartões", "Qtd Recargas", "Total Recarregado", "Total Consumido", "Estornos"];
    styleXlsxHeaderRow(h2);
    resumoDiario.forEach((d, idx) => {
      const r = wsDia.addRow([d.data, d.novosCartoes, d.qtdRecargas, d.totalRecarregado, d.totalConsumido, d.totalEstornado]);
      styleXlsxDataRow(r, idx % 2 === 0, [4, 5, 6]);
    });
    const tot = wsDia.addRow([
      "TOTAL",
      resumoDiario.reduce((s, d) => s + d.novosCartoes, 0),
      resumoDiario.reduce((s, d) => s + d.qtdRecargas, 0),
      resumoDiario.reduce((s, d) => s + d.totalRecarregado, 0),
      resumoDiario.reduce((s, d) => s + d.totalConsumido, 0),
      resumoDiario.reduce((s, d) => s + d.totalEstornado, 0),
    ]);
    styleXlsxTotalRow(tot, [4, 5, 6]);
    wsDia.columns = [{ width: 14 }, { width: 16 }, { width: 16 }, { width: 20 }, { width: 20 }, { width: 16 }];
  }

  await downloadWorkbook(wb, "LaMore_Balanco_Geral_BI.xlsx");
}

export function exportarGeralPDF({ eventoNome, dataInicio, dataFim, summary = {}, resumoDiario = [] }) {
  const doc = new jsPDF();
  addPdfHeader(doc, "Relatório Geral de Balanço (BI)", eventoNome, dataInicio, dataFim);

  autoTable(doc, {
    startY: 36,
    head: [["Indicador Financeiro", "Valor", "Descrição"]],
    body: [
      ["Total de Receitas (Recargas)", brl(summary.totalRecarregado), "Total injetado nos cartões no período"],
      ["Total de Débitos (Consumo Bar/Food)", brl(summary.totalDebito), "Total consumido nas barracas no período"],
      ["Total de Devoluções (Estornos)", brl(summary.totalEstorno), "Total estornado no período"],
      ["Saldo em Aberto (Cartões)", brl(summary.saldoEmAberto), "Crédito remanescente nos cartões do evento"],
      ["Novos Cartões no Período", `${summary.novosCartoesPeriodo ?? summary.totalCartoes ?? 0} cartões`, `Total no evento: ${summary.totalCartoes || 0} cartões`],
      ["Ticket Médio por Consumo", brl(summary.ticketMedio), `Em ${summary.totalPedidos || 0} pedidos`],
    ],
    theme: "grid",
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9.5 },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });

  if (resumoDiario.length > 0) {
    const startY2 = doc.lastAutoTable.finalY + 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.text("Resumo Dia a Dia do Período", 14, startY2);

    const bodyDia = [
      ...resumoDiario.map((d) => [d.data, d.novosCartoes, d.qtdRecargas, brl(d.totalRecarregado), brl(d.totalConsumido), brl(d.totalEstornado)]),
      [
        "TOTAL",
        resumoDiario.reduce((s, d) => s + d.novosCartoes, 0),
        resumoDiario.reduce((s, d) => s + d.qtdRecargas, 0),
        brl(resumoDiario.reduce((s, d) => s + d.totalRecarregado, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.totalConsumido, 0)),
        brl(resumoDiario.reduce((s, d) => s + d.totalEstornado, 0)),
      ],
    ];
    autoTable(doc, {
      startY: startY2 + 4,
      head: [["Data", "Novos Cart.", "Qtd Rec.", "Recarregado", "Consumido", "Estornos"]],
      body: bodyDia,
      theme: "grid",
      headStyles: { fillColor: [16, 185, 129], textColor: 255, fontSize: 8.5, halign: "center" },
      bodyStyles: { fontSize: 8.5, halign: "center" },
      alternateRowStyles: { fillColor: LIGHT_BG },
      didParseCell: (data) => {
        if (data.row.index === bodyDia.length - 1) {
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = TOTAL_BG;
        }
      },
    });
  }

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Balanco_Geral_BI.pdf");
}

// ==================== 4. VENDAS GERAIS DE TABELA ====================
export async function exportarVendasXLSX({ eventoNome, dataInicio, dataFim, vendasMestre = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const ws = setupXlsxSheet(
    wb,
    "Vendas Gerais",
    "FF1D3461",
    `LA MORE EVENTOS — EXTRATO DE VENDAS GERAIS (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)} | Total de Movimentações: ${vendasMestre.length}`,
    8
  );

  const header = ws.getRow(4);
  header.values = ["Data", "Hora", "Cliente", "Item / Ação / Produto", "Categoria", "Operador / Caixa", "Tipo", "Valor (R$)"];
  styleXlsxHeaderRow(header, "FF3B82F6");

  vendasMestre.forEach((v, idx) => {
    const row = ws.addRow([v.data, v.hora, v.cliente, v.produto, v.categoria, v.operador, v.pagto, v.valor]);
    styleXlsxDataRow(row, idx % 2 === 0, [8]);
  });

  const totVal = vendasMestre.reduce((s, v) => s + Number(v.valor || 0), 0);
  const totRow = ws.addRow(["TOTAL", "", "", `${vendasMestre.length} movimentações`, "", "", "", totVal]);
  styleXlsxTotalRow(totRow, [8]);

  ws.columns = [
    { width: 13 }, { width: 9 }, { width: 26 }, { width: 38 },
    { width: 16 }, { width: 22 }, { width: 18 }, { width: 16 },
  ];
  await downloadWorkbook(wb, "LaMore_Extrato_Vendas_Gerais.xlsx");
}

export function exportarVendasPDF({ eventoNome, dataInicio, dataFim, vendasMestre = [] }) {
  const doc = new jsPDF("landscape");
  addPdfHeader(doc, `Extrato Completo de Vendas (${vendasMestre.length} transações)`, eventoNome, dataInicio, dataFim);

  autoTable(doc, {
    startY: 34,
    margin: { left: 10, right: 10 },
    head: [["Data", "Hora", "Cliente", "Item / Ação", "Categoria", "Operador", "Tipo", "Valor"]],
    body: vendasMestre.map((v) => [
      v.data,
      v.hora,
      v.cliente,
      v.produto,
      v.categoria,
      v.operador,
      v.pagto,
      brl(v.valor),
    ]),
    theme: "grid",
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.8, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 21 },
      1: { cellWidth: 14 },
      2: { cellWidth: 42 },
      3: { cellWidth: 74 },
      4: { cellWidth: 26 },
      5: { cellWidth: 36 },
      6: { cellWidth: 28 },
      7: { cellWidth: 24, halign: "right" },
    },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Extrato_Vendas_Gerais.pdf");
}

// ==================== 5. PRODUTOS ====================
export async function exportarProdutosXLSX({ eventoNome, dataInicio, dataFim, vendasPorProduto = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const ws = setupXlsxSheet(
    wb,
    "Produtos",
    "FFF59E0B",
    `LA MORE EVENTOS — VENDAS POR PRODUTO (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)} | Itens: ${vendasPorProduto.length}`,
    8
  );

  const header = ws.getRow(4);
  header.values = ["Posição", "Status Atual", "Produto / Item", "Categoria", "Preço Unitário (R$)", "Transações", "Unidades Vendidas", "Faturamento Total (R$)"];
  styleXlsxHeaderRow(header, "FFD97706");

  vendasPorProduto.forEach((p, idx) => {
    const row = ws.addRow([
      `${idx + 1}º`,
      p.statusProduto || "ATIVO",
      p.name,
      p.grupo || "Geral",
      p.precoUnitario || 0,
      p.pedidos || p.qtd,
      p.qtd,
      p.value,
    ]);
    styleXlsxDataRow(row, idx % 2 === 0, [5, 8]);
  });

  const totRow = ws.addRow([
    "TOTAL",
    "",
    `${vendasPorProduto.length} produtos`,
    "",
    "",
    vendasPorProduto.reduce((s, p) => s + Number(p.pedidos || p.qtd || 0), 0),
    vendasPorProduto.reduce((s, p) => s + Number(p.qtd || 0), 0),
    vendasPorProduto.reduce((s, p) => s + Number(p.value || 0), 0),
  ]);
  styleXlsxTotalRow(totRow, [8]);

  ws.columns = [
    { width: 10 }, { width: 15 }, { width: 34 }, { width: 18 },
    { width: 18 }, { width: 14 }, { width: 18 }, { width: 22 },
  ];
  await downloadWorkbook(wb, "LaMore_Relatorio_Produtos.xlsx");
}

export function exportarProdutosPDF({ eventoNome, dataInicio, dataFim, vendasPorProduto = [] }) {
  const doc = new jsPDF("landscape");
  addPdfHeader(doc, "Relatório Detalhado de Vendas por Produto", eventoNome, dataInicio, dataFim);

  const body = [
    ...vendasPorProduto.map((p, idx) => [
      `${idx + 1}º`,
      p.statusProduto || "ATIVO",
      p.name,
      p.grupo || "Geral",
      brl(p.precoUnitario),
      p.pedidos || p.qtd,
      `${p.qtd} un`,
      brl(p.value),
    ]),
    [
      "TOTAL",
      "",
      `${vendasPorProduto.length} itens`,
      "",
      "",
      vendasPorProduto.reduce((s, p) => s + Number(p.pedidos || p.qtd || 0), 0),
      `${vendasPorProduto.reduce((s, p) => s + Number(p.qtd || 0), 0)} un`,
      brl(vendasPorProduto.reduce((s, p) => s + Number(p.value || 0), 0)),
    ],
  ];

  autoTable(doc, {
    startY: 34,
    head: [["#", "Status", "Produto / Item", "Categoria", "Preço Unit.", "Pedidos", "Qtd Vendida", "Total Faturado"]],
    body,
    theme: "grid",
    headStyles: { fillColor: GOLD, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    alternateRowStyles: { fillColor: LIGHT_BG },
    didParseCell: (data) => {
      if (data.row.index === body.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = TOTAL_BG;
      }
    },
  });

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Relatorio_Produtos.pdf");
}

// ==================== 6. OPERADORES ====================
export async function exportarOperadoresXLSX({ eventoNome, dataInicio, dataFim, vendasPorOperador = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const ws = setupXlsxSheet(
    wb,
    "Desempenho Operadores",
    "FF1D3461",
    `LA MORE EVENTOS — DESEMPENHO DE OPERADORES (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)} | Operadores: ${vendasPorOperador.length}`,
    8
  );

  const header = ws.getRow(4);
  header.values = ["Status", "Operador / Usuário", "Função", "Qtd Recargas", "Total Recargas (R$)", "Qtd Vendas Bar", "Total Vendas Bar (R$)", "Total Estornos (R$)"];
  styleXlsxHeaderRow(header, "FF3B82F6");

  vendasPorOperador.forEach((op, idx) => {
    const row = ws.addRow([op.status, op.nome, op.role, op.qtdRecargas, op.totalRecargas, op.qtdVendasBar, op.totalVendasBar, op.totalEstornos]);
    styleXlsxDataRow(row, idx % 2 === 0, [5, 7, 8]);
  });

  const totRow = ws.addRow([
    "TOTAL",
    `${vendasPorOperador.length} operadores`,
    "",
    vendasPorOperador.reduce((s, o) => s + Number(o.qtdRecargas || 0), 0),
    vendasPorOperador.reduce((s, o) => s + Number(o.totalRecargas || 0), 0),
    vendasPorOperador.reduce((s, o) => s + Number(o.qtdVendasBar || 0), 0),
    vendasPorOperador.reduce((s, o) => s + Number(o.totalVendasBar || 0), 0),
    vendasPorOperador.reduce((s, o) => s + Number(o.totalEstornos || 0), 0),
  ]);
  styleXlsxTotalRow(totRow, [5, 7, 8]);

  ws.columns = [{ width: 14 }, { width: 30 }, { width: 20 }, { width: 14 }, { width: 20 }, { width: 15 }, { width: 22 }, { width: 18 }];
  await downloadWorkbook(wb, "LaMore_Relatorio_Operadores.xlsx");
}

export function exportarOperadoresPDF({ eventoNome, dataInicio, dataFim, vendasPorOperador = [] }) {
  const doc = new jsPDF("landscape");
  addPdfHeader(doc, "Relatório de Operadores e Usuários", eventoNome, dataInicio, dataFim);

  const body = [
    ...vendasPorOperador.map((op) => [
      op.status,
      op.nome,
      op.role,
      op.qtdRecargas,
      brl(op.totalRecargas),
      op.qtdVendasBar,
      brl(op.totalVendasBar),
      brl(op.totalEstornos),
    ]),
    [
      "TOTAL",
      `${vendasPorOperador.length} operadores`,
      "",
      vendasPorOperador.reduce((s, o) => s + Number(o.qtdRecargas || 0), 0),
      brl(vendasPorOperador.reduce((s, o) => s + Number(o.totalRecargas || 0), 0)),
      vendasPorOperador.reduce((s, o) => s + Number(o.qtdVendasBar || 0), 0),
      brl(vendasPorOperador.reduce((s, o) => s + Number(o.totalVendasBar || 0), 0)),
      brl(vendasPorOperador.reduce((s, o) => s + Number(o.totalEstornos || 0), 0)),
    ],
  ];

  autoTable(doc, {
    startY: 34,
    head: [["Status", "Operador / Usuário", "Função", "Qtd Rec.", "Total Recargas", "Qtd Bar", "Total Vendas Bar", "Estornos"]],
    body,
    theme: "grid",
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    alternateRowStyles: { fillColor: LIGHT_BG },
    didParseCell: (data) => {
      if (data.row.index === body.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = TOTAL_BG;
      }
    },
  });

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Relatorio_Operadores.pdf");
}

// ==================== 7. CORTESIAS POR PESSOA ====================
export async function exportarCortesiasXLSX({ eventoNome, dataInicio, dataFim, cortesiasConsolidadas = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La More Eventos";
  const wsPessoas = setupXlsxSheet(
    wb,
    "Resumo por Pessoa",
    "FF8B5CF6",
    `LA MORE EVENTOS — CORTESIAS POR PESSOA (${(eventoNome || "EVENTO").toUpperCase()})`,
    `Período: ${formatPeriodo(dataInicio, dataFim)} | Pessoas Beneficiadas: ${cortesiasConsolidadas.length}`,
    10
  );

  const header = wsPessoas.getRow(4);
  header.values = [
    "Nome da Pessoa", "Código Cartão", "CPF / Contato", "Operador Principal",
    "Cortesia Concedida", "Recargas Próprias", "Total Créditos", "Total Consumido", "Total Devolvido", "Saldo Restante",
  ];
  styleXlsxHeaderRow(header);

  cortesiasConsolidadas.forEach((p, idx) => {
    const row = wsPessoas.addRow([
      p.clienteNome, p.cartaoCodigo, p.clienteCpf || p.clienteCelular || "—", p.operadorPrincipal,
      p.totalCortesiaConcedida, p.totalRecargasPagas, p.totalCreditosCartao, p.totalConsumido, p.totalDevolvido, p.saldoRestante,
    ]);
    styleXlsxDataRow(row, idx % 2 === 0, [5, 6, 7, 8, 9, 10]);
  });

  const totRow = wsPessoas.addRow([
    "TOTAL",
    `${cortesiasConsolidadas.length} cartões`,
    "",
    "",
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.totalCortesiaConcedida || 0), 0),
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.totalRecargasPagas || 0), 0),
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.totalCreditosCartao || 0), 0),
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.totalConsumido || 0), 0),
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.totalDevolvido || 0), 0),
    cortesiasConsolidadas.reduce((s, p) => s + Number(p.saldoRestante || 0), 0),
  ]);
  styleXlsxTotalRow(totRow, [5, 6, 7, 8, 9, 10]);
  wsPessoas.columns = [{ width: 25 }, { width: 15 }, { width: 18 }, { width: 20 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];

  const wsItens = setupXlsxSheet(
    wb,
    "Itens Consumidos",
    "FF059669",
    `ITENS CONSUMIDOS EM CORTESIAS — ${(eventoNome || "EVENTO").toUpperCase()}`,
    `Período: ${formatPeriodo(dataInicio, dataFim)}`,
    8
  );
  const hItens = wsItens.getRow(4);
  hItens.values = ["Data", "Hora", "Cliente", "Código Cartão", "Produto Consumido", "Categoria", "Ponto / Atendente", "Valor Debitado"];
  styleXlsxHeaderRow(hItens, "FF059669");

  let totalItemIdx = 0;
  cortesiasConsolidadas.forEach((p) => {
    p.consumos.forEach((item) => {
      const row = wsItens.addRow([item.data, item.hora, p.clienteNome, p.cartaoCodigo, item.produtoNome, item.produtoGrupo, item.operador, item.valor]);
      styleXlsxDataRow(row, totalItemIdx % 2 === 0, [8]);
      totalItemIdx++;
    });
  });
  wsItens.columns = [{ width: 14 }, { width: 10 }, { width: 25 }, { width: 15 }, { width: 25 }, { width: 15 }, { width: 20 }, { width: 18 }];

  await downloadWorkbook(wb, "LaMore_Relatorio_Cortesias_Por_Pessoa.xlsx");
}

export function exportarCortesiasPDF({ eventoNome, dataInicio, dataFim, cortesiasConsolidadas = [], summary = {} }) {
  const doc = new jsPDF();
  addPdfHeader(doc, "Relatório Consolidado de Cortesias por Pessoa", eventoNome, dataInicio, dataFim);

  autoTable(doc, {
    startY: 35,
    head: [["Total Concedido", "Pessoas Beneficiadas", "Total Consumido", "Total Devolvido", "Saldo Restante"]],
    body: [[
      brl(summary.totalCortesiasValor),
      `${summary.totalCortesiasCartoesQtd || 0} pessoas`,
      brl(summary.totalCortesiasConsumido),
      brl(summary.totalCortesiasDevolvido),
      brl(Math.max(0, (summary.totalCortesiasValor || 0) - (summary.totalCortesiasConsumido || 0) - (summary.totalCortesiasDevolvido || 0))),
    ]],
    theme: "grid",
    headStyles: { fillColor: [139, 92, 246], textColor: 255, fontStyle: "bold" },
  });

  cortesiasConsolidadas.forEach((pessoa) => {
    let startY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 10 : 65;
    if (startY > 240) { doc.addPage(); startY = 20; }

    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text(`• ${pessoa.clienteNome} (Cartão: ${pessoa.cartaoCodigo})`, 14, startY);

    doc.setFontSize(9);
    doc.setTextColor(80);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Cortesia: ${brl(pessoa.totalCortesiaConcedida)} | Consumido: ${brl(pessoa.totalConsumido)} | Saldo: ${brl(pessoa.saldoRestante)}`,
      14,
      startY + 5
    );

    if (pessoa.consumos.length > 0) {
      autoTable(doc, {
        startY: startY + 8,
        head: [["Data/Hora", "Produto", "Categoria", "Atendente", "Valor"]],
        body: pessoa.consumos.map((c) => [`${c.data} ${c.hora}`, c.produtoNome, c.produtoGrupo, c.operador, brl(c.valor)]),
        theme: "striped",
        headStyles: { fillColor: [55, 65, 81], textColor: 255, fontSize: 8 },
        styles: { fontSize: 8 },
      });
    }
  });

  addPdfFooters(doc, eventoNome);
  doc.save("LaMore_Relatorio_Cortesias_Por_Pessoa.pdf");
}
