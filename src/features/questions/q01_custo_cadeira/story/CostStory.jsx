import { useEffect, useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { request } from '../../../../data/client.js';
import { readContext } from '../../../../data/investigationContext.js';
import { factorFor } from './costStory.js';
import { useInView } from './useInView.js';
import Receipt from './Receipt.jsx';
import HundredDots from './HundredDots.jsx';
import PriceTags from './PriceTags.jsx';
import TrimSlider from './TrimSlider.jsx';
import Hemicycle from './Hemicycle.jsx';
import SpendingQueues from './SpendingQueues.jsx';
import CityDuel from './CityDuel.jsx';
import './cost-story.css';

function useQuery(path) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal, timeout: 90000 })
      .then((data) => {
        if (!controller.signal.aborted) setState({ path, revision, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ path, revision, error: true });
      });
    return () => controller.abort();
  }, [path, revision]);
  const current = state?.path === path && state.revision === revision ? state : null;
  return {
    ...current,
    loading: Boolean(path && !current),
    retry: () => setRevision((value) => value + 1),
  };
}

function QueryStatus({ result, label }) {
  return result.error ? (
    <p role="status">
      Falha ao consultar {label}.{' '}
      <button type="button" onClick={result.retry}>
        Tentar novamente
      </button>
    </p>
  ) : result.loading ? (
    <p role="status">Carregando {label}…</p>
  ) : null;
}

