import { oneIn, fmt } from './wealthInsights.js';

export default function WealthInsights({ ins }) {
  const { risk, poorest, richest, medians, notElected, gain } = ins;
  if (!risk) return null;
  return (
    <aside className="vj-side-card" aria-label="O que os dados revelam">
      <span className="vj-kicker">O que os dados revelam</span>
      <h4 className="wj-side-title">
        O mais rico se elege <em>{fmt(risk.ratio)} vezes mais</em>
      </h4>
      <p className="vj-hint">
        {fmt(risk.percentMore, 0)}% a mais · intervalo de {fmt(risk.low)}× a {fmt(risk.high)}× · 1
        em cada {oneIn(poorest)} contra 1 em cada {oneIn(richest)}.
      </p>
      <dl className="wj-stats">
        {medians && (
          <div>
            <dt>Patrimônio</dt>
            <dd>{fmt(medians, 0)}×</dd>
            <small>maior, para uma chance só {fmt(risk.ratio)}× maior</small>
          </div>
        )}
        <div>
          <dt>No topo</dt>
          <dd>{fmt(notElected.richest, 0)}%</dd>
          <small>não se elegem ({fmt(notElected.poorest, 0)}% entre os mais pobres)</small>
        </div>
      </dl>
      {gain && gain.firstShare != null && (
        <div className="wj-gain">
          <p className="vj-box-title">Onde a chance mais cresce</p>
          <div
            className="wj-gain-bar"
            role="img"
            aria-label={`${fmt(gain.firstShare, 0)}% do ganho até o meio da escala`}
          >
            <span style={{ width: gain.firstShare + '%' }}>{fmt(gain.firstShare, 0)}%</span>
            <span className="is-rest">{fmt(100 - gain.firstShare, 0)}%</span>
          </div>
          <small className="vj-hint">
            Do 1º ao 5º decil a taxa sobe {fmt(gain.first)} pontos ({fmt(gain.perFirst)} por decil);
            do 5º ao 10º, {fmt(gain.second)} ({fmt(gain.perSecond)} por decil).
          </small>
        </div>
      )}
    </aside>
  );
}
