import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { fmt } from './schoolInsights.js';

export default function SchoolSize({ data, reduced }) {
  const portes = (data.portes || []).filter((p) => p.x != null && p.y != null);
  if (portes.length < 2) return null;
  const rows = portes.map((p) => ({
    porte: p.nome,
    eleitores: p.x,
    candidatos: p.poucos_candidatos ? null : p.y,
    diferenca: p.diferenca,
    municipios: p.municipios,
    n: p.candidatos,
    poucos: p.poucos_candidatos,
  }));
  const valid = portes.filter((p) => p.diferenca != null);
  const first = valid[0];
  const last = valid[valid.length - 1];
  return (
    <section className="vj-block" id="sj-porte">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">CIDADE PEQUENA OU GRANDE</span>
          <h3>O fosso muda com o tamanho da cidade?</h3>
        </div>
        <small className="vj-hint">Porte pela população mais recente do município</small>
      </header>
      <div className="vj-two-col-wide">
        <div className="vj-wall-board wj-board">
          <p className="vj-box-title">Parcela com superior completo, por porte do município</p>
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={rows} margin={{ left: 0, right: 12, top: 8, bottom: 8 }}>
              <CartesianGrid vertical={false} stroke="rgba(23,43,42,.14)" strokeDasharray="3 4" />
              <XAxis dataKey="porte" tick={{ fontSize: 12, fill: '#586967' }} />
              <YAxis unit="%" tick={{ fontSize: 11, fill: '#586967' }} />
              <Tooltip
                cursor={{ fill: 'rgba(23,43,42,.06)' }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload;
                  return active && row ? (
                    <div className="research-tooltip">
                      <strong>{row.porte}</strong>
                      <p>Eleitores com diploma: {fmt(row.eleitores)}%</p>
                      <p>
                        Candidatos com diploma:{' '}
                        {row.poucos ? 'poucos candidatos para comparar' : fmt(row.candidatos) + '%'}
                      </p>
                      <p>
                        {fmt(row.municipios, 0)} municípios · {fmt(row.n, 0)} candidatos
                      </p>
                    </div>
                  ) : null;
                }}
              />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="eleitores" name="Eleitores" fill="#c9bda3" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
              <Bar dataKey="candidatos" name="Candidatos" fill="#174a8b" radius={[4, 4, 0, 0]} isAnimationActive={!reduced} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <aside className="vj-side-card" aria-label="O que os dados revelam sobre o porte">
          <span className="vj-kicker">O que os dados revelam</span>
          <h4 className="wj-side-title">
            {first && last && first !== last ? (
              <>
                De <em>{fmt(first.diferenca, 0)}</em> a <em>{fmt(last.diferenca, 0)}</em> pontos de diferença
              </>
            ) : (
              'Diferença por porte'
            )}
          </h4>
          <ul className="sj-list">
            {portes.map((p) => (
              <li key={p.porte}>
                <strong>{p.nome}</strong>
                <span>
                  {p.diferenca == null ? 'poucos candidatos' : `+${fmt(p.diferenca)} pontos`} ·{' '}
                  {fmt(p.municipios, 0)} municípios · {fmt(p.candidatos, 0)} candidatos
                </span>
              </li>
            ))}
          </ul>
          <p className="vj-hint">
            A diferença é a parcela de candidatos com diploma menos a de eleitores, em pontos.
            Faixas com menos de 30 candidatos não são comparadas.
          </p>
        </aside>
      </div>
    </section>
  );
}
