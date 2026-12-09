"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { movieById, personName } from "./catalog";
import { weirdTier, type Game, type GameId, type Msg } from "./game";

export type Lang = "en" | "es";

const film = (id: number) => movieById.get(id)?.title ?? "?";
const n_ = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const en = {
  locale: "en-US",
  tagline: "Daily games for film people.",
  games: {
    rope: { tagline: "actor to actor", dist: ["Optimal", "+1", "+2", "+3", "✕"] },
    director: { tagline: "behind the camera", dist: ["No clues", "1", "2", "3+", "✕"] },
  } as Record<GameId, { tagline: string; dist: string[] }>,
  // home
  notPlayed: "Not played",
  missed: "Missed",
  playToday: (name: string) => `Play today’s ${name}`,
  freePlay: "Free play",
  allFilms: "All films",
  argentineCinema: "Argentine cinema",
  everyone: "Everyone",
  actorsOnly: "Actors only",
  actressesOnly: "Actresses only",
  bothCast: "Actors & actresses",
  filmsGroup: "Films",
  castGroup: "Cast",
  argentineShort: "Argentine",
  actorsShort: "Actors",
  actressesShort: "Actresses",
  daily: "Daily",
  streak: (n: number) => <><b>{n}</b> day streak</>,
  nextIn: "Next in",
  // app chrome
  home: "Home",
  stats: "Stats",
  howToPlay: "How to play",
  share: "Share",
  shareResult: "Share result",
  copied: "Copied",
  copyText: "Copy the text",
  loadError: "Something went wrong loading this game.",
  language: "Language",
  // stats
  played: "Played",
  won: "Won",
  streakShort: "Streak",
  best: "Best",
  distribution: "Distribution",
  dailies: (n: number) => n_(n, "daily", "dailies"),
  ropesN: (n: number) => n_(n, "rope", "ropes"),
  statsScope: "Which ropes",
  scopes: { all: "All", daily: "Daily", challenges: "Custom" } as Record<"all" | "daily" | "challenges", string>,
  weirdAvg: "Weirdness",
  bestPlace: "Best place",
  ordinal: (n: number) => `#${n}`,
  today: "Today",
  notPlayedYet: "Not played yet",
  view: "View",
  play: "Play",
  // help
  helpHero: "Two games. One new challenge each day.",
  helpRope: "You get two actors. Name a film the current actor was in, then name who from that film you jump to next, until you reach the target. Every wrong film or actor costs a life. Stuck? A hint shows the film’s cast. Using more films than the minimum, or asking for hints, costs stars. Your weirdness says how obscure your way was: from Blockbuster to Criterion-core.",
  helpDirector: "You see three films by the same director. Every wrong guess or clue reveals another film, up to five, and then the director’s initials. Three misses and you’re out.",
  helpDailyTitle: "Daily & streaks",
  helpDaily: "Each game has one daily challenge, the same for everyone. Win on consecutive days to build a streak. Free play doesn’t count toward your stats.",
  startPlaying: "Start playing",
  feedbackTitle: "Feedback",
  feedbackText: "Found a bug, a weird puzzle, or have an idea? Write to us.",
  feedbackCta: "Send feedback",
  feedbackSubject: "Raccord feedback",
  feedbackCopied: "Address copied",
  credits: "Credits",
  tmdb: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
  // intro
  introRope: "Link two actors through the films they share.",
  introDirector: "Name who made them. Fewer clues, more stars.",
  playChallenges: "Start with today’s Rope",
  nowOther: (name: string) => `Next: today’s ${name}`,
  // before a rope or match opened from someone's link
  readyRope: (a: string, b: string) => `Link ${a} to ${b} through films they shared. Fewest films wins.`,
  readyMatch: (n: number) => `${n} ropes in a row. Fewest films in total wins.`,
  readyClock: "The clock starts when you tap Start.",
  readyFirst: "Nobody has played it yet: be the first.",
  readyPlayed: (n: number) => `${n_(n, "person has", "people have")} played it.`,
  readyMore: (n: number) => `+ ${n_(n, "more rope", "more ropes")}`,
  start: "Start",
  howScoring: "How scoring works",
  // shared game bits
  no: "No.",
  dailyNo: (n: number) => `Daily No. ${n}`,
  hint: "Hint",
  giveUp: "Give up",
  tapGiveUp: "Tap again to give up",
  shuffle: "Shuffle",
  playAgain: "Play again",
  nextChallenge: "Next challenge in",
  pts: "pts",
  stars: (n: number) => `${n} of 3 stars`,
  lives: (n: number) => `${n} lives left`,
  // rope
  films: (n: number) => n_(n, "film", "films"),
  touchRope: " · touch a rope to see the film",
  bestPossible: (n: number) => `best possible: ${n}`,
  linkedBy: (title: string, year: number) => `Linked by ${title} (${year})`,
  pickNext: (title: string) => `${title}: pick who comes next`,
  whoNext: "Who’s next?",
  target: "Target",
  youreOn: "You’re on",
  nameFilm: "Name a film they were in",
  filmTitle: "Film title",
  loadingCast: "Loading the cast…",
  noFilms: "No films found",
  castError: "Couldn’t load that film’s cast. Check your connection and try again.",
  hintTry: (title: string, year: number) => <>Hint: try <b>{title}</b> ({year})</>,
  thenJump: (name: string) => <>, then jump to <b>{name}</b></>,
  hintJump: (name: string) => <>Hint: jump to <b>{name}</b></>,
  hintTag: "hint",
  undo: "Undo",
  cast: "Cast",
  filterCast: (n: number) => `Filter ${n} actors`,
  filterCastLabel: "Filter the cast",
  noNewActors: "No new actors left in this film.",
  nobodyByName: "Nobody by that name in this cast.",
  fullCast: (n: number) => `Show full cast (${n})`,
  changeFilm: "Change film",
  aToB: (a: string, b: string) => `${a} to ${b}`,
  madeIt: "You made it",
  gaveUp: "You gave up",
  outOfLives: "Out of lives",
  wayThrough: "Here’s the way through.",
  shortestPath: "Shortest path",
  step: (a: string, m: string, b: string) => <><b>{a}</b> in <em>{m}</em> with <b>{b}</b></>,
  weirdLabel: "Weirdness",
  weirdTier: (w: number): string => weirdTier(w, "en"),
  weirdHelp: "How obscure the films and actors you picked were.",
  // custom ropes
  custom: "Create",
  customRope: "Custom rope",
  createTitle: "Make your own rope",
  createHelp: "Pick any two actors and send the link. Everyone plays the same rope, once, and compares how many films they needed.",
  tiebreak: "Fewest films wins. Tied? Higher weirdness wins, then the faster time.",
  tiebreakShort: "Fewest films wins. Ties go to the weirder rope, then the faster.",
  rematch: "Challenge back",
  rematchName: (name: string) => (name ? `Rematch: ${name}` : "Rematch"),
  rankTitle: "Ranking",
  players: (n: number) => n_(n, "player", "players"),
  yourPlace: (r: number, n: number) => `You’re #${r} of ${n}`,
  placeShort: (r: number, n: number) => `#${r} of ${n}`,
  nickLabel: "Your nickname for the ranking",
  nickHint: "e.g. kubrick_fan",
  joinRanking: "Join",
  loadingRank: "Loading the ranking…",
  lostNoRank: "Only finished ropes make the ranking.",
  colFilms: "Films",
  colWeird: "Weird.",
  colTime: "Time",
  rankEmpty: "Nobody has finished it yet.",
  rankError: "Couldn’t reach the ranking. Try again.",
  refresh: "Refresh",
  myRopes: "Your ropes",
  inProgress: "in progress",
  notStarted: "not played",
  copyShort: "Link",
  // accounts (optional: Google sign-in)
  account: "Your account",
  accountLead: "Keep your streaks, your ropes and your results on your phone and your computer.",
  signIn: "Sign in with Google",
  accountFine: "We only use your name and email.",
  privacy: "Privacy",
  synced: "synced ✓",
  syncedMany: "synced ✓",
  signOut: "Sign out",
  deleteAccount: "Delete my account",
  deleteConfirm: "Delete your account and everything saved in it? What’s on this device stays here.",
  deleteError: "Couldn’t delete it. Try again.",
  nudgeMine: <><b>Don’t lose them.</b> Sign in with Google and your ropes, matches and results follow you to any device.</>,
  nudgeResult: "Keep this result and see it from anywhere.",
  madeByYou: "made by you",
  playedBy: (n: number) => `${n} played`,
  rankingShort: "Ranking",
  moreRows: (n: number) => `+ ${n} more`,
  showAll: "Show all",
  back: "Back",
  privacyBody: [
    "Raccord works without an account. What you play is saved in your browser.",
    "If you sign in with Google, we get your name, email and profile picture only to show which account you’re in; we don’t store them. Linked to your account we store what you play: the ropes and matches you made, your results, your streaks and your nickname, so you can see them on your other devices.",
    "Rankings only show the nickname you choose, never your name or email.",
    "We don’t sell or share your data. The site is hosted on Vercel, the data is stored with Upstash, and visits are counted with Vercel Analytics, without tracking cookies.",
    "To delete your account and everything saved in it, tap “Delete my account” in Stats. Results already in a ranking stay there under your nickname.",
  ],
  fromActor: "From",
  toActor: "To",
  searchActor: "Search an actor",
  noActors: "No actors found",
  inFilm: "In",
  nameActor: "Who else was in it?",
  showCast: "Show cast",
  ropeName: "Name it (optional)",
  ropeNameHint: "e.g. Friday night challenge",
  change: "Change",
  swap: "Swap",
  checkingPath: "Looking for the shortest path…",
  shortestIs: (n: number) => `Shortest path: ${n_(n, "film", "films")}`,
  noPathYet: "We couldn’t find a path in our catalog, but it can still be played with any film.",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  playIt: "Play it",
  makeAnother: "Make another",
  bestUnknown: "best possible: ?",
  noHints: "No hints",
  noHintsHelp: "Competition mode: nobody playing this link can ask for hints.",
  tooEasy: "They share a film, so it’s solved in one move. Try two actors further apart.",
  loadingRope: "Loading the rope…",
  badRope: "That rope link doesn’t work. Make a new one.",
  // matches: several custom ropes in one link
  oneRope: "One rope",
  matchTab: "Match",
  matchTitle: "Match",
  matchHelp: "Several ropes, one link. Fewest films in total wins. Lose a rope and you add its shortest path + 3, then keep going.",
  addRope: "+ Add rope",
  drawPair: "Draw a pair",
  removeRope: "Remove",
  cancel: "Cancel",
  dupPair: "That rope is already in the match.",
  matchCount: (n: number) => (n < 2 ? "Add at least 2 ropes" : n >= 10 ? "10 ropes: that’s the most" : `${n} ropes · up to 10`),
  matchOf: (n: number) => `Match · ${n} ropes`,
  ropeOf: (i: number, n: number) => `Rope ${i} of ${n}`,
  penalty: (best: number, total: number, hints = 0) =>
    `Lost: shortest ${best} + 3${hints ? ` + ${n_(hints, "hint", "hints")}` : ""} = ${n_(total, "film", "films")}`,
  penaltyShort: (best: number, hints = 0) => `Lost: shortest ${best} + 3${hints ? ` + ${n_(hints, "hint", "hints")}` : ""}`,
  // in a custom rope or match each hint counts as a film
  hintCost: "+1 film",
  plusHints: (h: number) => `+${n_(h, "hint", "hints")}`,
  filmsHints: (n: number, h: number) => `${n_(n, "film", "films")} + ${n_(h, "hint", "hints")}`,
  hintsTotal: (h: number, total: number) => `+ ${n_(h, "hint", "hints")} = ${n_(total, "film", "films")}`,
  hintRule: "Each hint counts as a film.",
  nextRope: "Next rope",
  seeResult: "See result",
  matchDone: "Match finished",
  matchLine: (n: number, lost: number) => `${n} ropes` + (lost ? ` · ${lost} lost` : ""),
  matchTiebreak: "Fewest films in total wins. Ties go to the weirder match (average), then the faster.",
  badMatch: "That match link doesn’t work. Make a new one.",
  // director
  initials: "Initials",
  whoDirected: "Who directed these films?",
  ofFive: (n: number) => `${n} of 5`,
  directorName: "Director’s name",
  notInCatalog: "Not in the catalog",
  anotherFilm: "Another film",
  guesses: "Guesses",
  directedBy: "Directed by",
  gaveUpThis: "You gave up on this one.",
  outOfLivesDir: "Out of lives. Better luck tomorrow.",
  // results
  summary: (g: Game) =>
    g.kind === "rope"
      ? `${n_(g.chain.length, "film", "films")}` + (g.best ? ` (best ${g.best})` : "")
      : g.wrong + g.hints ? n_(g.wrong + g.hints, "clue", "clues") : "No clues",
  msg: (m: Msg): string => {
    if (!m || typeof m === "string") return m || "";
    switch (m.k) {
      case "dupFilm": return "That film is already in your path.";
      case "notInCast": return `${personName(m.actor)} isn’t in our cast list for ${film(m.movie)}.`;
      case "notInFilm": return `${personName(m.actor)} isn’t in our cast list for ${film(m.movie)}.`;
      case "dupActor": return `${personName(m.actor)} is already on your rope.`;
      case "wrongGender": return `${personName(m.actor)} doesn’t count: this rope is ${m.only === 1 ? "actresses" : "actors"} only.`;
      case "noLead": return "Nobody in this film leads to the target. Change film.";
      case "noPath": return "No path from here without reusing a film. Undo a step.";
      case "tried": return `You already tried ${personName(m.person)}.`;
      case "notIt": return `Not ${personName(m.person)}.` + (m.reveal ? " Another film revealed." : "");
    }
  },
};

