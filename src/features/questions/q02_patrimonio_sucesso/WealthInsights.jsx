
import { oneIn, buildTalk, fmt } from './wealthInsights.js';

export default function WealthInsights({ ins }) {
  const { risk, poorest, richest, medians, notElected, gain } = ins;
  if (!risk) return null;
  const talk = buildTalk(ins);
  return (
    <aside className="q2-discovery" aria-label="O que os dados revelam">
      <h3>O que os dados revelam</h3>
      <ul>
        <li>
          O grupo mais rico se elege <strong>{fmt(risk.ratio)} vezes mais</strong> (
          {fmt(risk.percentMore, 0)}% a mais), com intervalo de {fmt(risk.low)} a {fmt(risk.high)}:
          1 em cada {oneIn(poorest)} no mais pobre contra 1 em cada {oneIn(richest)} no mais rico.
        </li>
        {medians && (
          <li>
            O patrimônio mediano é cerca de {fmt(medians, 0)} vezes maior, mas a chance sobe só{' '}
            {fmt(risk.ratio)} vez: a escala da riqueza é enorme e o efeito na chance é modesto.
          </li>
        )}
        <li>
          Mesmo no topo, {fmt(notElected.richest, 0)}% das candidaturas não se elegem (
          {fmt(notElected.poorest, 0)}% no grupo mais pobre). A riqueza ajuda, mas não garante a
          vaga.
        </li>
        {gain && gain.firstShare != null && (
          <li>
            {fmt(gain.firstShare, 0)}% do ganho total já aparece até o meio da escala: do 1º ao 5º
            decil a taxa sobe {fmt(gain.first)} pontos ({fmt(gain.perFirst)} por decil); do 5º ao 10º,{' '}
            {fmt(gain.second)} ({fmt(gain.perSecond)} por decil).
          </li>
        )}
      </ul>
      {talk && (
        <details className="q2-talk">
          <summary>Fala sugerida (cerca de 75 segundos)</summary>
          <p>{talk}</p>
        </details>
      )}
    </aside>
  );
}
