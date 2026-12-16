/**
 * Qué evoca una palabra de inspiración (docs/04 D25): «Quemar» evoca fuego; «Un juramento», un
 * vínculo. La Mesa lo usa para elegir el efecto con el que aparece la palabra.
 *
 * Es un diccionario propio de raíces comunes, por temas, en español y en inglés: sirve para
 * cualquier tabla y no copia ninguna. Si una palabra no está, no pasa nada: sale el efecto neutro.
 */
import type { Locale } from './locale.ts';

export const EVOCATIONS = [
  'fire',
  'water',
  'ice',
  'storm',
  'earth',
  'nature',
  'shadow',
  'light',
  'blood',
  'decay',
  'magic',
  'steel',
  'gold',
  'joy',
  'warmth',
  'mist',
  'sand',
  'road',
  'ink',
  'bind',
  'machine',
  'stars',
] as const;
export type Evocation = (typeof EVOCATIONS)[number];

/**
 * Raíces por tema: cada una vale al principio de una palabra («ard» → «ardiente»); con `$`, solo la
 * palabra entera («mar$» no es «marchito»). Gana el primer tema que acierta, así que lo concreto va
 * antes que lo abstracto.
 */
const ROOTS: Readonly<Record<Locale, readonly (readonly [Evocation, string])[]>> = {
  es: [
    [
      'fire',
      'fuego ard(e|i) arder quem incend llama$ llamas$ flam hoguer antorch calcin ceniz calor volcan horn[oa] fund(ir|ido) chamusc explo(t|s) recalent pasion encend sofoc alumbr chispa',
    ],
    [
      'ice',
      'hel(a|o)d hielo glaci nieve nevad inviern frio fria friament congel escarch polar indiferen esteril sal$ palid temblar rigid',
    ],
    [
      'machine',
      'maquin motor tecnolog robot automat dron$ chip cable bateri dispositiv ingenier informatic radio$ radiac digital orbital hangar laborator fabrica reactor sensor torret terminal$ ordenador casco(s)?$ modular prototip industri mecanic pieza energ teletransport repetidor vapor(es)?$ tren$ experiment blindad carguer remolc portanav esclusa ia$ corporativ electr zumb',
    ],
    [
      'stars',
      'estrell cosm espaci(o|al) alieni planet astr(o|al) galax cielo luna constel cometa nave aeronav meteor observator infinit univers pilot vuel(o|a)$ volar ala(s)?$ infinit vast(o|a|edad) alto$ alta$ elev',
    ],
    [
      'water',
      'aguas?$ oceano mar$ mares$ marin[oa] rio$ rios$ lago lluvi ola$ olas$ naufrag barc bote$ puerto isla playa pantan inund moj humed gote(r|o) cascada pozo fuente ahogad baño bano(s)?$ llor lagrim trist nad(ar|o)$ beb pesc fluid alcantarill balsa pecio polizon pirata lamenta lastim ancla timon corriente$',
    ],
    [
      'storm',
      'torment trueno relampag rayo viento huracan furi ira$ colera rabi ruido estruend grit aull violen rebel rebeld motin caos caotic clima corrient repente brusc furios enjambr horda alarm peligr desat interrump zozobr ansi(a|os) nervi impacien inquiet tension crisis estall crujid agit atorment bullici',
    ],
    [
      'blood',
      'sangr herid mat(ar|anza) asesin veng odi(o|a) dolor cruel brutal tortur sacrific hambr sed$ sedient devor victim verdug caza$ cazar caceri fiero colmill garr(a|as)$ violad sufr agon hinchad decapit apuñal mordis morder desgarr',
    ],
    [
      'decay',
      'muert sin\\sesperanz mori murie(r|n) cadaver hues calaver tumb cript cementeri ataud sudari podr putref pudr decad corromp corrup enferm plaga peste venen toxic marchit gusan rat(a|as)$ mosc telaran fetid hedor hedion ruin(a|as|os) derrumb abandon desgast fantasm espectr esquelet momi viud huerfan polvorient oxid maltrech escombr perd(er|ida|ido)$ fracas debil cansan menguan vaci feo$ fea$ maloliente romo hueco sarcofag desampar marchit desvaid arruin envenen inutil pobre miser desesper vergüen verguen amarg',
    ],
    [
      'shadow',
      'oscur sombr noche nocturn negr[oa] secret ocult escond sigil espi(a|ar|o)$ espia(r|s) traic traidor menti engan trampos ladron rob(ar|o|ad) contraband sospech conspir embosc infiltr maldi maldad miedo temer temor terror horror pesadill amenaz fals impostor sectari criminal malvad tiran profan embruj demon villan acech subterran sotan cuev inframund desapar sabota camufl recel celos envidi egois mascar velado velada bandid orc(o|a)s?$ trol espant siniestr mazmorr profund en\\spenumbr complot ensombr tinieb maldec',
    ],
    [
      'light',
      'luz luces sol$ solar amanec alb(a|or) brill reluc iluminad resplan radiant sagrad bend santo santuari templo monaster dios divin fe$ religi sacerdot angel verdad revel descubr encontr honest claridad claro$ farol faro$ vela$ velas$ espej cristal milagr honor esperanz justici pur(o|a|eza) vivid evident reson valient valor$ heroi heroe altar luminos impecabl hermos bell(o|a|eza) liber(ar|ad|acion|tad) redim restaur nuev(o|a)$ virtud plata',
    ],
    [
      'magic',
      'magi(a|c) hechic bruj(a|o|as|os|eria)$ encant conjur arcan ritual alquim pocion varita$ orbe amulet talisman reliqui runa runic portal onir transform mutac metamorf cambi polimorf profec profet oracul visi(on|ones) ilusi chaman invoc maravill poder$ poderes$ sobrenatural renac distors idolo legend levit mag(o|a)$ elf(o|a|ico|ica) otro\\smundo mono?lito criatura\\smag',
    ],
    [
      'steel',
      'espad daga$ lanza hacha$ escud armad armas$ arma$ armer acero hierro metal afil filo cuchill golpe combat batall guerr luch pele duel ataqu atac asedi asalt invad ejercit soldad militar guardi guerrer mercenari ceta cete campeon arena$ pistol martill herrer forj yunque herramient constru fabric repar taller desafi rival enemig enfrent hostil vencer derrot derrib destru romp rot[oa]$ desmantel conquist someter resist fuerza$ fuert feroz dur(o|a|amente)$ cuartel rastrill mina$ minas$ miner pico$ veteran reclut capitan$ capitana$ aspereza agres oposi competi sabot desarm yelmo pinch dardo arco$ flecha audaz audac temerar tosc severo aspero curtid arrebat grosera conflict estrateg tactic muscul',
    ],
    [
      'gold',
      'oro$ dorad tesor riquez ric(o|a|os|as|amente)$ diner moned gema joya anillo collar corona(s|r)?$ cetro trono rey$ reina$ real$ noble palacio luj valios premi recompens pag(ar|o)$ comerc mercad negoci compra(r|s)?$ vend(er|e)$ banc(o|a)$ banquer gobern lider gremio codici ambici herenci hereder fortun$ fortuna fama$ famos prestig estatus reputa propiedad poseer posesion adinerad acapar derroch deud deber$ contrat sobor soborn medalla mansion elegant exito orgull cofre recaud subast lujo recargad ornament extravag abundan prosper señor$ señora$',
    ],
    [
      'nature',
      'natur bosque arbol hoja$ hojas$ planta$ plantas$ flor(es)?$ jard huert semill sembr raic raiz cosech campo$ campesin granj prado selva jungl hierb hongo musg besti animal salvaj lobo oso$ caball ave$ aves$ pajar cuerv serpient arana perro manad nido guarid criatur monstru crec[ei] crecient fresc perfum fertil medicin curander cazador asilvestr rural madera fruta prim(a|av)er vida$ vivo$ viva(s)?$ instint verde$ montaraz agricult molino establo organic desnud pluma(s)?$ manso silvestr reptil insect',
    ],
    [
      'earth',
      'tierra piedra roc(a|as|oso)$ montan colin valle canon$ acantil barranc sima$ desiert caver cantera muralla muro pared fortalez castill torre$ torres$ atalay ladrill arena arcill barro$ polvo$ terremot temblor pesad inmens gigant macizo robust estatu pilar cimient enterr excav pala$ foso enorme aldea vasto trampilla callejon camp(amento)$ enan(o|a)s?$ desvan poste',
    ],
    [
      'warmth',
      'amor amar$ amante amig amist aliad alianz famil hogar casa$ herman madre$ padre$ hij[oa] nin(o|a|os|as)$ bebe$ abraz(o|ar|os)$ bes(o|ar) carin tiern bondad amab generos compart(ir|e|en|ido)$ ayud apoy auxili proteg protec cuid refugi salv(ar|o)$ rescat sanar sana$ sano$ curar consol perdon piedad compas misericord confia confianz leal fiel fideli cortej matrimon pareja vecin compan posad cocin comida pan$ acoged calid dulc suav seguro seguridad benefic agradec regal intim grat acog cobij human(o|a|idad)$ parient humilde sencill delicad pacific tranquil calma$ paz$ reun(ir|ion) gemel festej manta manso(s)?$ sosteni hospital venda botiquin cortes$ educad regener cura(cion|r)',
    ],
    [
      'joy',
      'alegr feliz felic fiest celebr jueg jugue$ juguet juglar music cancion cant(ar|o)$ baila baile danz ri(sa|e|endo)$ broma humor divert diversion festiv ferial triunf victori disfrut placer entusias entreten teatr arte$ artista actriz actor$ arpa flauta tambor campana$ color divin(o)?$ vino$ taberna carnaval optim inspir entusiasm energ(ico|ia|etic) animad apost dado(s)?$ jugador feste danza vestido\\sde\\snovia fotograf cuadro muñec munec pintad',
    ],
    [
      'sand',
      'tiempo reloj espera(r|s|ndo)?$ aguard pasad futur antigu(o|a|os|as|edad|isim)* viej anciano histor tradic recuerd record memori olvid eter siglo edad$ era$ fin$ final terminar termin comien empez empiez inici destin retras demor lent(o|a|amente)$ pacien repet sin\\sfin paus descans dorm suen rutina constant momento breve fech calendar ciclo reliquia larg joven juvent poco\\sa\\spoco estacion apenas aun$ tarde$ pronto durader',
    ],
    [
      'road',
      'camino$ caminos viaj andar vag(ar|abund) ruta sender encrucij carretera carro carava llegar llegad partir partid regres volver retorn retir huir huid escap fug(a|ar) persegu segu(ir|imiento) rapid veloz velocidad apresur correr corre$ cruz(ar|e) escalar subir baj(ar|a)$ descend explor aventur peregrin nomad exili desert(ar|or) forast extranj vagab mensaj(er|ero) entreg corre(o|os)$ puente frontera puerta lejan distan acercar mover movim empuj lanzar lanz(ar|amient) avanz progres desplaz salir entrar errant buscar busqued bota(s)?$ brujul mapa perdid ligero guia(r)?$ escolt estandart escaler tejado pisad rueda cargar emisari ciudad plaza barrio urban\\w* pasos',
    ],
    [
      'mist',
      'niebla brum bruma humo silenc calla(d|r) quiet misteri enigm extran raro$ rara$ curios duda titub confus incierto incertidumb ambig indecis inexplicab ajeno ajena sol[oa]$ solitari soledad aislad ermit vacio vacilar suspir susurr espirit alma$ almas$ abstract anormal inusual exotic aburr apat gris$ desconoc nadie ausen perdid privad zumbid humild$ imagin\\w* ilus confund velad',
    ],
    [
      'bind',
      'caden carcel prision barrot cautiv jaula trampa$ atad atar encarcel encerr cerrad cerrojo cerradur llave$ cuerda soga celda calabozo esclav sirvient sirv(e|ir) obedec orden(ar|es|ado|ada)?$ prohib restring limit detener captur secuestr control domin oblig jurament promes votos$ voto$ ley(es)?$ juici juez(a)?$ tribunal castig conden desterr vigil bloque impedir atrap capturar red$ redes$ sell(o|ad) lealtad compromis pacto trato$ unir union(es)?$ obstac obstru pesar$ carga$ cargas$ disciplin equilibr vincul camara rendir(se)?$ apres enred gravedad presion obstin soportar custodi firme uniforme deliberad paralis asegur estrech angost necesi',
    ],
    [
      'ink',
      'libro bibliot carta$ cartas$ pergamin escri(b|t) le(er|e|ctura)$ lectur conocim sab(er|io|ia|iduria|iamente)$ aprend ensen estudi erudit escuela maestr mentor aprendiz inform(a|e|ante|acion) noticia mensaje$ mensajes$ rumor plan$ planes$ planific prepar investig pregunt respond respuest habl decir dich(o|a)$ cont(ar|o)$ relat convers discut discus debat negoc convenc persuad insult halag consej aconsej pedir pid(e|en) ped(ir|ido) solicit idea$ ideas$ pens mente$ mental intelig astut ingeni logic acuerdo document diari(o)?$ archiv registr testig testament acusa confes negar neg(ar|acion)$ rechaz acept firm nombre palabra juzg opini explic atenc observ mirar ver$ examin inspec inscrip invitac diplom embajad funcionar oficin advert descifr acertij adivin reclam signo señal$ senal$ insignia catalej transmis publica$ curios honest emis seri(o|a|amente)$ laberint invent prometer cifra',
    ],
  ],
  en: [
    [
      'fire',
      'fire burn flam blaz ember ash(es)?$ heat hot$ scorch smolder volcan furnace torch(es)?$ campfire molten lava explo(d|s) inflam passion kindle ignit overheat stifl smoky torchlit sizzl spark',
    ],
    [
      'ice',
      'ice$ icy$ cold frost froze freez snow winter glaci chill indifferen aloof sterile salt$ pale$ shiver numb rigid',
    ],
    [
      'machine',
      'machin motor engine tech robot automat drone chip cable batter device engineer computer radio$ radiat digital orbital hangar laborator factory reactor sensor turret terminal$ modular prototype industr mechan energy teleport wire(d|s)?$ circuit electr steam train$ cyber gadget experiment hull$ cargo airlock freighter malfunct underpower overload corporat encrypt recharg robotic beep humming activat deactivat system program scien(ce|tif|tist) chemic customiz upgrad',
    ],
    [
      'stars',
      'star$ stars$ starr cosm space$ alien planet astr(o|al) galax sky$ skies moon constell comet starship spaceship meteor univers infinit celest flight$ fly(ing)?$ wing(s|ed)?$ vast(ness)?$ tall$ atmospher air$ airship cloud gravity orbit remote',
    ],
    [
      'water',
      'water ocean sea$ seas$ river lake rain wave$ waves$ shipwreck boat$ boats$ harbo(u)?r port$ island beach swamp flood wet$ damp$ moist drip waterfall well$ fountain drown bath cry$ crying tear$ tears$ weep sad(ly|ness)?$ sorrow swim drink(ing)?$ fish liquid sewer coast marsh sail ship$ ships$ leak slimy ferry raft pirate stowaway mourn wail lament grief pond pool aquat amphib humid wash bath(s)?$ deep$ galley docking anchor rudder',
    ],
    [
      'storm',
      'storm thunder lightn wind$ winds$ windy hurricane fur(y|ious) rage angry anger angr loud noise nois roar scream shout howl violen rebel riot mutin chao weather sudden abrupt swarm horde alarm danger unleash interrupt disrupt frantic wild$ frenz intens hysteric anxious nervous impatien restless tension crisis crash slam bang cataclys disast catastroph torment reckless agitat eras clang rumbl',
    ],
    [
      'blood',
      'blood bleed wound hurt injur kill murder slay reveng vengean hate$ hatre pain$ painful cruel brutal tortur sacrific hunger hungry thirst devour victim execut hunt(ing)?$ fang claw suffer agon harm$ harmful violat gore lethal bite$ biting stab pierc sting vindictive starv behead gaunt abuse malice ruthless ferocious',
    ],
    [
      'decay',
      'dead$ hopeless death die$ dying corpse bone skull tomb crypt cemeter grave$ graves$ graveyard coffin shroud rot$ rott decay corrupt disease sick ill$ illness plague poison toxic wither worm rat$ rats$ flies$ cobweb foul stench smell stink ruin abandon worn$ ghost specter spectral skelet mumm widow orphan dust(y)?$ rust batter(ed)? rubble los[es]$ loss lost$ fail weak tired exhaust empty undead zombie mold filth dirty dismal tragic ugly derelict hollow sarcophag forsak faded fading wretch miser desperat shame bitter erod crumbl collaps worthless useless poor(ly)?$ poverty salvag garbage trash waste fung mildew putrid rancid stale musty weary wearily feeble frail deplet desolat barren bleak macabre adversi misfortun toxin junk bloat',
    ],
    [
      'shadow',
      'dark shadow night black$ secret hid(e|den|ing) stealth sneak spy$ spies$ spying betray traitor trick lie$ lies$ liar deceiv decei decept thief thiev steal stole smuggl suspici suspect conspir ambush infiltrat curs(e|ed) evil fear afraid terror horr(or|ible|ify) nightmare threat fals impost cult(ist)?$ criminal crime villain tyrant unholy haunt demon lurk underground basement cave$ cavern underworld disappear vanish sabotag camoufl wary distrust jealous envy selfish scary creepy frighten sinist menac disgui mask(ed)?$ veil conceal bandit orc$ orcs$ troll$ ghastly stalk treacher cloak malic plot(s|ting)?$ intrigu sinister dim(ly|ness)?$ obscur unseen cellar pit$ hack(er|ing)?$ rogue theft cheat foreboding mistrust',
    ],
    [
      'light',
      'light$ lights$ lit$ sun$ sunlight dawn bright shin(e|ing|y) glow gleam radian illumin sacred holy bless saint sanctuar shrine temple monaster god$ gods$ goddess divin faith relig priest angel truth true$ reveal discover find$ found$ honest clear(ly)?$ lantern lighthouse candle mirror crystal miracle honor hono(u)?r hope justice pure$ purity vivid obvious sight visible resonan brave hero altar beaut silver pristine liberat free$ freely$ freedom liberty redeem restor new$ virtue innocen perfect flawless clean uncover detect evidence magnific majest saviou?r',
    ],
    [
      'magic',
      'magic spell(s)?$ sorcer witch wizard enchant conjur arcan ritual alchem potion wand$ orb$ amulet talisman relic rune portal dream transform mutat metamorph chang(e|ing) shapeshift prophe oracle vision illusion shaman summon wonder power$ powers$ powerful$ supernat reborn distort idol legend levitat myst(ic|ical)$ psychic unnatural elf$ elven elves wizard mage$ otherworld animat imbue enhanc immortal telepath element mutant warp phantom immun regenerat',
    ],
    [
      'steel',
      'sword dagger spear axe$ axes$ shield armor armo(u)?r weapon steel iron metal sharp blade knife hit$ hitting strike struck punch combat battle war$ wars$ warrior warlike fight duel attack assault siege invad army soldier militar guard mercenar champion arena$ gun$ guns$ hammer smith$ blacksmith forge(d|s)?$ anvil tool build construct craft repair workshop challeng rival enem oppos oppon confront hostil defeat destroy destruct break$ broken dismantl conquer subdu resist strength strong fierce hard$ harsh(ly)?$ barracks mine$ miner$ veteran recruit captain aggress compet overcome tough damage crush push fortif ambush besieg shatter demolish disarm helmet spike(s|d)?$ bow$ bows$ boldly bold$ rough crude stern pickaxe conflict struggl tactic defen(d|s) overthrow overpower muscular mighty warship armed grind athlet disput quarrel antagon blunt$ scar(s|red)?$ scrap(e|ing)$ foe$ foes$ charge$ hero(ic)?$',
    ],
    [
      'gold',
      'gold treasur wealth rich money coin gem$ gems$ jewel ring$ necklace crown scepter throne king$ queen royal noble palace luxur valu prize reward pay$ payment trade trading merchant market buy$ sell$ bank$ banker govern leader rul(e|er|ing)$ guild greed ambit inherit heir fortun fame$ famous prestig status reputation propert possess own$ owner hoard expens debt contract bribe medal mansion elegan success proud pride glor fancy lord$ lady$ ornate lavish extravagan opulen abundan prosper chest$ purse sell(ing|er)$ ransom commerc invest busines haggle auction elite$ privileg bargain squander lucky luck$ estate sumptu',
    ],
    [
      'nature',
      'natur forest tree$ trees$ leaf leaves$ plant$ plants$ flower garden seed$ root$ roots$ harvest field$ farm meadow jungle grass herb mushroom moss beast animal wolf bear$ horse bird crow$ snake spider dog$ pack$ nest lair creature monster grow fresh fragran fertil medic healer hunter feral rural wood$ wooden fruit spring$ life$ alive living instinct overgrow vine wilder insect green orchard village ranger$ stable$ mill$ organic tame$ tamed tamely kennel feather furry flora fauna reptil tentacl agricultur woody ripe horn(s|ed)?$ tail$',
    ],
    [
      'earth',
      'earth stone rock$ rocks$ rocky mountain hill$ hills$ valley canyon cliff chasm desert quarry wall$ walls$ fortress castle tower brick clay$ mud$ muddy quake heavy massive huge$ giant solid sturdy statue pillar foundation bury buried dig(ging)?$ shovel pit$ large$ enormous boulder dwarf dwar(f|v) land$ terrain sand(y)?$ ledge hole$ slope ceiling floor$ stairs$ carving structure collaps(ed|ing)$ dry$ boulder basalt',
    ],
    [
      'warmth',
      'love lover$ lovin friend ally$ allies$ alliance famil home$ house$ brother sister mother$ father$ child kid$ baby hug$ kiss affection tender kind$ kindness kindly generos generous shar(e|ing)$ help$ helpful aid$ assist support protect care$ caring shelter refuge save$ rescue heal$ healing healthy comfort forgiv mercy compass trust loyal faithful court(ship)?$ marri partner neighbo companion inn$ innkeeper cook food bread cozy warm sweet soft safe(ty)?$ benefi gratef gift gentle intimat peace befriend welcom gentl humbl simpl calm tranquil polite nice(ly)?$ quaint mend(ing|ed)?$ gather kin$ kinship cooperat community social group people recover medkit bandage hospital blanket kitchen savory delicious health harmon reassur truce glad(ly)?$ grateful devot empath respect twin bestow',
    ],
    [
      'joy',
      'joy happ(y|iness)$ happily party$ celebrat play(ful|fully|ing)?$ game$ toy$ music song sing$ singing danc laugh joke humor fun$ funny festiv triumph victor win$ winning enjoy pleasur enthusias entertain theater art$ artist actor$ actress harp flute drum bell$ color colour wine tavern cheer optimis inspir energetic lively delight excit gambl dice$ feast merry bard$ amus perform paint photograph doll$ charming vibrant positive cute excit ballroom',
    ],
    [
      'sand',
      'time$ clock wait past$ futur ancient old$ older elder history histor tradition remember memor forget forgot etern century age$ aged$ era$ end$ ending final finish begin start fate$ fated destin delay slow patien repeat endless pause rest$ resting sleep routine constant moment brief calendar cycl long$ antiq postpone stop$ gradual season young youth ready$ continu complet conclu eventual proceed permanent temporar ceaseless endur urgent immediate soon',
    ],
    [
      'road',
      'road path$ travel journey walk wander route trail crossroad cart$ caravan arriv depart leave$ leaving return retreat flee escap chas(e|ing) pursu follow fast$ quick rapid speed hurry hast(e|ily) run$ running cross(ing)?$ climb ascend descend explor adventur pilgrim nomad exile stranger foreign vagabond messenger deliver bridge border door gate$ gates$ distan approach move$ moving movement launch throw advance progress enter exit errand search seek quest$ boots$ compass$ map$ maps$ drop$ lead$ transport release carry swift courier scout wheel ladder escort guid(e|ing|ance|ed) rooftop alley city street urban footstep footprint passage entrance outpost camp$ station vehicle driv(e|ing)$ proceed frontier traffic agil motion accompan approach light(ly)?$ hasty withdraw remote wasteland banner',
    ],
    [
      'mist',
      'mist$ fog smoke silen quiet myster enigma strang rare$ odd$ oddly weird curious doubt hesitat confus uncertain ambig indecis unexplain alone$ lone lonel isolat hermit void$ whisper spirit soul$ abstract abnormal unusual exotic bor(ed|ing|edom)$ apath gr(a|e)y$ unknown nobody absen bizarre vague faint subtle dull$ mundane normal ordinary privat hazy muffl insubstant amorph transparent emotionless indistinct quaint absent distract seclus solitar echo hush shy(ly)?$ timid',
    ],
    [
      'bind',
      'chain prison jail captiv cage trap$ traps$ trapped tied$ tie$ imprison lock(ed)?$ locks$ key$ keys$ rope noose cell$ dungeon$ slave servant serve$ obey order$ orders$ command prohibit forbid restrict limit stop$ captur kidnap control domina oblig oath promis vow law$ laws$ lawful judg(e|ment)$ trial court$ punish condemn banish watch(ful)?$ block imped obstruct net$ seal commit pact$ deal$ deals$ join unite union obstac burden disciplin balance bond bound$ contain held$ hold$ arrest restrain neglig mechanism surrender ensnar entangl vault cramp narrow tight pressure persecut suppress oppress constrain inhibit paralyz paralys hinder hindran barrier necess require combin connect attach enclos secur custod bureaucra uniform stubborn obstinat responsib depend owe$ compel grip reserved guilt',
    ],
    [
      'ink',
      'book librar letter$ letters$ scroll write writ(e|ing|ten)$ read$ reading know$ knowledg wise$ wisdom learn teach study stud(y|ies|ent) scholar school master$ mentor apprentic inform news$ message rumo(u)?r plan$ plans$ prepar investigat question ask$ answer respon(d|se) speak talk tell$ told$ story stories convers discuss debat argu negoti convinc persuad insult flatter advice advis request idea thought think mind$ mental intelligen clever cunning ingen logic agree document diary$ journal$ archive record$ witness testament accus confess deny denial reject refus accept sign$ name$ names$ word$ words$ explain explan attent observ look$ inspect examin inscri invit diplom embass official office warn communicat expos clue decipher riddle inquir eavesdrop clue hint$ evidence academic expert educat rational solution solv problem inventor instruct languag verbal telescope badge insignia envoy public politic tell(ing)?$ curiosity propose logic meaning detective perceiv percept train(ed|ing)$ skill creativ creat(e|or|ion) project$ legal',
    ],
  ],
};

const clean = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const compile = (locale: Locale): (readonly [Evocation, RegExp])[] =>
  ROOTS[locale].map(([theme, roots]) => [
    theme,
    // `$` al final de una raíz significa «la palabra acaba aquí», no el final del texto.
    new RegExp(`\\b(?:${clean(roots).split(' ').join('|').replaceAll('$', '\\b')})`, 'u'),
  ]);

const compiled: Partial<Record<Locale, (readonly [Evocation, RegExp])[]>> = {};

const search = (text: string, locale: Locale): Evocation | null => {
  const themes = (compiled[locale] ??= compile(locale));
  return themes.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
};

/**
 * Lo que evoca la palabra, o `null` si no está en el diccionario. Busca primero en `locale` y luego
 * en el otro idioma: hay tablas en inglés en partidas en español.
 */
export function evocationOf(word: string, locale: Locale): Evocation | null {
  const text = clean(word);
  return search(text, locale) ?? search(text, locale === 'es' ? 'en' : 'es');
}
