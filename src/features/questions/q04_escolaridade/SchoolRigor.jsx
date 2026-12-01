import { fmt } from './schoolInsights.js';

export default function SchoolRigor({ data, ins }) {
  const { resumo } = data;
  const { analfabetos } = ins;
  return (
    <section className="vj-block" id="sj-rigor">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">ANTES DE CONCLUIR</span>
          <h3>O que esses números não dizem</h3>
        </div>
      </header>
      <div className="wj-sticker-grid">
        <article className="vj-sticker-sheet">
          <p className="vj-box-title">O descompasso não tem causa aqui</p>
          <p>
            A lista de candidatos é diferente do eleitorado, mas os dados não mostram por quê:
            pode ser a escolha dos partidos, a autosseleção de quem se candidata, recursos de
            campanha ou idade. Não chamamos de barreira.
          </p>
        </article>
        <article className="vj-sticker-sheet">
          <p className="vj-box-title">Analfabetos não podem ser candidatos</p>
          <p className="wj-sticker-big">
            {fmt(analfabetos.eleitores, 0)} eleitores, {fmt(analfabetos.candidatos, 0)} candidatos
          </p>
          <p>
            A Constituição (art. 14, § 4º) torna os analfabetos inelegíveis. Por isso a ausência
            deles na lista não mostra preconceito dos partidos, e um eventual candidato assim
            cadastrado é provável erro de registro.
          </p>
        </article>
        <article className="vj-sticker-sheet">
          <p className="vj-box-title">Vale só para estes municípios</p>
          <p className="wj-sticker-big">{fmt(resumo.municipios_na_base, 0)} municípios</p>
          <p>
            O perfil do eleitorado cobre parte dos municípios do país. A comparação usa só os
            candidatos desses municípios ({fmt(resumo.candidatos_conhecidos, 0)} candidaturas) e
            não representa o Brasil inteiro.
          </p>
        </article>
        <article className="vj-sticker-sheet">
          <p className="vj-box-title">Quem fica fora dos percentuais</p>
          <p className="wj-sticker-big">{fmt(resumo.eleitores_excluidos, 0)} eleitores</p>
          <p>
            No cadastro do TSE, a escolaridade deles consta como "não informada" e não dá para
            encaixá-los em nenhum grau; por isso as parcelas são calculadas só entre quem tem
            escolaridade conhecida. Entre os candidatos, {fmt(resumo.candidatos_excluidos, 0)} ficam de
            fora pelo mesmo motivo. E o eleitorado não é a população: não inclui quem não tem título.
          </p>
        </article>
      </div>
      <details className="vj-footer wj-method">
        <summary>Como o Arquivo calculou</summary>
        <p>{data.method}</p>
        {(data.limitations || []).map((text) => (
          <p key={text}>{text}</p>
        ))}
      </details>
    </section>
  );
}
