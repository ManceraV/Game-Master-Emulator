/**
 * Solo para las pruebas e2e (D34), cargado con `node --import`: lo que la API manda a un servicio
 * de avisos va al de mentira (`fake-push.ts`), en este mismo equipo. Lo demás no se toca.
 */
const relay = process.env['FAKE_PUSH_URL'];
const SERVICES =
  /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

if (relay) {
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!SERVICES.test(url.hostname)) return real(input, init);
    return real(`${relay}/${url.hostname}${url.pathname}${url.search}`, init);
  };
}
