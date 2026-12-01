import { fmt } from './wealthInsights.js';

export default function WealthRigor({ ins, data }) {
  const { zeroCheck, coverage } = ins;
  return (
    <section className="vj-block" id="wj-rigor">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">ANTES DE CONCLUIR</span>
          <h3>O que esses números não dizem</h3>
        </div>
      </header>
      <div className="wj-sticker-grid">
        <article className="vj-sticker-sheet">
          <p className="vj-box-title">Associação, não causa</p>
          <p>
            Patrimônio anda junto com partido, experiência e estrutura de campanha. Os dados não
            separam esses fatores nem mostram se a declaração de bens reflete a renda real.
          </p>
        </article>
        {ins.total < 200 && (
          <article className="vj-sticker-sheet">
            <p className="vj-box-title">Recorte pequeno</p>
            <p className="wj-sticker-big">{fmt(ins.total, 0)} candidaturas</p>
            <p>
              Poucas candidaturas com patrimônio conhecido: as faixas têm pouca gente e a taxa de
              cada uma oscila muito. Leia como ilustração, não como padrão.
            </p>
          </article>
        )}
        {zeroCheck && (
          <article className="vj-sticker-sheet">
            <p className="vj-box-title">Grupo de patrimônio zero</p>
            <p className="wj-sticker-big">{fmt(zeroCheck.row.candidaturas, 0)} candidaturas</p>
            <p>
              {fmt(zeroCheck.row.eleitos, 0)} eleitos.
              {zeroCheck.referenceInside
                ? ' A taxa do grupo mais pobre cai dentro da margem de incerteza deste grupo: pequeno demais para concluir.'
                : ' Por ser pequeno, leia com cautela.'}
            </p>
          </article>
        )}
        {coverage.semPatrimonio > 0 && (
          <article className="vj-sticker-sheet">
            <p className="vj-box-title">Sem patrimônio conhecido</p>
            <p className="wj-sticker-big">{fmt(coverage.semPatrimonio, 0)} candidaturas</p>
            <p>
              De {fmt(coverage.candidaturas, 0)} no recorte, ficam fora da conta. Elas não viram
              zero.
            </p>
          </article>
        )}
      </div>
      {(data?.method || data?.limitations?.length) && (
        <details className="vj-footer wj-method">
          <summary>Como o Arquivo calculou</summary>
          {data.method && <p>{data.method}</p>}
          {(data.limitations || []).map((text) => (
            <p key={text}>{text}</p>
          ))}
        </details>
      )}
    </section>
  );
}
