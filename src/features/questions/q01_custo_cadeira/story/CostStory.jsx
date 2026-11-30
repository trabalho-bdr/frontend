import { useEffect, useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { request } from '../../../../data/client.js';
import { readContext } from '../../../../data/investigationContext.js';
import { electionYear, factorFor, yearStatus } from './costStory.js';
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
const storyKeys = ['cargo', 'ano', 'uf', 'municipio', 'partido', 'moeda'];
const storyParams = () => new URLSearchParams(location.hash.slice(1));

function saveStory(values) {
  const params = storyParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set('q1story_' + key, value);
    else params.delete('q1story_' + key);
  }
  history.replaceState(history.state, '', '#' + params);
}

export default function CostStory({ onGo }) {
  const elections = useQuery('/pesquisa/1/recortes');
  return (
    <div className="cs">
      <QueryStatus result={elections} label="as eleições do acervo" />
      {elections.data && <StoryContent catalog={elections.data} onGo={onGo} />}
    </div>
  );
}

function StoryContent({ catalog, onGo }) {
  const [selection, setSelection] = useState(() => {
    const saved = readContext();
    const params = storyParams();
    const persisted = Object.fromEntries(
      storyKeys.map((key) => [key, params.get('q1story_' + key) || '']),
    );
    return persisted.cargo
      ? persisted
      : {
          cargo: saved.cargo || 'VEREADOR',
          ano: saved.ano || '',
          uf: saved.uf || '',
          municipio: saved.municipioId || '',
          partido: saved.partido || '',
        };
  });
  const [notice, setNotice] = useState('');
  const real = selection.moeda !== 'nominal';
  const offices = Object.keys(catalog.anos_por_cargo);
  const cargo = offices.includes(selection.cargo) ? selection.cargo : offices[0];
  const electionRows = catalog.eleicoes.filter((entry) => entry.cargo === cargo);
  const availableYears = [...new Set(electionRows.map((entry) => entry.ano))];
  const years = catalog.anos_por_cargo[cargo];
  const ano = electionYear(years, availableYears, selection.ano, catalog.anos_no_banco);
  const national = cargo === 'PRESIDENTE';
  const municipal = catalog.cargos_municipais.includes(cargo);
  const executive = catalog.cargos_executivos.includes(cargo);
  const status = yearStatus(ano, availableYears, catalog.anos_no_banco);
  const states = national
    ? []
    : [
        ...new Set(electionRows.filter((entry) => entry.ano === ano).map((entry) => entry.uf)),
      ].sort();
  const uf = states.includes(selection.uf) ? selection.uf : '';
  const requestedTown = municipal && uf ? selection.municipio : '';
  const facets = useQuery(
    !status ? endpoint('recortes', { ano, cargo, uf, municipio: requestedTown }) : null,
  );
  const municipio = facets.data?.municipios.some((town) => String(town.id) === requestedTown)
    ? requestedTown
    : '';
  const partyScope = useQuery(
    facets.data && requestedTown !== municipio
      ? endpoint('recortes', { ano, cargo, uf, municipio })
      : null,
  );
  const partyOptions = requestedTown === municipio ? facets : partyScope;
  const partido = partyOptions.data?.partidos.includes(selection.partido) ? selection.partido : '';
  const scope = { ano, cargo, uf, municipio, partido };
  const query = endpoint('distribuicao', scope);
  const investigation = useQuery(status || partyOptions.data ? query : null);
  const data = investigation.data;
  const row = data?.summary;
  const factor = factorFor(data?.inflation, ano, real);
  const unit = real
    ? factor === null
      ? 'Correção monetária indisponível para este ano'
      : 'Reais de dezembro de 2024 · IPCA'
    : 'Reais nominais';
  const change = (patch) => {
    const next = { ...scope, moeda: selection.moeda, ...patch };
    setSelection(next);
    saveStory(next);
    setNotice('');
  };
  const changeCargo = (value) => {
    const available = catalog.eleicoes
      .filter((entry) => entry.cargo === value)
      .map((entry) => entry.ano);
    const nextYear = electionYear(
      catalog.anos_por_cargo[value],
      available,
      ano,
      catalog.anos_no_banco,
    );
    const nextUf =
      value !== 'PRESIDENTE' &&
      catalog.eleicoes.some(
        (entry) => entry.cargo === value && entry.ano === nextYear && entry.uf === uf,
      )
        ? uf
        : '';
    change({ cargo: value, ano: nextYear, uf: nextUf, municipio: '', partido: '' });
    if (nextYear !== ano)
      setNotice(`O ano foi ajustado de ${ano} para ${nextYear} para o cargo selecionado.`);
  };
  const territories = municipal ? data?.municipios : data?.estados;

  return (
    <>
      <fieldset className="cs-controls">
        <legend>Recorte da investigação</legend>
        <SearchSelect label="Cargo" value={cargo} options={offices} onChange={changeCargo} />
        <SearchSelect
          label="Ano eleitoral"
          value={ano}
          options={years.map((year) => ({
            value: year,
            label: `${year}${availableYears.includes(year) ? '' : ' · ' + yearStatus(year, availableYears, catalog.anos_no_banco)}`,
          }))}
          onChange={(value) =>
            change({
              ano: value,
              uf: electionRows.some((entry) => entry.ano === Number(value) && entry.uf === uf)
                ? uf
                : '',
              municipio: '',
              partido: '',
            })
          }
        />
        <SearchSelect
          label="UF"
          value={uf}
          options={all(national ? 'Disputa nacional' : 'UFs disponíveis no acervo', states)}
          disabled={national || !states.length}
          onChange={(value) => change({ uf: value, municipio: '', partido: '' })}
        />
        {municipal && (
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
          disabled={!partyOptions.data}
          options={all('Todos os partidos', partyOptions.data?.partidos || [])}
          onChange={(value) => change({ partido: value })}
        />
        <label className="cs-money-mode">
          Valores monetários
          <select
            value={real ? 'real' : 'nominal'}
            onChange={(event) => change({ moeda: event.target.value })}
          >
            <option value="real">Reais de dezembro de 2024 (IPCA)</option>
            <option value="nominal">Reais nominais</option>
          </select>
        </label>
        <QueryStatus result={facets} label="as opções do recorte" />
        <QueryStatus result={partyScope} label="as opções de partido" />
        {notice && <p role="status">{notice}</p>}
      </fieldset>
      <QueryStatus result={investigation} label="as despesas do recorte" />
      {data && (
        <>
          <Scene title="O dinheiro por trás de uma cadeira">
            {status ? (
              <p role="status">
                {ano} · {status}.
                {national && ' A análise presidencial exige registros da disputa nacional.'}
              </p>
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
                {row.com_valor === 0 ? (
                  <p role="status">Nenhuma despesa conhecida neste recorte.</p>
                ) : (
                  row.com_valor < row.candidaturas && (
                    <p className="cs-note">Cobertura financeira parcial.</p>
                  )
                )}
                {row.eleitos === 0 && (
                  <p role="status">Sem eleitos registrados. O custo por eleito fica indefinido.</p>
                )}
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
              databaseYears={catalog.anos_no_banco}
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
              {row.eleitos > 0 && (
                <Scene
                  title={
                    executive
                      ? 'Quem venceu a disputa executiva?'
                      : 'Cada cadeira, uma história financeira'
                  }
                >
                  <Hemicycle
                    key={query}
                    seats={data.assentos}
                    total={row.eleitos}
                    factor={factor}
                    onGo={onGo}
                    executive={executive}
                  />
                </Scene>
              )}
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
          {!national && territories?.length >= 2 && (
            <Scene title={municipal ? 'Duelo de cidades' : 'Comparação entre estados'}>
              <CityDuel
                key={query}
                cities={territories}
                factor={factor}
                unit={unit}
                municipality={municipal ? municipio : uf}
                statewide={!municipal}
              />
            </Scene>
          )}
          <section className="cs-method">
            <h2>Fonte e método</h2>
            <p>
              {national
                ? 'Abrangência nacional. A chapa é representada pela candidatura titular.'
                : municipal
                  ? 'Disputas municipais. O recorte agregado abrange apenas as UFs do acervo.'
                  : 'Disputas estaduais. O recorte agregado abrange apenas as UFs do acervo.'}{' '}
              {executive
                ? 'Disputa majoritária para uma vaga titular por território, com segundo turno quando aplicável.'
                : cargo === 'SENADOR'
                  ? 'Disputa majoritária. O número de vagas varia por eleição e os suplentes de senador ficam fora do cálculo.'
                  : 'Disputa proporcional com múltiplas vagas por território.'}{' '}
              O denominador usa eleitos registrados e não uma contagem de vagas oficiais.
            </p>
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
