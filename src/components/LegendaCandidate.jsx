import Portrait from '../catalog/Portrait.jsx';

export default function LegendaCandidate({ candidate, year, children }) {
  const reference =
    candidate.foto_url && candidate.foto_ano && Number(candidate.foto_ano) !== Number(year);
  return (
    <div className="vl-candidate">
      <div className="vl-candidate-photo">
        <Portrait name={candidate.nome} url={candidate.foto_url} photoYear={candidate.foto_ano} />
        {!candidate.foto_url && <small>Sem foto</small>}
        {reference && <small>Foto de referência / {candidate.foto_ano}</small>}
      </div>
      <div className="vl-candidate-text">
        <strong>{candidate.nome}</strong>
        {children}
      </div>
    </div>
  );
}