type Dict = typeof en;

const es: Dict = {
  locale: "es-AR",
  tagline: "Juegos diarios para gente de cine.",
  games: {
    rope: { tagline: "de actor en actor", dist: ["Óptimo", "+1", "+2", "+3", "✕"] },
    director: { tagline: "detrás de cámara", dist: ["Sin pistas", "1", "2", "3+", "✕"] },
  },
  notPlayed: "Sin jugar",
  missed: "Perdido",
  playToday: (name) => `Jugar el ${name} de hoy`,
  freePlay: "Juego libre",
  allFilms: "Todo el cine",
  argentineCinema: "Cine argentino",
  everyone: "Todos",
  actorsOnly: "Solo actores",
  actressesOnly: "Solo actrices",
  bothCast: "Actores y actrices",
  filmsGroup: "Cine",
  castGroup: "Elenco",
  argentineShort: "Argentino",
  actorsShort: "Actores",
  actressesShort: "Actrices",
  daily: "Diario",
  streak: (n) => <><b>{n}</b> {n === 1 ? "día" : "días"} de racha</>,
  nextIn: "Próximo en",
  home: "Inicio",
  stats: "Estadísticas",
  howToPlay: "Cómo jugar",
  share: "Compartir",
  shareResult: "Compartir resultado",
  copied: "Copiado",
  copyText: "Copiá el texto",
  loadError: "Algo salió mal al cargar este juego.",
  language: "Idioma",
  played: "Jugados",
  won: "Ganados",
  streakShort: "Racha",
  best: "Mejor",
  distribution: "Distribución",
  dailies: (n) => n_(n, "diario", "diarios"),
  ropesN: (n) => n_(n, "soga", "sogas"),
  statsScope: "Qué sogas",
  scopes: { all: "Todas", daily: "Diarias", challenges: "Armadas" },
  weirdAvg: "Rareza",
  bestPlace: "Mejor puesto",
  ordinal: (n) => `${n}.º`,
  today: "Hoy",
  notPlayedYet: "Todavía no jugaste",
  view: "Ver",
  play: "Jugar",
  helpHero: "Dos juegos. Un desafío nuevo cada día.",
  helpRope: "Te damos dos actores. Nombrá una película en la que actuó el actor actual y después nombrá a quién de esa película saltás, hasta llegar al objetivo. Cada película o actor equivocado te cuesta una vida. ¿Trabado? Una pista te muestra el elenco. Usar más películas que el mínimo, o pedir pistas, te cuesta estrellas. Tu rareza dice qué tan desconocido fue tu camino: de Taquillero a De Sala Lugones.",
  helpDirector: "Ves tres películas del mismo director. Cada intento fallido o pista revela otra película, hasta cinco, y después las iniciales del director. Con tres errores, perdés.",
  helpDailyTitle: "Diario y rachas",
  helpDaily: "Cada juego tiene un desafío diario, el mismo para todos. Ganá días seguidos para armar una racha. El juego libre no cuenta para tus estadísticas.",
  startPlaying: "Empezar a jugar",
  feedbackTitle: "Sugerencias",
  feedbackText: "¿Encontraste un error, un desafío raro o tenés una idea? Escribinos.",
  feedbackCta: "Mandar sugerencia",
  feedbackSubject: "Raccord: sugerencia",
  feedbackCopied: "Mail copiado",
  credits: "Créditos",
  tmdb: "Este producto usa la API de TMDB pero no está avalado ni certificado por TMDB.",
  introRope: "Uní dos actores a través de las películas que compartieron.",
  introDirector: "Adiviná quién las dirigió. Menos pistas, más estrellas.",
  playChallenges: "Empezar con el Rope de hoy",
  nowOther: (name) => `Ahora, el ${name} de hoy`,
  readyRope: (a, b) => `Uní a ${a} con ${b} a través de películas que compartieron. Gana quien use menos películas.`,
  readyMatch: (n) => `${n} sogas seguidas. Gana quien use menos películas en total.`,
  readyClock: "El reloj arranca cuando tocás Empezar.",
  readyFirst: "Nadie la jugó todavía: sé el primero.",
  readyPlayed: (n) => (n === 1 ? "Ya la jugó 1 persona." : `Ya la jugaron ${n} personas.`),
  readyMore: (n) => `+ ${n} ${n === 1 ? "soga más" : "sogas más"}`,
  start: "Empezar",
  howScoring: "Cómo se puntúa",
  no: "N.º",
  dailyNo: (n) => `Diario N.º ${n}`,
  hint: "Pista",
  giveUp: "Me rindo",
  tapGiveUp: "Tocá de nuevo para rendirte",
  shuffle: "Otro",
  playAgain: "Jugar de nuevo",
  nextChallenge: "Próximo desafío en",
  pts: "pts",
  stars: (n) => `${n} de 3 estrellas`,
  lives: (n) => `${n} vidas restantes`,
  films: (n) => n_(n, "película", "películas"),
  touchRope: " · tocá una cuerda para ver la película",
  bestPossible: (n) => `mínimo posible: ${n}`,
  linkedBy: (title, year) => `Unidos por ${title} (${year})`,
  pickNext: (title) => `${title}: elegí quién sigue`,
  whoNext: "¿Quién sigue?",
  target: "Objetivo",
  youreOn: "Estás en",
  nameFilm: "Nombrá una película en la que actuó",
  filmTitle: "Título de la película",
  loadingCast: "Cargando el elenco…",
  noFilms: "No se encontraron películas",
  castError: "No se pudo cargar el elenco de esa película. Revisá tu conexión y probá de nuevo.",
  hintTry: (title, year) => <>Pista: probá con <b>{title}</b> ({year})</>,
  thenJump: (name) => <> y después saltá a <b>{name}</b></>,
  hintJump: (name) => <>Pista: saltá a <b>{name}</b></>,
  hintTag: "pista",
  undo: "Deshacer",
  cast: "Elenco",
  filterCast: (n) => `Filtrar ${n} actores`,
  filterCastLabel: "Filtrar el elenco",
  noNewActors: "No quedan actores nuevos en esta película.",
  nobodyByName: "No hay nadie con ese nombre en este elenco.",
  fullCast: (n) => `Ver elenco completo (${n})`,
  changeFilm: "Cambiar película",
  aToB: (a, b) => `De ${a} a ${b}`,
  madeIt: "¡Lo lograste!",
  gaveUp: "Te rendiste",
  outOfLives: "Sin vidas",
  wayThrough: "Este era el camino.",
  shortestPath: "Camino más corto",
  step: (a, m, b) => <><b>{a}</b> en <em>{m}</em> con <b>{b}</b></>,
  weirdLabel: "Rareza",
  weirdTier: (w) => weirdTier(w, "es"),
  weirdHelp: "Qué tan desconocidas eran las películas y los actores que elegiste.",
  custom: "Armar",
  customRope: "Soga personalizada",
  createTitle: "Armá tu propia soga",
  createHelp: "Elegí dos actores cualquiera y mandá el link. Todos juegan la misma soga, una sola vez, y comparan cuántas películas necesitaron.",
  tiebreak: "Gana quien use menos películas. ¿Empate? Gana la mayor rareza y, si sigue, el menor tiempo.",
  tiebreakShort: "Gana quien use menos películas. Si empatan, la de más rareza y después la más rápida.",
  rematch: "Devolvé el desafío",
  rematchName: (name) => (name ? `Revancha: ${name}` : "Revancha"),
  rankTitle: "Ranking",
  players: (n) => n_(n, "jugador", "jugadores"),
  yourPlace: (r, n) => `Quedaste ${r}.º de ${n}`,
  placeShort: (r, n) => `${r}.º de ${n}`,
  nickLabel: "Tu apodo para el ranking",
  nickHint: "ej. fan_de_favio",
  joinRanking: "Entrar",
  loadingRank: "Cargando el ranking…",
  lostNoRank: "Al ranking solo entran las sogas completadas.",
  colFilms: "Pelis",
  colWeird: "Rareza",
  colTime: "Tiempo",
  rankEmpty: "Todavía nadie la terminó.",
  rankError: "No se pudo cargar el ranking. Probá de nuevo.",
  refresh: "Actualizar",
  myRopes: "Tus sogas",
  inProgress: "en juego",
  notStarted: "sin jugar",
  copyShort: "Link",
  account: "Tu cuenta",
  accountLead: "Guardá tus rachas, tus sogas y tus resultados para verlos en el celu y en la compu.",
  signIn: "Entrar con Google",
  accountFine: "Solo usamos tu nombre y tu mail.",
  privacy: "Privacidad",
  synced: "sincronizado ✓",
  syncedMany: "sincronizadas ✓",
  signOut: "Salir",
  deleteAccount: "Borrar mi cuenta",
  deleteConfirm: "¿Borrar tu cuenta y todo lo guardado en ella? Lo que hay en este dispositivo queda acá.",
  deleteError: "No se pudo borrar. Probá de nuevo.",
  nudgeMine: <><b>Que no se pierdan.</b> Entrá con Google y tus sogas, partidas y resultados te siguen a cualquier dispositivo.</>,
  nudgeResult: "Guardá este resultado y miralo desde cualquier lado.",
  madeByYou: "armada por vos",
  playedBy: (n) => (n === 1 ? "1 jugó" : `${n} jugaron`),
  rankingShort: "Ranking",
  moreRows: (n) => `+ ${n} más`,
  showAll: "Ver todas",
  back: "Volver",
  privacyBody: [
    "Raccord se juega sin cuenta. Lo que jugás queda guardado en tu navegador.",
    "Si entrás con Google, recibimos tu nombre, tu mail y tu foto de perfil solo para mostrarte con qué cuenta entraste; no los guardamos. Asociado a tu cuenta guardamos lo que jugás: las sogas y partidas que armaste, tus resultados, tus rachas y tu apodo, para que los veas en tus otros dispositivos.",
    "En los rankings aparece solo el apodo que elijas, nunca tu nombre ni tu mail.",
    "No vendemos ni compartimos tus datos. El sitio está alojado en Vercel, los datos se guardan en Upstash y las visitas se cuentan con Vercel Analytics, sin cookies de seguimiento.",
    "Para borrar tu cuenta y todo lo guardado, tocá “Borrar mi cuenta” en Estadísticas. Los resultados que ya están en un ranking quedan ahí con tu apodo.",
  ],
  fromActor: "Desde",
  toActor: "Hasta",
  searchActor: "Buscá un actor o actriz",
  noActors: "No se encontraron actores",
  inFilm: "En",
  nameActor: "¿Quién más actuó?",
  showCast: "Ver elenco",
  ropeName: "Ponele nombre (opcional)",
  ropeNameHint: "ej. Desafío del viernes",
  change: "Cambiar",
  swap: "Invertir",
  checkingPath: "Buscando el camino más corto…",
  shortestIs: (n) => `Camino más corto: ${n_(n, "película", "películas")}`,
  noPathYet: "No encontramos un camino en nuestro catálogo, pero se puede jugar igual con cualquier película.",
  copyLink: "Copiar link",
  linkCopied: "Link copiado",
  playIt: "Jugarla",
  makeAnother: "Armar otra",
  bestUnknown: "mínimo posible: ?",
  noHints: "Sin pistas",
  noHintsHelp: "Modo competencia: nadie que juegue este link puede pedir pistas.",
  tooEasy: "Comparten una película, así que se resuelve en una jugada. Probá con dos actores más lejanos.",
  loadingRope: "Cargando la soga…",
  badRope: "Ese link de soga no funciona. Armá una nueva.",
  oneRope: "Una soga",
  matchTab: "Partida",
  matchTitle: "Partida",
  matchHelp: "Varias sogas con un solo link. Gana quien use menos películas en total. Si perdés una soga, sumás su mínimo + 3 y seguís.",
  addRope: "+ Agregar soga",
  drawPair: "Sortear un par",
  removeRope: "Sacar",
  cancel: "Cancelar",
  dupPair: "Esa soga ya está en la partida.",
  matchCount: (n) => (n < 2 ? "Sumá al menos 2 sogas" : n >= 10 ? "10 sogas: es el máximo" : `${n} sogas · podés sumar hasta 10`),
  matchOf: (n) => `Partida · ${n} sogas`,
  ropeOf: (i, n) => `Soga ${i} de ${n}`,
  penalty: (best, total, hints = 0) =>
    `Perdida: mínimo ${best} + 3${hints ? ` + ${n_(hints, "pista", "pistas")}` : ""} = ${n_(total, "película", "películas")}`,
  penaltyShort: (best, hints = 0) => `Perdida: mínimo ${best} + 3${hints ? ` + ${n_(hints, "pista", "pistas")}` : ""}`,
  hintCost: "+1 peli",
  plusHints: (h) => `+${n_(h, "pista", "pistas")}`,
  filmsHints: (n, h) => `${n_(n, "película", "películas")} + ${n_(h, "pista", "pistas")}`,
  hintsTotal: (h, total) => `+ ${n_(h, "pista", "pistas")} = ${n_(total, "película", "películas")}`,
  hintRule: "Cada pista cuenta como una película.",
  nextRope: "Siguiente soga",
  seeResult: "Ver resultado",
  matchDone: "Terminaste la partida",
  matchLine: (n, lost) => `${n} sogas` + (lost ? ` · ${lost} ${lost === 1 ? "perdida" : "perdidas"}` : ""),
  matchTiebreak: "Gana quien use menos películas en total. Si empatan, la de más rareza (promedio) y después la más rápida.",
  badMatch: "Ese link de partida no funciona. Armá una nueva.",
  initials: "Iniciales",
  whoDirected: "¿Quién dirigió estas películas?",
  ofFive: (n) => `${n} de 5`,
  directorName: "Nombre del director",
  notInCatalog: "No está en el catálogo",
  anotherFilm: "Otra película",
  guesses: "Intentos",
  directedBy: "Dirigida por",
  gaveUpThis: "Te rendiste con esta.",
  outOfLivesDir: "Sin vidas. Mañana hay otro.",
  summary: (g) =>
    g.kind === "rope"
      ? `${n_(g.chain.length, "película", "películas")}` + (g.best ? ` (mínimo ${g.best})` : "")
      : g.wrong + g.hints ? n_(g.wrong + g.hints, "pista", "pistas") : "Sin pistas",
  msg: (m) => {
    if (!m || typeof m === "string") return m || "";
    switch (m.k) {
      case "dupFilm": return "Esa película ya está en tu camino.";
      case "notInCast": return `${personName(m.actor)} no figura en el elenco de ${film(m.movie)}.`;
      case "notInFilm": return `${personName(m.actor)} no figura en el elenco de ${film(m.movie)}.`;
      case "dupActor": return `${personName(m.actor)} ya está en tu soga.`;
      case "wrongGender": return `${personName(m.actor)} no vale: esta soga es solo de ${m.only === 1 ? "actrices" : "actores"}.`;
      case "noLead": return "Nadie en esta película lleva al objetivo. Cambiá de película.";
      case "noPath": return "No hay camino desde acá sin repetir una película. Deshacé un paso.";
      case "tried": return `Ya probaste con ${personName(m.person)}.`;
      case "notIt": return `No es ${personName(m.person)}.` + (m.reveal ? " Se revela otra película." : "");
    }
  },
};

const DICTS: Record<Lang, Dict> = { en, es };
const KEY = "dissolve:lang";

const Ctx = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({ lang: "en", t: en, setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  // A choice made with the EN / ES switch wins; otherwise the phone's or browser's language decides.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* storage blocked: go by the device */
    }
    const device = (navigator.languages?.[0] ?? navigator.language ?? "").toLowerCase();
    if (saved === "es" || (saved !== "en" && device.startsWith("es"))) setLangState("es");
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* the choice still applies for this visit */
    }
  };
  return <Ctx.Provider value={{ lang, t: DICTS[lang], setLang }}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);

/** EN / ES switch. */
export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, t, setLang } = useT();
  return (
    <div className={`lang ${className}`} role="group" aria-label={t.language}>
      {(["en", "es"] as const).map((l) => (
        <button key={l} className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
