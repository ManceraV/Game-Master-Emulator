/**
 * Tablas de Significado originales en español. Vocabulario genérico propio, agrupado por temas;
 * no procede del libro (docs/04-decisiones-abiertas.md, D1).
 */
import { type ContentPack, table, words } from './schema.ts';

const ID = 'gme-core-es';

const VERBOS = words(`
  Acercarse, Vagar, Perseguir, Seguir, Retirarse, Cruzar, Escalar, Descender, Llegar, Desaparecer,
  Golpear, Emboscar, Desafiar, Asediar, Sabotear, Desarmar, Someter, Resistir, Rendirse, Vengar,
  Convencer, Sobornar, Halagar, Insultar, Negociar, Reclutar, Traicionar, Perdonar, Hacerse amigo, Cortejar,
  Investigar, Descubrir, Descifrar, Recordar, Olvidar, Enseñar, Aprender, Espiar, Escuchar a escondidas, Revelar,
  Construir, Forjar, Reparar, Sembrar, Fabricar, Quemar, Romper, Enterrar, Desgastar, Derribar,
  Ordenar, Obedecer, Rebelarse, Apoderarse, Reclamar, Coronar, Desterrar, Encarcelar, Liberar, Gobernar,
  Comerciar, Robar, Regalar, Pedir prestado, Acaparar, Derrochar, Contrabandear, Secuestrar, Deber, Compartir,
  Refugiar, Vigilar, Sanar, Envenenar, Maldecir, Bendecir, Advertir, Poner en peligro, Rescatar, Abandonar,
  Dudar, Esperar, Temer, Desear, Llorar, Celebrar, Confesar, Negar, Titubear, Apostar,
  Despertar, Transformar, Retrasar, Apresurar, Regresar, Empezar, Terminar, Repetir, Interrumpir, Preparar
`);

const TEMAS = words(`
  Una promesa, Un juramento, Una deuda, Un secreto, Un rumor, Un mapa, Una llave, Una carta, Una frontera, Un puente,
  La ley, La corona, El gremio, El templo, El mercado, La cosecha, El ejército, El consejo, La familia, El forastero,
  La confianza, La lealtad, El orgullo, El duelo, La codicia, La ambición, La piedad, La venganza, El honor, La vergüenza,
  El conocimiento, La memoria, La fe, La tradición, El progreso, La libertad, El orden, El caos, El equilibrio, El destino,
  La riqueza, El hambre, El refugio, El agua, El fuego, El clima, La enfermedad, La medicina, Las herramientas, Las armas,
  Un aliado, Un rival, Un mentor, Un niño, Un amante, Un líder, Un sirviente, Un traidor, Un testigo, Un mensajero,
  El pasado, El futuro, Una profecía, Un sueño, Un ritual, Una fiesta, Un viaje, Una batalla, Un juicio, Una competición,
  El poder, El estatus, La reputación, Una herencia, Una propiedad, Un contrato, Un rescate, Una recompensa, Un castigo, Un sacrificio,
  La naturaleza, Las bestias, El mar, El camino, Lo salvaje, La ciudad, El inframundo, El cielo, Unas ruinas, La oscuridad,
  La tecnología, La magia, El arte, La música, La comida, El descanso, El silencio, La luz, El tiempo, La muerte
`);

const ADVERBIOS = words(`
  Sigilosamente, Ruidosamente, Rápidamente, Lentamente, Cuidadosamente, Temerariamente, Abiertamente, En secreto, Suavemente, Brutalmente,
  Orgullosamente, Humildemente, Ansiosamente, A regañadientes, Tranquilamente, Nerviosamente, Audazmente, Tímidamente, Cálidamente, Fríamente,
  Extrañamente, Normalmente, De repente, Poco a poco, Brevemente, Sin fin, Rara vez, Constantemente, Apenas, Por completo,
  Astutamente, Torpemente, Elegantemente, Incómodamente, Sabiamente, Neciamente, Honestamente, Engañosamente, Fielmente, A traición,
  Alegremente, Tristemente, Furiosamente, Con miedo, Esperanzadamente, Amargamente, Amorosamente, Celosamente, Con curiosidad, Con indiferencia,
  Ricamente, Pobremente, Lujosamente, Sencillamente, Pulcramente, Desordenadamente, Brillantemente, Sombríamente, Débilmente, Vívidamente,
  Violentamente, Pacíficamente, Salvajemente, Dócilmente, Ferozmente, Tiernamente, Duramente, Delicadamente, Bruscamente, Fluidamente,
  Misteriosamente, Llanamente, Curiosamente, Naturalmente, Antinaturalmente, Mágicamente, Mecánicamente, Instintivamente, Deliberadamente, Por accidente,
  Generosamente, Egoístamente, Educadamente, Groseramente, Pacientemente, Impacientemente, Lealmente, De mala gana, Juguetonamente, Seriamente,
  Desesperadamente, Con confianza, Sin esperanza, Triunfalmente, Con cansancio, Enérgicamente, En silencio, En público, En privado, Con fuerza
`);

