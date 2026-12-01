import { int, money, pct, receiptOf } from './costStory.js';
import { useInView } from './useInView.js';

function Line({ i, label, value, strong, ghost }) {
  return (
    <div className={'cs-line' + (strong ? ' is-total' : '') + (ghost ? ' is-ghost' : '')} style={{ '--i': i }}>
      <dt>{label}</dt>
      <i aria-hidden="true" />
      <dd>{value}</dd>
    </div>
  );
}

export default function Receipt({ row, factor, real, subject, ufLabel }) {
  const [ref, seen] = useInView();
  const r = receiptOf(row, factor, real);
  if (!r) return <p className="cs-empty">Sem despesas conhecidas e eleitos suficientes para montar o cupom.</p>;
  const missing = r.candidaturas - r.comValor;
  return (
    <div className="cs-r-wrap">
    <div ref={ref} className={'cs-receipt' + (seen ? ' is-in' : '')} role="group" aria-label="Cupom da cadeira">
      <p className="cs-r-head">ARQUIVO DA DEMOCRACIA · CUPOM DA CADEIRA</p>
      <p className="cs-r-meta">
        Eleição {r.ano} · {subject} · {ufLabel}
      </p>
      <dl>
        <Line i={0} label="Eleitos registrados" value={int(r.eleitos)} />
        <Line i={1} label="Gasto do eleito, por cadeira" value={money(r.eleito)} />
        <Line i={2} label="Gasto de quem perdeu, rateado" value={money(r.derrotados)} />
        <Line i={3} strong label="TOTAL POR CADEIRA" value={money(r.total)} />
        <Line i={4} label="Candidaturas com despesa conhecida" value={`${int(r.comValor)} de ${int(r.candidaturas)} (${pct(r.cobertura)})`} />
        <Line i={5} ghost label="Despesas não encontradas (não entram na conta)" value={int(missing)} />
        {r.mediana != null && <Line i={6} label="O eleito do meio gastou" value={money(r.mediana)} />}
      </dl>
      <p className="cs-r-foot">
        {r.real ? 'Reais de 2024 (IPCA, dezembro a dezembro).' : 'Reais nominais, sem correção.'} Eleito registrado não
        comprova mandato exercido.
      </p>
    </div>
    {r.eleito != null && (
      <aside className={'cs-r-aside' + (seen ? ' is-in' : '')}>
        <b>{money(r.total)}</b>
        <span>por cadeira, em {r.ano}.</span>
        <p>
          Só contando o gasto do eleito, a cadeira custaria {money(r.eleito)}. Os outros {money(r.derrotados)} são a conta de quem não ganhou.
        </p>
      </aside>
    )}
    </div>
  );
}
