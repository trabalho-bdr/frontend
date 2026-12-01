export const normalizePlace = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
export function placeOptions(states, municipios, query, cargo) {
  const q = normalizePlace(query).trim();
  const general = {
    key: 'all',
    label: 'Seis estados disponíveis',
    type: 'Visão geral',
    uf: '',
    municipio: '',
    municipioNome: '',
  };
  const stateRows = states
    .filter((s) => normalizePlace(s.nome + ' ' + s.uf).includes(q))
    .map((s) => ({
      key: 'uf-' + s.uf,
      label: s.nome,
      type: 'Estado / ' + s.uf,
      uf: s.uf,
      municipio: '',
      municipioNome: '',
    }));
  const cities =
    cargo === 'VEREADOR'
      ? [
          ...new Map(
            municipios
              .filter(
                (m) =>
                  states.some((s) => s.uf === m.uf) &&
                  normalizePlace(m.nome + ' ' + m.uf).includes(q),
              )
              .map((m) => [String(m.id), m]),
          ).values(),
        ].map((m) => ({
          key: 'municipio-' + m.id,
          label: m.nome,
          type: 'Município / ' + m.uf,
          uf: m.uf,
          municipio: String(m.id),
          municipioNome: m.nome,
        }))
      : [];
  return [
    ...(!q || normalizePlace(general.label).includes(q) ? [general] : []),
    ...stateRows,
    ...cities.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.uf.localeCompare(b.uf)),
  ];
}
