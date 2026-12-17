/**
 * Base de ejemplo para la prueba de las copias (infra/backup/test.sh): la crea con las migraciones y
 * le pone una partida con todo lo que una copia podría estropear.
 *
 *   node packages/db/test/backup-fixture.ts <url>
 */
import { pathToFileURL } from 'node:url';
import {
  adventureBookImages,
  adventureBooks,
  adventureReveals,
  adventures,
  campaigns,
  type Database,
  illustrationImages,
  illustrations,
  journalEntries,
  narrationAudio,
  openDatabase,
  oracleEvents,
  playerCharacters,
  portraitImages,
  portraits,
  pushSubscriptions,
  sessions,
  users,
} from '../src/index.ts';

const one = <T>(rows: T[]): T => {
  const [row] = rows;
  if (row === undefined) throw new Error('sin fila');
  return row;
};

export async function seedGame(db: Database): Promise<{ adventureId: string; eventId: string }> {
  const user = one(await db.insert(users).values({ displayName: 'Éowyn 🐎' }).returning());
  const campaign = one(
    await db
      .insert(campaigns)
      .values({
        ownerId: user.id,
        title: 'La «cripta» | con\nsaltos y \\ barras',
        kind: 'oneShot',
        rpgSystem: 'D&D 5e',
        genres: ['fantasía', 'con, coma'],
        ruleSettings: { nota: 'áéí', n: 1.5, vacio: null } as never,
      })
      .returning(),
  );
  const adventure = one(
    await db
      .insert(adventures)
      .values({ campaignId: campaign.id, number: 1, title: 'Aventura 1', chaosFactor: 5 })
      .returning(),
  );
  const eventId = '00000000-0000-4000-8000-000000000001';
  await db.insert(oracleEvents).values({
    id: eventId,
    adventureId: adventure.id,
    seq: 0,
    kind: 'narration',
    actorType: 'user',
    actorId: user.id,
    input: { text: '[voz: Osric] ¡Atrás!' },
    value: {},
    trace: [],
    rolls: [],
    rollSource: 'server',
    engineVersion: '0.1.0',
    contentVersions: {},
    hash: 'a'.repeat(64),
    signature: 'x',
    createdAt: new Date('2026-12-17T03:04:05.678Z'),
  });
  await db
    .insert(journalEntries)
    .values({ adventureId: adventure.id, authorId: user.id, body: 'Nadie vio salir al rey.' });
  const hero = one(
    await db
      .insert(playerCharacters)
      .values({ campaignId: campaign.id, name: 'Berit', concept: 'enana' })
      .returning(),
  );
  const portrait = one(
    await db
      .insert(portraits)
      .values({
        campaignId: campaign.id,
        playerCharacterId: hero.id,
        authorId: user.id,
        source: 'user',
        description: 'Barba roja',
        status: 'ready',
      })
      .returning(),
  );
  await db.insert(portraitImages).values({
    portraitId: portrait.id,
    mime: 'image/png',
    image: Uint8Array.from({ length: 512 }, (_, i) => 255 - (i % 256)),
  });
  const picture = one(
    await db
      .insert(illustrations)
      .values({
        adventureId: adventure.id,
        eventId,
        authorId: user.id,
        source: 'user',
        caption: 'La puerta',
        description: 'Una puerta',
        style: 'watercolour',
        shape: 'landscape',
        status: 'ready',
        service: 'openai',
        model: 'prueba',
        portraitIds: [portrait.id],
        portraitsSent: 1,
      })
      .returning(),
  );
  await db.insert(illustrationImages).values({
    illustrationId: picture.id,
    mime: 'image/webp',
    image: Uint8Array.from({ length: 4096 }, (_, i) => (i * 31) % 256),
  });
  const book = one(
    await db
      .insert(adventureBooks)
      .values({
        ownerId: user.id,
        key: 'la-cripta',
        title: 'La «cripta»',
        info: { synopsis: 'Una cripta\ncon eco' } as never,
        content: { scenes: [{ read: ['¿Quién anda ahí?'] }] } as never,
        bytes: 512,
      })
      .returning(),
  );
  await db.insert(adventureBookImages).values({
    bookId: book.id,
    key: 'mapa',
    mime: 'image/png',
    width: 16,
    height: 16,
    image: Uint8Array.from({ length: 512 }, (_, i) => (i * 7) % 256),
  });
  await db.insert(adventureReveals).values({
    adventureId: adventure.id,
    kind: 'clue',
    key: 'cripta/huellas',
    title: 'Mirar las huellas',
    text: 'Son de «perro» \\ o casi.',
    result: 'great',
    source: 'user',
  });
  // Lo que la copia no lleva.
  await db.insert(narrationAudio).values({
    eventId,
    provider: 'elevenlabs',
    model: 'prueba',
    voiceId: 'voz12345',
    mime: 'audio/mpeg',
    audio: new Uint8Array([1, 2, 3]),
  });
  const session = one(
    await db
      .insert(sessions)
      .values({ userId: user.id, tokenHash: 'b'.repeat(64), expiresAt: new Date('2027-01-01') })
      .returning(),
  );
  await db.insert(pushSubscriptions).values({
    sessionId: session.id,
    endpoint: 'https://fcm.googleapis.com/fcm/send/prueba',
    p256dh: 'x',
    auth: 'x',
  });
  return { adventureId: adventure.id, eventId };
}

const url = process.argv[2];
if (url && import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const handle = await openDatabase(url);
  try {
    await handle.migrate();
    await seedGame(handle.db);
  } finally {
    await handle.close();
  }
}
