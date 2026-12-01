import { useEffect, useMemo, useState } from 'react';
import { request } from '../../../../data/client.js';
import { int, money } from './costStory.js';

const FEW = 15; // abaixo disso o valor oscila muito

export default function CityDuel({ ano, uf }) {
  const [rows, setRows] = useState({ status: 'loading' });
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  useEffect(() => {
    const ac = new AbortController();
    setRows({ status: 'loading' });
    const q = new URLSearchParams({ ano: String(ano), cargo: 'VEREADOR', uf });
    request('/pesquisa/1/municipios?' + q, { signal: ac.signal, timeout: 60000 })
      .then((d) => {
        if (ac.signal.aborted) return;
        const list = (d.rows || []).filter((r) => r.eleitos > 0 && Number.isFinite(r.gasto_por_eleito)).sort((x, y) => y.eleitos - x.eleitos);
        setRows({ status: 'ok', list });
        setA(list[0]?.id ?? '');
        setB(list[Math.floor(list.length / 2)]?.id ?? '');
      })
      .catch(() => !ac.signal.aborted && setRows({ status: 'error' }));
    return () => ac.abort();
  }, [ano, uf]);

  const list = rows.list || [];
  const A = useMemo(() => list.find((r) => r.id === a), [list, a]);
  const B = useMemo(() => list.find((r) => r.id === b), [list, b]);
  if (rows.status !== 'ok')
    return <p className="cs-empty">{rows.status === 'loading' ? 'Carregando cidades…' : 'A consulta de cidades não respondeu.'}</p>;
  if (list.length < 2) return <p className="cs-empty">Cidades insuficientes neste recorte.</p>;
  const knot = A && B ? B.gasto_por_eleito / (A.gasto_por_eleito + B.gasto_por_eleito) : 0.5;
  const options = list.map((r) => (
    <option key={r.id} value={r.id}>
      {r.nome} ({r.uf})
    </option>
  ));
  return (
    <div className="cs-duel">
      <div className="cs-duel-pick">
        <label>
          Cidade A <select value={a} onChange={(e) => setA(e.target.value)}>{options}</select>
        </label>
        <label>
          Cidade B <select value={b} onChange={(e) => setB(e.target.value)}>{options}</select>
        </label>
      </div>
      {A && B && (
        <>
          <div className="cs-rope" role="img" aria-label={`Cabo de guerra: ${A.nome} ${money(A.gasto_por_eleito)} contra ${B.nome} ${money(B.gasto_por_eleito)} por cadeira`}>
            <span className="cs-flag">{A.nome}</span>
            <div className="cs-rope-line">
              <i style={{ left: `${(knot * 100).toFixed(1)}%` }} />
            </div>
            <span className="cs-flag">{B.nome}</span>
          </div>
          <p className="cs-duel-read">
            O nó vai para o lado mais caro. {A.nome}: {money(A.gasto_por_eleito)} por cadeira ({int(A.eleitos)} eleitos). {B.nome}: {money(B.gasto_por_eleito)} ({int(B.eleitos)} eleitos).
          </p>
          {(A.eleitos < FEW || B.eleitos < FEW) && (
            <p className="cs-warn">Poucas cadeiras: com menos de {FEW} eleitos, o valor muda muito com uma única campanha.</p>
          )}
        </>
      )}
    </div>
  );
}
