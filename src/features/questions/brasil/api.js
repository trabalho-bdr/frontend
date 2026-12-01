import { request } from '../../../data/client.js';

// Base nacional local (server/local_brasil). Consultas pesadas recebem prazo maior.
const query = (path, params = {}) => {
  const search = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== '' && value != null),
  );
  return path + (search.size ? '?' + search : '');
};

export const loadOptions = (_, options) => request('/brasil/opcoes', options);
export const loadTowns = (uf, options) => request(query('/brasil/municipios', { uf }), options);
export const loadOrientation = (key, options) => request(key, { ...options, timeout: 30000 });
export const loadFinancing = (key, options) => request(key, { ...options, timeout: 30000 });

export const orientationKey = (scope) => query('/brasil/orientacao', scope);
export const biasMapKey = ({ cargo, ano, porte }) =>
  query('/brasil/orientacao/mapa', { cargo, ano, porte });
export const sizeBiasKey = ({ cargo, regiao, uf }) =>
  query('/brasil/orientacao/porte', { cargo, regiao, uf });

// Malhas do IBGE (municípios e UFs), carregadas uma vez por sessão.
let meshes;
export function loadMeshes() {
  meshes ||= Promise.all(
    ['/maps/br-municipios.topo.json', '/geo/br_ufs.json'].map((url) =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error('Malha indisponível');
        return r.json();
      }),
    ),
  ).catch((error) => {
    meshes = null;
    throw error;
  });
  return meshes;
}
export const financingKey = (scope) => query('/brasil/financiamento', scope);
export const financingSeriesKey = ({ cargo, uf, partido }) =>
  query('/brasil/financiamento/serie', { cargo, uf, partido });
export const partyFinancingKey = ({ ano, cargo, uf, municipio, tipo }) =>
  query('/brasil/financiamento/partidos', { ano, cargo, uf, municipio, tipo });
export const fundingRankingKey = ({ ano, cargo, uf, municipio, tipo }) =>
  query('/brasil/financiamento/ranking', { ano, cargo, uf, municipio, tipo });
