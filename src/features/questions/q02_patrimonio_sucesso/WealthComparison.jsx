import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { wealthQuery } from './useWealthRates.js';
import { wealthInsights, rate, fmt } from './wealthInsights.js';

const UFS = ['CE', 'MA', 'MS', 'RJ', 'RN', 'RS'];
const AXES = {
  ano: { label: 'Ano', options: ['2024', '2020'], note: 'Se o padrão se repete, a mensagem ganha força.' },
  cargo: {
    label: 'Cargo',
    options: ['VEREADOR', 'PREFEITO'],
    note: 'Em cargos majoritários o efeito pode ser maior ou menor.',
  },
  uf: { label: 'UF', options: UFS, note: 'O agregado de seis UFs pode esconder diferenças.' },
};

const sideLabel = (axis, value, scope) => (value ? value : scope[axis] || 'Seis UFs');

function useSide(scope) {
  const [state, setState] = useState({ status: 'loading' });
  const query = wealthQuery(scope);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    request('/pesquisa/2?' + query, { signal: controller.signal, timeout: 90000 })
      .then((data) => {
        const insights = wealthInsights(data);
        if (!controller.signal.aborted)
          setState(insights ? { status: 'ready', insights } : { status: 'empty' });
      })
      .catch(() => !controller.signal.aborted && setState({ status: 'error' }));
    return () => controller.abort();
  }, [query]);
  return state;
}

function Side({ title, state }) {
  const ins = state.insights;
  return (
    <div className="q2-compare-side">
      <h4>{title}</h4>
      {state.status === 'loading' && <p role="status">Carregando…</p>}
      {state.status === 'empty' && <p role="status">Sem dados suficientes neste recorte.</p>}
      {state.status === 'error' && <p role="status">Não foi possível carregar este recorte.</p>}
      {ins && (
        <dl>
          <div>
            <dt>Mais pobre</dt>
            <dd>{fmt(rate(ins.poorest))}%</dd>
          </div>
          <div>
            <dt>Mais rico</dt>
            <dd>{fmt(rate(ins.richest))}%</dd>
          </div>
          <div>
            <dt>Diferença de chance</dt>
            <dd>{ins.risk ? fmt(ins.risk.ratio) + '×' : 'Não informado'}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

export default function WealthComparison({ scope }) {
  const [axis, setAxis] = useState('ano');
  const options = AXES[axis].options.filter((o) => o !== (scope[axis] || ''));
  const [other, setOther] = useState('');
  const against = options.includes(other) ? other : options[0];
  const a = useSide(scope);
  const b = useSide({ ...scope, [axis]: against });
  const ratioA = a.insights?.risk?.ratio;
  const ratioB = b.insights?.risk?.ratio;
  return (
    <section className="q2-section" aria-labelledby="q2-b">
      <span className="q2-kicker">Comparar / Investigação B</span>
      <h2 id="q2-b">O padrão se repete?</h2>
      <p className="q2-guide">{AXES[axis].note}</p>
      <div className="q2-compare-controls">
        <label>
          Comparar por
          <select value={axis} onChange={(e) => setAxis(e.target.value)}>
            {Object.entries(AXES).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Contra
          <select value={against} onChange={(e) => setOther(e.target.value)}>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="q2-compare">
        <Side title={sideLabel(axis, scope[axis], scope)} state={a} />
        <Side title={against} state={b} />
      </div>
      {ratioA && ratioB && (
        <p className="q2-guide" role="status">
          {ratioA > 1 === ratioB > 1 ? 'Nos dois recortes' : 'Os recortes divergem:'} o grupo mais
          rico tem {fmt(ratioA)}× e {fmt(ratioB)}× a chance do mais pobre.
        </p>
      )}
      <small>
        Anos 2018–2022 e 2020 seguem em validação; recorte sem dados aparece como indisponível.
        Comparação descritiva, sem efeito causal.
      </small>
    </section>
  );
}
