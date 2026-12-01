-- Eleitorado apto por gênero em cada ano (Perfil_Eleitorado, todos os municípios).
SELECT
  ano,
  SUM(eleitores) FILTER (WHERE genero = 'FEMININO')::BIGINT AS feminino,
  SUM(eleitores) FILTER (WHERE genero = 'MASCULINO')::BIGINT AS masculino,
  SUM(eleitores) FILTER (WHERE genero NOT IN ('FEMININO', 'MASCULINO'))::BIGINT AS nao_informado
FROM Perfil_Eleitorado
GROUP BY ano
ORDER BY ano
