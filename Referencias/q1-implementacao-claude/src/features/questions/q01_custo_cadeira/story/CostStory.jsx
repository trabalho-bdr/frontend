import { useEffect, useMemo, useState } from 'react';
import { request } from '../../../../data/client.js';
import { TRACKS, factorFor } from './costStory.js';
import Receipt from './Receipt.jsx';
import HundredDots from './HundredDots.jsx';
import PriceTags from './PriceTags.jsx';
import TrimSlider from './TrimSlider.jsx';
import Hemicycle from './Hemicycle.jsx';
import SpendingQueues from './SpendingQueues.jsx';
import CityDuel from './CityDuel.jsx';
import './cost-story.css';

const UFS = ['', 'CE', 'MA', 'MS', 'RJ', 'RN', 'RS'];

function useApi(path) {
  const [state, setState] = useState({ status: path ? 'loading' : 'idle' });
  useEffect(() => {
    if (!path) return setState({ status: 'idle' });
    const ac = new AbortController();
    setState({ status: 'loading' });
    request(path, { signal: ac.signal, timeout: 60000 })
      .then((data) => !ac.signal.aborted && setState({ status: 'ok', data }))
      .catch(() => !ac.signal.aborted && setState({ status: 'error' }));
    return () => ac.abort();
  }, [path]);
  return state;
}

const wait = { loading: 'Carregando…', error: 'A consulta não respondeu. Nenhuma conclusão foi preenchida.', idle: '' };

function Scene({ title, lede, children }) {
  return (
    <section className="cs-scene">
      <h2>{title}</h2>
      {lede && <p className="cs-lede">{lede}</p>}
      {children}
    </section>
  );
}

function Await({ state, children }) {
  return state.status === 'ok' ? children(state.data) : <p className="cs-empty">{wait[state.status]}</p>;
}

export default function CostStory() {
  const [trackId, setTrackId] = useState('cidade');
  const [uf, setUf] = useState('');
  const [picked, setPicked] = useState(null);
  const [real, setReal] = useState(true);
  const track = TRACKS.find((t) => t.id === trackId);
  const cargo = encodeURIComponent(track.cargo);

  const series = useApi(`/pesquisa/1?ano=${track.years[0]}&cargo=${cargo}&uf=${uf}`);
  const rows = useMemo(() => (series.data?.rows || []).filter((r) => track.years.includes(r.ano)), [series.data, track]);
  const latest = [...rows].sort((a, b) => b.ano - a.ano)[0]?.ano ?? null;
  const year = picked && track.years.includes(picked) ? picked : latest;
  const row = rows.find((r) => r.ano === year) || null;
  const inflation = series.data?.inflation;
  const factor = factorFor(inflation, year);

  const q = row ? `ano=${year}&cargo=${cargo}&uf=${uf}` : null;
  const bands = useApi(q && `/exposicao/gastos?${q}`);
  const eleitos = useApi(q && `/questao1/eleitos?${q}&limit=72`);
  const dist = useApi(q && `/pesquisa/1/distribuicao?${q}`);
  const rateio = row && row.eleitos && Number.isFinite(row.total) && Number.isFinite(row.gasto_eleitos) ? (row.total - row.gasto_eleitos) / row.eleitos : null;
  const k = real && factor ? factor : 1;

  return (
    <div className="cs">
      <div className="cs-controls" role="group" aria-label="Recorte da história">
        <div className="cs-seg">
          {TRACKS.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === trackId} onClick={() => (setTrackId(t.id), setPicked(null))}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="cs-seg" aria-label="Ano">
          {track.years.map((y) => (
            <button key={y} type="button" aria-pressed={y === year} onClick={() => setPicked(y)} disabled={series.status === 'ok' && !rows.some((r) => r.ano === y)}>
              {y}
            </button>
          ))}
        </div>
        <label>
          Estado{' '}
          <select value={uf} onChange={(e) => setUf(e.target.value)}>
            {UFS.map((u) => (
              <option key={u} value={u}>
                {u || 'Seis UFs'}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="cs-toggle" aria-pressed={real} onClick={() => setReal(!real)} disabled={!factor}>
          {real && factor ? 'Em reais de 2024' : 'Valores nominais'}
        </button>
      </div>

      {track.years.includes(2026) && (
        <p className="cs-note">2026 ainda não está no acervo: a eleição aparece como “ainda não apurada” em vez de receber um número.</p>
      )}

      {series.status !== 'ok' ? (
        <p className="cs-empty" aria-live="polite">{wait[series.status]}</p>
      ) : (
        <>
          <Scene title="Quanto custa uma cadeira?" lede="O preço inclui o dinheiro de quem perdeu: é a conta da disputa inteira dividida pelos eleitos.">
            {row ? <Receipt row={row} factor={factor} real={real} subject={track.subject} ufLabel={uf || 'seis UFs do acervo'} /> : <p className="cs-empty">Esta eleição ainda não está apurada no acervo.</p>}
          </Scene>
          <Scene title="De cada R$ 100 da disputa" lede="Quem se elegeu gastou uma parte. O resto veio de quem ficou pelo caminho.">
            <HundredDots row={row} />
          </Scene>
          <Scene title="O preço no tempo, em reais de hoje" lede="A etiqueta riscada é o valor da época; a destacada, o valor corrigido pela inflação.">
            <PriceTags track={track} rows={rows} inflation={inflation} />
          </Scene>
          <Scene title="Média ou cadeira típica?" lede="Poucas campanhas muito caras puxam a média para cima. Retire as mais caras e veja a média descer.">
            <Await state={dist}>{(d) => <TrimSlider dist={d} factor={k} />}</Await>
          </Scene>
          <Scene title="As cadeiras, uma a uma" lede="Cada círculo é um eleito. Onde falta informação, o assento aparece listrado.">
            <Await state={eleitos}>{(d) => <Hemicycle eleitos={d.rows || []} rateio={rateio == null ? null : rateio * k} factor={k} totalEleitos={row?.eleitos} />}</Await>
          </Scene>
          <Scene title="Gastar mais e se eleger" lede="Quatro filas de candidaturas, da faixa de menor gasto à de maior. Cada figura é 1 de cada 100 da fila.">
            <Await state={bands}>{(d) => <SpendingQueues bands={d.rows} />}</Await>
          </Scene>
          {trackId === 'cidade' && row && (
            <Scene title="Duelo de cidades" lede="Escolha duas cidades e veja para onde o nó do cabo de guerra puxa.">
              <CityDuel ano={year} uf={uf} />
            </Scene>
          )}
          <details className="cs-method">
            <summary>Como foi calculado</summary>
            <p>{series.data?.method}</p>
            <ul>{(series.data?.limitations || []).map((l) => <li key={l}>{l}</li>)}</ul>
          </details>
        </>
      )}
    </div>
  );
}
