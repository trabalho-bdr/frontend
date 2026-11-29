import { useEffect, useState } from 'react';
import { useScope } from '../data/investigationContext.js';
import { request } from '../data/client.js';
import { ALL_OFFICES, OFFICES_BY_YEAR, isMunicipalOffice } from '../components/exhibition/publicityScope.js';
import './question-nine.css';

const tabs = [
  ['panorama', 'Panorama', 'Leitura geral dos investimentos em publicidade.'],
  ['evolucao', 'Evolução', 'Comparação entre eleições compatíveis.'],
  ['estrategias', 'Estratégias', 'Categorias e descrições das despesas declaradas.'],
  ['territorio', 'Território', 'Recortes estaduais e municipais.'],
  ['candidaturas', 'Candidaturas', 'Investigações por candidatura.'],
];
const activeTab = () => {
  const value = new URLSearchParams(location.hash.slice(1)).get('q9_tab');
  return tabs.some(([id]) => id === value) ? value : 'panorama';
};

export default function QuestionNineShell({ onGo }) {
  const [tab, setTab] = useState(activeTab);
  const [scope, setScope] = useScope({ ano: 2024, cargo: 'VEREADOR', uf: '', municipioId: '', partido: '' });
  const [towns, setTowns] = useState([]);
  useEffect(() => {
    const sync = () => setTab(activeTab());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get('q9_tab') === 'adesivaria') {
      params.set('q9_tab', 'panorama');
      history.replaceState(null, '', '#' + params.toString());
      setTab('panorama');
    }
  }, []);
  useEffect(() => {
    if (!scope.uf || !isMunicipalOffice(scope.cargo)) return setTowns([]);
    const controller = new AbortController();
    request('/municipios?uf=' + encodeURIComponent(scope.uf), { signal: controller.signal })
      .then((value) => setTowns(Array.isArray(value) ? value : value?.municipios || []))
      .catch(() => { if (!controller.signal.aborted) setTowns([]); });
    return () => controller.abort();
  }, [scope.uf, scope.cargo]);
  const selected = tabs.find(([id]) => id === tab) || tabs[0];
  const change = (patch) => setScope((current) => ({ ...current, ...patch }));
  const choose = (id) => {
    const params = new URLSearchParams(location.hash.slice(1));
    params.set('q9_tab', id);
    location.hash = params.toString();
    setTab(id);
  };
  return <div className="q9-shell">
    <header className="q9-shell-head"><span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 09</span>
      <h1>Publicidade eleitoral</h1>
      <p>Em quais tipos de publicidade e propaganda eleitoral os candidatos concentram seus gastos de campanha?</p>
    </header>
    <nav className="q9-shell-tabs" aria-label="Seções da Questão 9">
      {tabs.map(([id, label]) => <a key={id} href={'#' + new URLSearchParams([...new URLSearchParams(location.hash.slice(1))].filter(([key]) => key !== 'q9_tab').concat([['q9_tab', id]])).toString()} aria-current={tab === id ? 'page' : undefined} onClick={() => choose(id)}>{label}</a>)}
    </nav>
    <section className="q9-shell-filters" aria-label="Recorte da investigação">
      <h2>Recorte do acervo</h2>
      <div>
        <label>Ano eleitoral<select value={scope.ano} onChange={(e) => { const ano = Number(e.target.value); change({ ano, cargo: (OFFICES_BY_YEAR[ano] || []).includes(scope.cargo) ? scope.cargo : OFFICES_BY_YEAR[ano][0], municipioId: '' }); }}>{[2024, 2022, 2020, 2018].map((ano) => <option key={ano}>{ano}</option>)}</select></label>
        <label>Cargo<select value={scope.cargo} onChange={(e) => change({ cargo: e.target.value, municipioId: '' })}>{ALL_OFFICES.filter((item) => (OFFICES_BY_YEAR[scope.ano] || []).includes(item.value)).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label>UF<select value={scope.uf || ''} onChange={(e) => change({ uf: e.target.value, municipioId: '' })}><option value="">Seis UFs</option>{['CE','MA','MS','RJ','RN','RS'].map((uf) => <option key={uf}>{uf}</option>)}</select></label>
        {isMunicipalOffice(scope.cargo) && scope.uf && <label>Município<select value={scope.municipioId || ''} onChange={(e) => change({ municipioId: e.target.value, municipioNome: towns.find((town) => String(town.id) === e.target.value)?.nome || '' })}><option value="">Todos os municípios</option>{towns.map((town) => <option key={town.id} value={town.id}>{town.nome}</option>)}</select></label>}
        <label>Partido<input value={scope.partido || ''} onChange={(e) => change({ partido: e.target.value.toUpperCase() })} placeholder="Sigla (opcional)" /></label>
      </div>
      <p>Os filtros ficam registrados no endereço. Cada análise futura indicará quais campos aceita.</p>
    </section>
    <section className="q9-shell-content" aria-labelledby="q9-section-title">
      <span>09 / {String(tabs.findIndex(([id]) => id === tab) + 1).padStart(2, '0')}</span>
      <h2 id="q9-section-title">{selected[1]}</h2><p>{selected[2]}</p>
      <p className="q9-shell-pending">Visualização em reconstrução. Nenhuma conclusão é exibida sem consulta e validação dos dados deste recorte.</p>
      {tab === 'candidaturas' && <button onClick={() => onGo('candidatos', '', '', { ano: scope.ano, cargo: scope.cargo, uf: scope.uf, municipioId: scope.municipioId, partido: scope.partido })}>Abrir catálogo de candidaturas →</button>}
    </section>
  </div>;
}