function Scene({ title, children }) {
  const [ref, seen] = useInView();
  return (
    <section ref={ref} className={`cs-scene ${seen ? 'is-in' : ''}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const all = (label, options) => [{ value: '', label }, ...options];
const endpoint = (path, scope) => `/pesquisa/1/${path}?${new URLSearchParams(scope)}`;

export default function CostStory({ onGo }) {
  const elections = useQuery('/pesquisa/1/recortes');
  return (
    <div className="cs">
      <QueryStatus result={elections} label="as eleições do acervo" />
      {elections.data &&
        (elections.data.eleicoes.length ? (
          <StoryContent catalog={elections.data} onGo={onGo} />
        ) : (
          <p role="status">Nenhuma eleição legislativa disponível no acervo.</p>
        ))}
    </div>
  );
}

function StoryContent({ catalog, onGo }) {
  const [selection, setSelection] = useState(() => {
    const saved = readContext();
    return {
      cargo: saved.cargo || 'VEREADOR',
      ano: saved.ano || '',
      uf: saved.uf || '',
      municipio: saved.municipioId || '',
      partido: saved.partido || '',
    };
  });
  const [real, setReal] = useState(true);
  const offices = [...new Set(catalog.eleicoes.map((entry) => entry.cargo))].sort();
  const cargo = offices.includes(selection.cargo) ? selection.cargo : offices[0];
  const electionRows = catalog.eleicoes.filter((entry) => entry.cargo === cargo);
  const availableYears = [...new Set(electionRows.map((entry) => entry.ano))];
  const years = catalog.anos_por_cargo[cargo];
  const ano = years.includes(Number(selection.ano))
    ? Number(selection.ano)
    : Math.max(...availableYears);
  const states = [...new Set(electionRows.map((entry) => entry.uf))].sort();
  const uf = states.includes(selection.uf) ? selection.uf : '';
  const municipio = cargo === 'VEREADOR' && uf ? selection.municipio : '';
  const partido = selection.partido;
  const facets = useQuery(
    availableYears.includes(ano) ? endpoint('recortes', { ano, cargo, uf, municipio }) : null,
  );
  const scope = { ano, cargo, uf, municipio, partido };
  const query = endpoint('distribuicao', scope);
  const investigation = useQuery(query);
  const data = investigation.data;
  const row = data?.summary;
  const factor = factorFor(data?.inflation, ano, real);
  const unit = real
    ? factor === null
      ? 'Correção monetária indisponível para este ano'
      : 'Reais de dezembro de 2024 · IPCA'
    : 'Reais nominais';
  const change = (patch) => setSelection({ ...scope, ...patch });

  return (
    <>
      <fieldset className="cs-controls">
        <legend>Recorte da investigação</legend>
        <SearchSelect
          label="Cargo"
          value={cargo}
          options={offices}
          onChange={(value) =>
            change({ cargo: value, ano: '', uf: '', municipio: '', partido: '' })
          }
        />
        <SearchSelect
          label="Ano eleitoral"
          value={ano}
          options={years.map((year) => ({
            value: year,
            label: `${year}${availableYears.includes(year) ? '' : ' · indisponível no acervo'}`,
          }))}
          onChange={(value) => change({ ano: value, municipio: '', partido: '' })}
        />
        <SearchSelect
          label="UF"
          value={uf}
          options={all('Seis UFs do acervo', states)}
          onChange={(value) => change({ uf: value, municipio: '', partido: '' })}
        />
        {cargo === 'VEREADOR' && (
          <SearchSelect
            label="Município"
            value={municipio}
            disabled={!uf || !facets.data}
            options={all(
              'Todos os municípios',
              (facets.data?.municipios || []).map((town) => ({ value: town.id, label: town.nome })),
            )}
            onChange={(value) => change({ municipio: value, partido: '' })}
          />
        )}
        <SearchSelect
          label="Partido"
          value={partido}
          disabled={!facets.data}
          options={all('Todos os partidos', facets.data?.partidos || [])}
          onChange={(value) => change({ partido: value })}
        />
        <label className="cs-money-mode">
          Valores monetários
          <select
            value={real ? 'real' : 'nominal'}
            onChange={(event) => setReal(event.target.value === 'real')}
          >
            <option value="real">Reais de dezembro de 2024 (IPCA)</option>
            <option value="nominal">Reais nominais</option>
          </select>
        </label>
        <QueryStatus result={facets} label="as opções do recorte" />
      </fieldset>
      <QueryStatus result={investigation} label="as despesas do recorte" />
      {data && (
        <>
          <Scene title="O dinheiro por trás de uma cadeira">
            {!availableYears.includes(ano) ? (
              <p role="status">O ano {ano} está indisponível no acervo para este cargo.</p>
            ) : !row ? (
              <p role="status">
                O ano está disponível. Nenhuma candidatura corresponde a este recorte.
              </p>
            ) : (
              <>
                {factor === null && (
                  <p className="cs-warn" role="status">
                    {unit}. Use a opção de valores nominais para consultar os montantes declarados.
                  </p>
                )}
                <Receipt row={row} factor={factor} unit={unit} />
              </>
            )}
          </Scene>
          {row && (
            <Scene title="De cada R$ 100 da disputa">
              <HundredDots row={row} />
            </Scene>
          )}
          <Scene title="Uma cadeira através do tempo">
            <p className="cs-note">
              A série amplia o ano e mantém cargo, território e partido. Cada etiqueta compara
              eleições do mesmo tipo.
            </p>
            <PriceTags
              years={years}
              rows={data.rows}
              available={availableYears}
              inflation={data.inflation}
              real={real}
            />
          </Scene>
          {row && (
            <>
              <Scene title="Média ou gasto típico?">
                <TrimSlider
                  key={query}
                  row={row}
                  top={data.topo}
                  factor={factor}
                  concentration={data.concentracao}
                />
              </Scene>
              <Scene title="Cada cadeira, uma história financeira">
                <Hemicycle
                  key={query}
                  seats={data.assentos}
                  total={row.eleitos}
                  factor={factor}
                  onGo={onGo}
                />
              </Scene>
              <Scene title="Gastos e resultados eleitorais">
                <SpendingQueues
                  key={query}
                  bands={data.faixas}
                  row={row}
                  factor={factor}
                  unit={unit}
                />
              </Scene>
            </>
          )}
          {cargo === 'VEREADOR' && (
            <Scene title="Duelo de cidades">
              {data.municipios.length >= 2 ? (
                <CityDuel
                  key={query}
                  cities={data.municipios}
                  factor={factor}
                  unit={unit}
                  municipality={municipio}
                />
              ) : (
                <p className="cs-note">
                  São necessários dois municípios com registros no mesmo recorte eleitoral.
                </p>
              )}
            </Scene>
          )}
          <section className="cs-method">
            <h2>Fonte e método</h2>
            <p>
              Acervo eleitoral do TSE. Eleições ordinárias e último turno observado na base
              consolidada. Os montantes usam o total declarado de despesas da candidatura. O campo
              não separa contratos de pagamentos.
            </p>
            <p>
              Suplentes formam um grupo próprio. Registros sem situação eleitoral conclusiva ficam
              em resultado indefinido. Situações de registro, como indeferimento, renúncia e
              cancelamento, são distintas do resultado eleitoral.
            </p>
            {data.inflation?.method && <p>{data.inflation.method}</p>}
          </section>
        </>
      )}
    </>
  );
}