const ADJETIVOS = words(`
  Antiguo, Nuevo, Roto, Impecable, Oculto, Evidente, Diminuto, Inmenso, Pesado, Ligero,
  Ardiente, Helado, Mojado, Polvoriento, Podrido, Fresco, Perfumado, Fétido, Ruidoso, Callado,
  Hermoso, Feo, Elegante, Tosco, Recargado, Desnudo, Colorido, Gris, Reluciente, Sombrío,
  Sagrado, Profano, Maldito, Bendito, Encantado, Embrujado, Mundano, Exótico, Familiar, Ajeno,
  Valioso, Inútil, Raro, Corriente, Robado, Prestado, Olvidado, Famoso, Perdido, Recuperado,
  Amistoso, Hostil, Receloso, Confiado, Cruel, Bondadoso, Herido, Sano, Hambriento, Adinerado,
  Joven, Viejo, Moribundo, Renacido, Creciente, Menguante, Inquieto, Dormido, Despierto, Asilvestrado,
  Militar, Real, Rebelde, Mercantil, Religioso, Erudito, Criminal, Rural, Urbano, Nómada,
  Peligroso, Seguro, Frágil, Robusto, Afilado, Romo, Retorcido, Recto, Hueco, Macizo,
  Extraño, Ordinario, Caótico, Ordenado, Salvaje, Manso, Amargo, Dulce, Vacío, Abarrotado
`);

const PERSONAJES = words(`
  Soldado, Mercader, Sacerdotisa, Ladrón, Noble, Campesina, Erudito, Curandera, Cazador, Marinera,
  Herrero, Posadera, Guardia, Espía, Mensajero, Jueza, Mendigo, Juglar, Minera, Contrabandista,
  Niña, Anciano, Viuda, Huérfano, Gemela, Heredero, Exiliada, Peregrino, Ermitaña, Refugiado,
  Líder, Rebelde, Tirano, Consejera, Traidor, Rival, Mentora, Aprendiz, Campeón, Cobarde,
  Forastero, Vecina, Viejo amigo, Antigua amante, Acreedor, Deudora, Testigo, Sospechoso, Víctima, Informante,
  Mercenaria, Asesino, Cazarrecompensas, Duelista, Veterano, Recluta, Desertora, Capitana, Exploradora, Intendente,
  Hechicero, Bruja, Sectario, Oráculo, Chamán, Alquimista, Inventora, Ingeniero, Piloto, Pirata informática,
  Monstruo, Bestia, Espíritu, Fantasma, Autómata, Cambiaformas, Gigante, Enjambre, Máquina, Alienígena,
  Funcionario, Recaudadora, Diplomático, Emisaria, Banquero, Casero, Artista, Actriz, Jugador, Coleccionista,
  Guardiana, Prisionero, Sirvienta, Cautivo, Profeta, Fanático, Impostora, Superviviente, Vagabundo, Nadie
`);

