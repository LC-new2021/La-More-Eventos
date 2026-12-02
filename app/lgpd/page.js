import Link from "next/link";

export const metadata = {
  title: "Política de Privacidade, Termos de Consumo Digital & Conformidade LGPD | La More Eventos",
  description:
    "Documentação oficial de conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 - LGPD) para Cartão de Consumo Digital, Bares e Organizadores de Eventos.",
};

export default function LgpdEventosPage() {
  return (
    <div className="min-h-screen bg-[#0F1C3F] text-white py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        {/* Cabeçalho */}
        <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-6 sm:p-10 space-y-4 shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-200 text-xs font-black uppercase tracking-wider">
            <span>🛡️</span> Respaldo Jurídico Oficial • Lei nº 13.709/2018 (LGPD)
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-white leading-tight">
            Política de Privacidade, Proteção de Dados (LGPD) &amp; Termos do Cartão Digital
          </h1>
          <p className="text-sm text-blue-100/90 leading-relaxed">
            Este documento regulamenta o tratamento de dados pessoais, as regras de operação cashless e as responsabilidades legais da plataforma <strong>La More Eventos</strong> (`eventos.grupolamore.com.br`), tanto para os clientes usuários do <strong>Cartão de Consumo Digital</strong> quanto para os <strong>Organizadores / Produtores de Eventos</strong>, em estrita observância à <strong>Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD)</strong>, ao <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong> e ao <strong>Código de Defesa do Consumidor (Lei nº 8.078/1990)</strong>.
          </p>
          <p className="text-xs text-blue-200/70 font-mono">
            Vigência contínua: 2026 • Grupo La More
          </p>
        </div>

        {/* 1. Cartão de Consumo Digital */}
        <section id="cartao" className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-teal-300 flex items-center gap-2">
            <span>1.</span> Tratamento de Dados no Cartão de Consumo Digital (Titular / Consumidor)
          </h2>
          <div className="space-y-3 text-sm text-blue-100/90 leading-relaxed">
            <p>
              Para viabilizar o consumo ágil nos bares e praças de alimentação sem filas e proteger o saldo financeiro do participante contra extravio ou fraude, coletamos estritamente os dados mínimos necessários (<em>Princípio da Necessidade — Art. 6º, III da LGPD</em>):
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Nome Completo, Telefone/WhatsApp e CPF:</strong> utilizados para vinculação nominal do Cartão Digital (`CART-...`), recuperação imediata de saldo em caso de perda ou descarregamento do aparelho celular, prevenção a fraudes e identificação exigida pelo Banco Central nas liquidações via PIX e Cartão (<em>Base Legal: Art. 7º, V — Execução de Contrato e Art. 7º, IX — Prevenção à Fraude</em>);
              </li>
              <li>
                <strong>Histórico de Recargas e Consumo em Bares:</strong> registrado em tempo real no extrato do cartão para total transparência ao consumidor, conciliação financeira do evento e auditoria contra cobranças indevidas;
              </li>
              <li>
                <strong>Segurança e Tokenização de Pagamentos:</strong> todas as recargas via PIX, Cartão de Crédito ou Débito são processadas diretamente por instituições de pagamento homologadas pelo Banco Central do Brasil (<strong>Mercado Pago</strong> e <strong>Banco Asaas</strong>). A plataforma <strong>não armazena número aberto de cartão nem código de segurança (CVV)</strong>, operando apenas com tokens criptografados quando o titular opta pela recarga rápida.
              </li>
            </ul>
          </div>
        </section>

        {/* 2. Regras Operacionais do Cartão */}
        <section id="termos" className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-teal-300 flex items-center gap-2">
            <span>2.</span> Condições de Uso do Cartão Digital e Saldo por Evento
          </h2>
          <div className="space-y-3 text-sm text-blue-100/90 leading-relaxed">
            <p>
              <strong>2.1. Independência de Saldos por Evento:</strong> cada evento/festa possui contabilidade própria sob responsabilidade de seu respectivo Organizador. Os cartões ativos são identificados individualmente por festa, sem mistura de saldos.
            </p>
            <p>
              <strong>2.2. Política de Uso de Saldo:</strong> aplicam-se ao saldo remanescente as regras específicas divulgadas pelo Organizador de cada evento (incluindo utilização durante os dias do evento, eventual política de reembolso configurada pelo produtor ou destinação solidária expressamente informada no topo e rodapé do Cartão Digital).
            </p>
            <p>
              <strong>2.3. Guarda do QR Code:</strong> o QR Code exibido no Cartão Digital funciona como meio de pagamento presencial nos terminais de bar. O titular compromete-se a não compartilhar capturas de tela (prints) do seu cartão com terceiros.
            </p>
          </div>
        </section>

        {/* 3. Organizadores, Produtores e Operadores */}
        <section id="organizadores" className="bg-amber-500/10 border-2 border-amber-400/40 rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-amber-300 flex items-center gap-2">
            <span>3.</span> Termo de Responsabilidade e Conformidade LGPD para Organizadores e Equipes
          </h2>
          <div className="space-y-3 text-sm text-blue-50 leading-relaxed">
            <p>
              Nos termos dos <strong>Arts. 5º, VI, VII e 42 a 46 da Lei nº 13.709/2018 (LGPD)</strong>, a plataforma La More Eventos atua como <strong>Operadora Tecnológica</strong> da infraestrutura cashless, enquanto o <strong>Organizador / Produtor do Evento</strong> atua como <strong>Controlador</strong> dos dados operacionais e comerciais gerados em seu evento. Ao acessar a Retaguarda (`/org`), cadastrar operadores ou consultar a base de clientes, o Organizador assume formalmente que:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-blue-100">
              <li>
                Os dados de clientes (Nome, CPF, Telefone e consumo) destinam-se <strong>única e exclusivamente</strong> à gestão operacional, fiscal, suporte ao consumidor e auditoria financeira daquele evento específico;
              </li>
              <li>
                É terminantemente <strong>proibida</strong> a venda, cessão, exposição pública ou compartilhamento da lista de clientes com terceiros estranhos à operação, bem como o envio de comunicações publicitárias sem base legal válida;
              </li>
              <li>
                O Organizador é responsável por credenciar apenas operadores contratados e identificados para os terminais de Caixa (`/pos`) e Bar (`/bar`), revogando os acessos imediatamente após o encerramento do turno ou do evento;
              </li>
              <li>
                O descumprimento das obrigações de sigilo e proteção de dados sujeita o infrator à responsabilização civil, contratual e administrativa perante os titulares e a Autoridade Nacional de Proteção de Dados (ANPD).
              </li>
            </ul>
          </div>
        </section>

        {/* 4. Retenção Fiscal, Segurança e Direitos do Titular */}
        <section className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-teal-300 flex items-center gap-2">
            <span>4.</span> Retenção Legal, Segurança e Direitos do Titular (Art. 18 da LGPD)
          </h2>
          <p className="text-sm text-blue-100/90 leading-relaxed">
            Os registros transacionais de recarga e consumo são armazenados em banco de dados criptografado pelo prazo legal de 5 (cinco) anos para cumprimento de obrigações fiscais, contábeis e regulatórias (Art. 16, I da LGPD). O titular pode solicitar a qualquer tempo informações sobre o tratamento, correção cadastral ou exercício de seus direitos legais junto ao nosso Encarregado de Dados (DPO):
          </p>
          <div className="p-4 rounded-2xl bg-black/30 border border-white/15 text-xs sm:text-sm space-y-1">
            <p className="font-bold text-white">Canal Oficial de Privacidade &amp; Encarregado de Dados (DPO) — Grupo La More:</p>
            <p className="font-mono text-teal-300">
              <a href="mailto:diretoria@grupolamore.com.br" className="hover:underline">diretoria@grupolamore.com.br</a>
              {" • "}
              <a href="mailto:contato@grupolamore.com.br" className="hover:underline">contato@grupolamore.com.br</a>
            </p>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="px-5 py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all"
            >
              ← Voltar ao Sistema
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
