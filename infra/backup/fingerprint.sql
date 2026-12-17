-- Huella de cada tabla: cuántas filas tiene y la suma del hash de cada una (D28, docs/11). Dos bases
-- con la misma huella tienen las mismas filas. La consulta devuelve otra consulta, que psql ejecuta
-- con \gexec.
-- Quedan fuera las tablas que la copia deja vacías (la misma lista está en dump.sh) y las de
-- extensiones.
select string_agg(
  format(
    'select %L as tabla, count(*) as filas, coalesce(sum(hashtextextended(t::text, 0)::numeric), 0) as huella from %I.%I as t',
    n.nspname || '.' || c.relname, n.nspname, c.relname
  ),
  ' union all ' order by n.nspname collate "C", c.relname collate "C"
)
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r'
  and c.relpersistence = 'p'
  and n.nspname <> 'information_schema'
  and n.nspname !~ '^pg_'
  and not exists (
    select from pg_depend d
    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e'
  )
  and (n.nspname, c.relname) not in (
    ('public', 'idempotency_keys'),
    ('public', 'mcp_auth_codes'),
    ('public', 'mcp_tokens'),
    ('public', 'narration_audio'),
    ('public', 'push_subscriptions'),
    ('public', 'sessions')
  )
