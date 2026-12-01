import { useEffect, useState } from 'react';
import SearchSelect from '../../../../catalog/SearchSelect.jsx';
import { request } from '../../../../data/client.js';
import { readContext } from '../../../../data/investigationContext.js';
import { electionYear, yearStatus } from './costStory.js';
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
// Ao trocar de ano, o cargo vira o equivalente disputado naquele ano.
const EQUIVALENT = {
  VEREADOR: ['DEPUTADO ESTADUAL', 'DEPUTADO FEDERAL'],
  PREFEITO: ['GOVERNADOR', 'PRESIDENTE'],
  'DEPUTADO ESTADUAL': ['VEREADOR'],
  'DEPUTADO FEDERAL': ['VEREADOR'],
  SENADOR: ['PREFEITO'],
  GOVERNADOR: ['PREFEITO'],
  PRESIDENTE: ['PREFEITO'],
};
const endpoint = (path, scope) => `/pesquisa/1/${path}?${new URLSearchParams(scope)}`;
const storyKeys = ['cargo', 'ano', 'uf', 'municipio', 'partido'];
const storyParams = () => new URLSearchParams(location.hash.slice(1));

function saveStory(values) {
  const params = storyParams();
  params.delete('q1story_moeda');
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
  const change = (patch) => {
    const next = { ...scope, ...patch };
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
  // Ordem eleição → cargo: todos os anos do acervo e, para cada ano, só os cargos disputados nele.
  const allYears = [...new Set(offices.flatMap((office) => catalog.anos_por_cargo[office]))].sort(
    (a, b) => b - a,
  );
  const officesOfYear = (year) =>
    offices.filter((office) => catalog.anos_por_cargo[office].includes(Number(year)));
  const changeYear = (value) => {
    const year = Number(value);
    const options = officesOfYear(year);
    const nextCargo = options.includes(cargo)
      ? cargo
      : (EQUIVALENT[cargo] || []).find((office) => options.includes(office)) || options[0];
    const keepUf = catalog.eleicoes.some(
      (entry) => entry.cargo === nextCargo && entry.ano === year && entry.uf === uf,
    );
    change({
      ano: year,
      cargo: nextCargo,
      uf: nextCargo !== 'PRESIDENTE' && keepUf ? uf : '',
      municipio: nextCargo === cargo && keepUf ? municipio : '',
      partido: '',
    });
  };
  const reset = () =>
    change({ ano: allYears.includes(2024) ? 2024 : allYears[0], cargo: 'VEREADOR', uf: '', municipio: '', partido: '' });

  return (
    <>
      <fieldset className="cs-controls">
        <legend>Escolha qual disputa você quer investigar</legend>
        <SearchSelect
          label="Ano eleitoral"
          value={ano}
          options={allYears.map((year) => ({ value: year, label: String(year) }))}
          onChange={changeYear}
        />
        <SearchSelect
          label="Cargo"
          value={cargo}
          options={officesOfYear(ano)}
          onChange={changeCargo}
        />
        <SearchSelect
          label="UF"
          value={uf}
          options={all(national ? 'Disputa nacional' : 'Todas as UFs do recorte', states)}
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
        <button type="button" className="cs-reset" onClick={reset}>
          Limpar filtros
        </button>
        <QueryStatus result={facets} label="as opções do recorte" />
        <QueryStatus result={partyScope} label="as opções de partido" />
        {notice && <p role="status">{notice}</p>}
      </fieldset>
      <QueryStatus result={investigation} label="as despesas do recorte" />
      {data && (
        <>
          <Scene title="Quanto dinheiro a eleição inteira movimenta para preencher uma única cadeira?">
            {status ? (
              <p role="status">
                {ano} · {status}.
                {national && ' A análise presidencial exige registros da disputa nacional.'}
              </p>
            ) : !row ? (
              <p role="status">
                O ano está disponível, mas nenhuma candidatura corresponde aos filtros escolhidos.
              </p>
            ) : (
              <>
                <Receipt row={row} />
                {row.com_valor === 0 ? (
                  <p role="status">Nenhuma candidatura informou despesas neste recorte.</p>
                ) : (
                  row.com_valor < row.candidaturas && (
                    <p className="cs-note">
                      Parte das candidaturas não tem despesa informada na base; elas ficam de fora
                      da soma em vez de entrarem como gasto zero.
                    </p>
                  )
                )}
                {row.eleitos === 0 && (
                  <p role="status">
                    Não há eleitos registrados neste recorte, então não é possível dividir o gasto
                    por cadeira.
                  </p>
                )}
              </>
            )}
          </Scene>
          {row && (
            <Scene title="De cada R$ 100 gastos na campanha, quanto bancou vencedores e quanto ficou pelo caminho?">
              <HundredDots row={row} />
            </Scene>
          )}
          <Scene title="Chegar ao poder está ficando mais caro ou mais barato a cada eleição?">
            <PriceTags
              years={years}
              rows={data.rows}
              available={availableYears}
              databaseYears={catalog.anos_no_banco}
            />
          </Scene>
          {row && (
            <>
              <Scene title="Uns poucos supergastadores distorcem a conta? Qual é o gasto real de um eleito comum?">
                <TrimSlider
                  key={query}
                  row={row}
                  top={data.topo}
                  concentration={data.concentracao}
                />
              </Scene>
              {row.eleitos > 0 && (
                <Scene
                  title={
                    executive && row.eleitos === 1
                      ? 'Quem venceu a disputa e quanto custou essa campanha?'
                      : 'Quem se elegeu gastando pouco — e quem teve as campanhas mais caras do plenário?'
                  }
                >
                  <Hemicycle key={query} seats={data.assentos} total={row.eleitos} onGo={onGo} />
                </Scene>
              )}
              <Scene title="Gastar mais aumenta a chance de vitória ou dá para vencer com pouco dinheiro?">
                <SpendingQueues key={query} bands={data.faixas} row={row} />
              </Scene>
            </>
          )}
          {!national && territories?.length >= 2 && (
            <Scene
              title={
                municipal
                  ? 'De uma cidade para outra, onde a corrida por uma cadeira pesa mais no bolso?'
                  : 'De um estado para outro, onde a disputa por cadeira sai mais cara?'
              }
            >
              <CityDuel
                key={query}
                cities={territories}
                municipality={municipal ? municipio : uf}
                statewide={!municipal}
              />
            </Scene>
          )}
        </>
      )}
    </>
  );
}