const LUGARES = words(`
  Mercado, Taberna, Templo, Biblioteca, Puerto, Puente, Puerta de la ciudad, Torre, Palacio, Prisión,
  Bosque, Pantano, Desierto, Paso de montaña, Cueva, Río, Lago, Playa, Isla, Glaciar,
  Aldea, Plaza mayor, Barrio pobre, Alcantarillas, Tejados, Callejón, Almacén, Taller, Molino, Granja,
  Ruinas, Tumba, Cripta, Campo de batalla, Santuario, Monasterio, Observatorio, Faro, Mina, Cantera,
  Camino, Encrucijada, Campamento, Puesto avanzado, Fortaleza, Muralla, Atalaya, Cuartel, Armería, Establo,
  Barco, Tren, Caravana, Aeronave, Estación, Hangar, Laboratorio, Fábrica, Hospital, Escuela,
  Jardín, Huerto, Cementerio, Campo de cultivo, Prado, Colina, Valle, Cañón, Acantilado, Cascada,
  Lago subterráneo, Casa abandonada, Mansión, Salón del trono, Salón de baile, Cocina, Sótano, Desván, Dormitorio, Habitación secreta,
  Tribunal, Banco, Teatro, Arena, Baños, Embajada, Sede del gremio, Archivo, Cámara acorazada, Oficina,
  Portal, Paisaje onírico, Otro mundo, El vacío, Páramo, Frontera, Tierra salvaje, Linde del mapa, Hogar, Refugio
`);

const OBJETOS = words(`
  Espada, Daga, Arco, Escudo, Yelmo, Armadura, Lanza, Hacha, Martillo, Cuerda,
  Llave, Cerradura, Cofre, Caja, Saco, Bolsa de monedas, Moneda, Gema, Anillo, Collar,
  Libro, Pergamino, Carta, Mapa, Diario, Cuadro, Estatua, Máscara, Espejo, Vela,
  Farol, Antorcha, Brújula, Catalejo, Reloj, Campana, Tambor, Flauta, Arpa, Dados,
  Poción, Veneno, Hierba, Venda, Botella, Vino, Pan, Semilla, Pluma, Hueso,
  Corona, Cetro, Sello, Estandarte, Medalla, Insignia, Uniforme, Capa, Botas, Guantes,
  Varita, Bastón, Orbe, Amuleto, Talismán, Reliquia, Ídolo, Piedra rúnica, Cristal, Calavera,
  Carro, Bote, Rueda, Escalera, Cadena, Red, Trampa, Jaula, Pala, Pico,
  Dispositivo, Batería, Cable, Pieza de motor, Chip de datos, Radio, Pistola, Botiquín, Dron, Terminal,
  Manta, Muñeca, Juguete, Fotografía, Mechón de pelo, Billete, Invitación, Contrato, Escritura, Testamento
`);

const MAZMORRAS = words(`
  Húmeda, Derrumbada, Inundada, Estrecha, Resonante, Angosta, Abovedada, Ruinosa, Cubierta de musgo, Llena de humo,
  Negra como la noche, En penumbra, Iluminada por antorchas, Hongos luminosos, Goteras, Helada, Sofocante, Hedionda, Silenciosa, Susurrante,
  Trampilla, Foso, Pinchos, Placa de presión, Bloque que cae, Dardos envenenados, Roca rodante, Suelo que se hunde, Sala que se inunda, Cuchilla oscilante,
  Puerta cerrada, Puerta secreta, Rastrillo, Barrotes, Verja oxidada, Cámara sellada, Escalera rota, Escalera de caracol, Escala hacia abajo, Sima,
  Huesos, Telarañas, Escombros, Hoguera vieja, Manchas de sangre, Arañazos, Pintadas, Tallas, Mural, Inscripción,
  Altar, Trono, Sarcófago, Estatua, Fuente, Pozo, Celda, Potro de tortura, Montón de tesoro, Pedestal vacío,
  Vigilada, Abandonada, Guarida, Nido, Santuario, Cuartel, Despensa, Biblioteca, Laboratorio, Perrera,
  Laberíntica, Simétrica, En pendiente, Irregular, Cueva natural, Piedra labrada, Ladrillo antiguo, Vidrio fundido, Raíces vivas, Paredes de hueso,
  Protección mágica, Ilusión, Teletransportador, Luz extraña, Zumbido, Paredes que se mueven, Gravedad alterada, Tiempo distorsionado, Aire maldito, Círculo de invocación,
  Removida hace poco, Pisadas, Huellas frescas, Ruido lejano, Corriente de aire, Rumor de agua, Olor a comida, Destello de tesoro, Señal de aviso, Callejón sin salida
`);

