/**
 * Qué copias se retiran (D28, docs/11). Lee los nombres por la entrada, uno por línea, y escribe los
 * que sobran. Se queda con la última de cada uno de los 7 días, 4 semanas y 6 meses más recientes
 * QUE TENGAN COPIA: si las copias se paran un tiempo, no se borra ninguna por vieja.
 * Lo que no se llame `copia-AAAA-MM-DD-HHMM` no se toca.
 */
import { fileURLToPath } from 'node:url';

const KEEP = { day: 7, week: 4, month: 6 };
const NAME = /^copia-(\d{4})-(\d{2})-(\d{2})-\d{4}$/;

/** El lunes de la semana de un día, para agrupar por semanas. */
function mondayOf(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Las copias de `names` que sobran, de la más nueva a la más vieja. */
export function surplus(names) {
  const copies = [...new Set(names)]
    .filter((name) => NAME.test(name))
    .sort()
    .reverse()
    .map((name) => {
      const [, year, month, day] = NAME.exec(name);
      return {
        name,
        day: `${year}-${month}-${day}`,
        week: mondayOf(Number(year), Number(month), Number(day)),
        month: `${year}-${month}`,
      };
    });

  const kept = new Set();
  for (const [period, limit] of Object.entries(KEEP)) {
    const seen = new Set();
    for (const copy of copies) {
      if (seen.has(copy[period])) continue;
      if (seen.size === limit) break;
      seen.add(copy[period]);
      kept.add(copy.name);
    }
  }

  return copies.map((copy) => copy.name).filter((name) => !kept.has(name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  for (const name of surplus(input.split(/\s+/))) console.log(name);
}
