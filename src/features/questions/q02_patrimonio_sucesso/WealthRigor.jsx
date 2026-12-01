import { fmt } from './wealthInsights.js';


export default function WealthRigor({ ins, data }) {
  const { zeroCheck, coverage } = ins;
  return (
    <div className="q2-rigor">
      <h3>Antes de concluir</h3>
      <ul>
        <li>
          <strong>Associação, não causa.</strong> Patrimônio anda junto com partido, experiência e
          estrutura de campanha; os dados não separam esses fatores nem mostram se a declaração de
          bens reflete a renda real.
        </li>
        {zeroCheck && (
          <li>
            <strong>Grupo de patrimônio zero.</strong> Tem {fmt(zeroCheck.row.candidaturas)}{' '}
            candidaturas ({fmt(zeroCheck.row.eleitos)} eleitos, {fmt(zeroCheck.row.valor)}%; IC 95%
            de {fmt(zeroCheck.low)}% a {fmt(zeroCheck.high)}%).
            {zeroCheck.referenceInside
              ? ' A taxa do grupo mais pobre está dentro desse intervalo: é pequeno demais para concluir que quem declara zero se elege mais.'
              : ' Por ser pequeno, leia com cautela.'}
          </li>
        )}
        {coverage.semPatrimonio > 0 && (
          <li>
            <strong>Sem patrimônio conhecido.</strong> {fmt(coverage.semPatrimonio)} de{' '}
            {fmt(coverage.candidaturas)} candidaturas do recorte não têm patrimônio declarado
            conhecido e ficam fora; elas não viram zero.
          </li>
        )}
      </ul>
      {(data?.method || data?.limitations?.length) && (
        <details>
          <summary>Como o Arquivo calculou</summary>
          {data.method && <p>{data.method}</p>}
          {(data.limitations || []).map((text) => (
            <p key={text}>{text}</p>
          ))}
        </details>
      )}
    </div>
  );
}