const NAVES = words(`
  Estilizada, Maltrecha, Casco remendado, Reluciente, Oxidada, Militar, Civil, Experimental, Antiquísima, Robada,
  Estrecha, Espaciosa, Modular, Blindada, Sigilosa, Veloz, Lenta, Sobrecargada, Con poca energía, Sobrearmada,
  Puente de mando, Sala de máquinas, Bodega de carga, Enfermería, Esclusa, Cápsula de escape, Reactor, Hangar, Calabozo, Cocina,
  Motor de salto, Generador de escudos, Soporte vital, Matriz de sensores, Rayo tractor, Dispositivo de camuflaje, Torreta, Abrazadera de atraque, Ordenador de navegación, Repetidor de comunicaciones,
  Brecha en el casco, Fallo de energía, Incendio, Fuga de refrigerante, Radiación, IA averiada, Polizón, Plaga, Motín, Sabotaje,
  Corporativa, Pirata, Contrabandista, Nave colonia, Carguero, Exploradora, Nave de guerra, Crucero de lujo, Nave científica, Pecio,
  Diseño alienígena, Orgánica, Cristalina, Artesanal, Piezas recuperadas, Prototipo, Dada de baja, Reacondicionada, Encantada, Legendaria,
  Señal de socorro, Transmisión cifrada, Carga extraña, Compartimento cerrado, Tripulación desaparecida, Pasajero oculto, Registro falso, Recompensa por ella, Endeudada, Buscada,
  Silenciosa, Zumbante, Crujiente, Luces parpadeantes, Fría, Recalentada, Estéril, Abarrotada, Maloliente, Acogedora,
  Largo alcance, Saltos cortos, Atmosférica, Espacio profundo, Orbital, Ligada a un planeta, Minera de asteroides, Correo, Remolcador, Portanaves
`);

const NO_MUERTOS = words(`
  Putrefacto, Esquelético, Espectral, Hinchado, Marchito, Momificado, Decapitado, Sin rostro, Calcinado, Ahogado,
  Hambriento, Sediento, Lastimero, Vengativo, Confuso, Atado, Inquieto, Silencioso, Aullante, Susurrante,
  Cadenas, Tierra de tumba, Sudario, Moneda para el barquero, Armadura oxidada, Corona rota, Vestido de novia, Soga, Farol, Clavos de ataúd,
  Brillo pálido, Niebla fría, Fuego verde, Ojos vacíos, Sangre negra, Hedor a muerte, Moscas, Cuervos, Ratas, Gusanos,
  Posesión, Parálisis, Aura de terror, Drenaje de vida, Enfermedad, Maldición, Regeneración, Imitación, Vuelo, Atraviesa paredes,
  Guarda un tesoro, Busca a su asesino, Repite su muerte, Protege a su familia, Odia a los vivos, Quiere descansar, Sirve a un amo, Caza de noche, Atado a un lugar, Atado a un objeto,
  Antiguo rey, Antiguo soldado, Antigua sacerdotisa, Antiguo niño, Antigua amante, Antiguo villano, Antigua heroína, Víctima de la peste, Sacrificio, Desconocido,
  Enjambre, Horda, Solitario, Manada, Gigantesco, Diminuto, Rápido, Lento, Astuto, Sin mente,
  Luz del sol, Agua corriente, Plata, Sal, Símbolo sagrado, Nombre verdadero, Fuego, Hierro, Música, Espejo,
  Cripta, Campo de batalla, Naufragio, Aldea abandonada, Torre, Pantano, Tumba del desierto, Lago helado, Mina vieja, Mansión encantada
`);

export const PACK_ES: ContentPack = {
  id: ID,
  name: 'Tablas originales GME',
  version: '1',
  locale: 'es',
  source: 'original',
  tables: [
    table(ID, 'actions', 'Acciones', 'actions', [VERBOS, TEMAS]),
    table(ID, 'descriptions', 'Descripciones', 'descriptions', [ADVERBIOS, ADJETIVOS]),
    table(ID, 'characters', 'Personajes', 'elements', [PERSONAJES]),
    table(ID, 'locations', 'Lugares', 'elements', [LUGARES]),
    table(ID, 'objects', 'Objetos', 'elements', [OBJETOS]),
    table(ID, 'dungeon-descriptors', 'Mazmorras', 'elements', [MAZMORRAS]),
    table(ID, 'starship-descriptors', 'Naves estelares', 'elements', [NAVES]),
    table(ID, 'undead-descriptors', 'No muertos', 'elements', [NO_MUERTOS]),
  ],
};
