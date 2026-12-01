SELECT DISTINCT 'municipio' tipo, municipio_id id, municipio nome
FROM scoped WHERE municipio_id IS NOT NULL AND municipio IS NOT NULL ORDER BY nome, id
