import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  LabelList,
} from 'recharts';
import { readContext } from '../data/investigationContext.js';
import {
  loadOptions,
  loadFinancing,
  financingKey,
  financingSeriesKey,
} from '../features/questions/brasil/api.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import { FUNDING, pct, num, money, moneyShort } from '../features/questions/brasil/format.js';
import {
  HatchDefs,
  Legend,
  Status,
  Block,
  DataTable,
  Method,
  fundingLegend,
} from '../features/questions/brasil/Parts.jsx';
import { CARGO_IDS } from '../features/questions/brasil/scope.js';
import './question-brasil.css';

const ELEITOS = '#713d32',
  NAO_ELEITOS = '#a69c88';

function initialScope() {
  const ctx = readContext();
  return {
    ano: Number(ctx.ano) || 2024,
    cargo: CARGO_IDS[String(ctx.cargo || '').toUpperCase()] || 13,
    uf: '',
  };
}

export default function QuestionEightShell() {
  const [scope, setScope] = useState(initialScope);
  const options = useQuery(loadOptions, 'opcoes');
  const cargos = (options.data?.cargos || []).filter((c) => c.anos_financiamento.length);
  const anos = cargos.find((c) => c.id === scope.cargo)?.anos_financiamento || [];
  // Ano incompatível com o cargo: usa a eleição mais recente disponível.
  useEffect(() => {
    if (anos.length && !anos.includes(scope.ano))
      setScope((s) => ({ ...s, ano: anos[anos.length - 1] }));
  }, [anos.join(','), scope.ano]);
  const ready = !options.data || anos.includes(scope.ano);
  const result = useQuery(loadFinancing, ready ? financingKey(scope) : '');
  const series = useQuery(loadFinancing, financingSeriesKey(scope));
  const change = (patch) => setScope((s) => ({ ...s, ...patch }));
  const cargoName = cargos.find((c) => c.id === scope.cargo)?.nome || '';
  const place = scope.uf ? options.data?.estados.find((e) => e.uf === scope.uf)?.nome : 'Brasil';

  return (
    <div className="qb-shell">
      <HatchDefs />
      <header className="qb-head">
        <span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 08</span>
        <h1>Financiamento</h1>
        <p>
          Como a composição do financiamento de campanha, entre recursos públicos e privados, se
          relaciona com o resultado eleitoral dos candidatos?
        </p>
      </header>

      <section className="qb-filters" aria-label="Recorte da investigação">
        <h2>Recorte</h2>
        <div>
          <label>
            Ano eleitoral
            <select value={scope.ano} onChange={(e) => change({ ano: Number(e.target.value) })}>
              {(anos.length ? [...anos].reverse() : [scope.ano]).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Cargo
            <select value={scope.cargo} onChange={(e) => change({ cargo: Number(e.target.value) })}>
              {(cargos.length ? cargos : [{ id: scope.cargo, nome: 'Carregando…' }]).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select value={scope.uf} onChange={(e) => change({ uf: e.target.value })}>
              <option value="">Todos os estados</option>
              {(options.data?.estados || []).map((e) => (
                <option key={e.uf} value={e.uf}>
                  {e.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <Status result={result} label="o financiamento deste recorte">
        {(data) => <FinancingStory data={data} place={place} cargo={cargoName} />}
      </Status>

      <Block
        kicker={`${cargoName} · ${place} · todas as eleições`}
        title="A parcela pública ao longo do tempo"
        lead="Quanto do dinheiro de campanha veio de fundos públicos, separando quem se elegeu de quem não se elegeu."
      >
        <Status result={series} label="a série histórica">
          {(rows) => <PublicShareSeries rows={rows} />}
        </Status>
      </Block>

      <Method
        items={[
          'Público e privado seguem a classificação da própria base (Receita_Candidatura.tipo_financiamento). Público reúne Fundo Especial (FEFC) e Fundo Partidário; privado reúne doações, recursos próprios e outros recursos.',
          'Parcela pública = recursos públicos ÷ (públicos + privados) de cada candidatura. “Origem não informada” e “sem financiamento declarado” ficam em grupos próprios: ausência de registro não é zero.',
          'Candidaturas do 1º turno de eleições ordinárias com resultado registrado. Eleito considera também o 2º turno. Valores nominais, sem correção pela inflação.',
          'Repasses entre candidaturas podem aparecer como receita de mais de uma campanha.',
          'Associação não é causa: partidos tendem a direcionar fundos públicos a candidaturas que já consideram competitivas, e o tamanho da campanha também pesa.',
        ]}
      />
    </div>
  );
}

function FinancingStory({ data, place, cargo }) {
  const { resumo, faixas, composicao, escopo } = data;
  if (!resumo.candidaturas)
    return <p className="qb-state">Não há candidaturas com resultado neste recorte.</p>;
  const comFin = faixas.filter(
    (f) => !['sem', 'nao_informado'].includes(f.faixa) && f.candidaturas >= 30,
  );
  const best = comFin.reduce(
    (a, b) => ((b.taxa_eleicao ?? -1) > (a?.taxa_eleicao ?? -1) ? b : a),
    null,
  );
  const eleitos = composicao.find((c) => c.eleito),
    nao = composicao.find((c) => !c.eleito);
  const max = Math.max(...faixas.map((f) => f.taxa_eleicao || 0), resumo.taxa_geral || 0) || 1;

  return (
    <>
      <section className="qb-answer" aria-label="Resposta em números">
        <article>
          <small>Candidaturas no recorte</small>
          <strong>{num(resumo.candidaturas)}</strong>
          <p>
            {num(resumo.eleitos)} eleitas — {pct(resumo.taxa_geral, 1)} de taxa geral de eleição.
          </p>
        </article>
        <article>
          <small>Parcela pública típica (mediana)</small>
          <strong>
            {pct(eleitos?.mediana_parcela_publica)} <em>vs</em> {pct(nao?.mediana_parcela_publica)}
          </strong>
          <p>Eleitos vs não eleitos, entre candidaturas com financiamento declarado.</p>
        </article>
        {best && (
          <article>
            <small>Faixa com maior taxa de eleição</small>
            <strong>{best.rotulo}</strong>
            <p>
              {pct(best.taxa_eleicao, 1)} se elegeram ({num(best.eleitos)} de{' '}
              {num(best.candidaturas)}).
            </p>
          </article>
        )}
      </section>

      <Block
        kicker={`${cargo} · ${place} · ${escopo.ano}`}
        title="Chance de eleição por composição do financiamento"
        lead="As candidaturas foram agrupadas pela parcela pública do dinheiro que declararam. A barra mostra quantas, em cada grupo, se elegeram."
      >
        <ol className="qb-rates" aria-label="Taxa de eleição por faixa de parcela pública">
          {faixas
            .filter((f) => f.candidaturas > 0)
            .map((f) => {
              const muted = ['sem', 'nao_informado'].includes(f.faixa);
              return (
                <li key={f.faixa} className={muted ? 'is-muted' : ''}>
                  <span>{f.rotulo}</span>
                  <div
                    className="qb-track"
                    title={`${num(f.eleitos)} eleitos de ${num(f.candidaturas)} candidaturas`}
                  >
                    <i
                      className={muted ? 'is-hatch' : ''}
                      style={{ width: ((f.taxa_eleicao || 0) / max) * 100 + '%' }}
                    />
                    <em
                      style={{ left: ((resumo.taxa_geral || 0) / max) * 100 + '%' }}
                      aria-hidden="true"
                    />
                  </div>
                  <b>{pct(f.taxa_eleicao, 1)}</b>
                  <small>{num(f.candidaturas)} candidaturas</small>
                </li>
              );
            })}
        </ol>
        <p className="qb-note">
          <i className="qb-rule-mark" aria-hidden="true" /> Linha vertical: taxa geral do recorte (
          {pct(resumo.taxa_geral, 1)}). Grupos com poucas candidaturas variam muito.
        </p>
        <DataTable
          caption="Resultado por faixa de parcela pública"
          head={[
            'Faixa',
            'Candidaturas',
            'Eleitos',
            'Taxa de eleição',
            'Mediana de votos',
            'Mediana do financiamento',
          ]}
          rows={faixas.map((f) => [
            f.rotulo,
            num(f.candidaturas),
            num(f.eleitos),
            pct(f.taxa_eleicao, 1),
            num(f.mediana_votos),
            money(f.mediana_financiamento),
          ])}
        />
      </Block>

      <Block
        kicker="Quem venceu e quem perdeu"
        title="De onde veio o dinheiro"
        lead="Soma de todos os recursos declarados por eleitos e por não eleitos, dividida pela origem. A soma mostra onde está o volume de dinheiro; a mediana, acima, mostra a candidatura típica — as duas podem contar histórias diferentes, porque poucos candidatos concentram grande parte do fundo público."
      >
        <Legend items={fundingLegend} />
        <div className="qb-split">
          {[eleitos, nao].filter(Boolean).map((c) => {
            const total = c.publico + c.privado + c.nao_informado || 1;
            return (
              <article key={String(c.eleito)}>
                <h3>{c.eleito ? 'Eleitos' : 'Não eleitos'}</h3>
                <div
                  className="qb-stack"
                  role="img"
                  aria-label={`${c.eleito ? 'Eleitos' : 'Não eleitos'}: ${pct(c.publico / total)} público, ${pct(c.privado / total)} privado`}
                >
                  {Object.keys(FUNDING).map((k) =>
                    c[k] > 0 ? (
                      <i
                        key={k}
                        className={k === 'nao_informado' ? 'is-hatch' : ''}
                        style={{
                          width: (c[k] / total) * 100 + '%',
                          background: k === 'nao_informado' ? undefined : FUNDING[k].color,
                        }}
                        title={`${FUNDING[k].label}: ${money(c[k])}`}
                      >
                        {c[k] / total >= 0.12 && pct(c[k] / total)}
                      </i>
                    ) : null,
                  )}
                </div>
                <dl>
                  <div>
                    <dt>Total declarado</dt>
                    <dd>{moneyShort(total)}</dd>
                  </div>
                  <div>
                    <dt>Financiamento mediano</dt>
                    <dd>{money(c.mediana_financiamento)}</dd>
                  </div>
                  <div>
                    <dt>Com financiamento declarado</dt>
                    <dd>
                      {num(c.com_financiamento)} de {num(c.candidaturas)}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      </Block>
    </>
  );
}

function PublicShareSeries({ rows }) {
  const years = [...new Set(rows.map((r) => r.ano))];
  const share = (r) =>
    r && r.publico + r.privado > 0 ? (r.publico / (r.publico + r.privado)) * 100 : null;
  const data = years.map((ano) => ({
    ano,
    eleitos: share(rows.find((r) => r.ano === ano && r.eleito)),
    nao: share(rows.find((r) => r.ano === ano && !r.eleito)),
  }));
  if (!data.length) return <p className="qb-state">Sem financiamento declarado para este cargo.</p>;
  const lastLabel = (key) => (props) =>
    props.index === data.length - 1 && props.value != null ? (
      <text x={props.x + 8} y={props.y + 4} fill="#2b2924" fontSize={12}>
        {key === 'eleitos' ? 'Eleitos' : 'Não eleitos'} {Math.round(props.value)}%
      </text>
    ) : null;
  return (
    <>
      <ul className="qb-legend">
        <li>
          <i className="qb-swatch" style={{ background: ELEITOS }} /> Eleitos
        </li>
        <li>
          <i className="qb-swatch" style={{ background: NAO_ELEITOS }} /> Não eleitos
        </li>
      </ul>
      <div
        className="qb-chart"
        role="img"
        aria-label="Parcela pública do financiamento por ano, eleitos e não eleitos"
      >
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data} margin={{ top: 12, right: 112, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e4dccd" />
            <XAxis
              dataKey="ano"
              tickLine={false}
              axisLine={{ stroke: '#988e7b' }}
              tick={{ fill: '#4d463b', fontSize: 12 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => v + '%'}
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#70634e', fontSize: 12 }}
            />
            {years.includes(2018) && (
              <ReferenceLine
                x={2018}
                stroke="#988e7b"
                strokeDasharray="3 3"
                label={{
                  value: 'Fundo Especial (FEFC)',
                  position: 'insideTopLeft',
                  fill: '#70634e',
                  fontSize: 11,
                }}
              />
            )}
            <Tooltip
              formatter={(v, k) => [
                v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%',
                k === 'eleitos' ? 'Eleitos' : 'Não eleitos',
              ]}
              labelFormatter={(l) => 'Eleição de ' + l}
              contentStyle={{ background: '#fffdf8', border: '1px solid #d8ceba', fontSize: 13 }}
            />
            <Line
              dataKey="eleitos"
              stroke={ELEITOS}
              strokeWidth={2}
              dot={{ r: 4, fill: ELEITOS, stroke: '#fffdf8', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            >
              <LabelList content={lastLabel('eleitos')} />
            </Line>
            <Line
              dataKey="nao"
              stroke={NAO_ELEITOS}
              strokeWidth={2}
              dot={{ r: 4, fill: NAO_ELEITOS, stroke: '#fffdf8', strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            >
              <LabelList content={lastLabel('nao')} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Parcela pública do financiamento por ano"
        head={['Ano', 'Eleitos', 'Não eleitos']}
        rows={data.map((d) => [
          d.ano,
          d.eleitos == null ? '—' : d.eleitos.toFixed(1) + '%',
          d.nao == null ? '—' : d.nao.toFixed(1) + '%',
        ])}
      />
    </>
  );
}
