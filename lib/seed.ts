import type { CategoryRecord, PointValue, QuestionRecord } from '../src/types';

export interface SeedCategorySpec {
  id: string;
  name: string;
  questions: {
    points: PointValue;
    prompt: string;
    answer: string;
    acceptedAnswers: string[];
    flagCode?: string;
    imageUrl?: string;
  }[];
}

export const SEED_VERSION = '3';

export const SEED_DATA: SeedCategorySpec[] = [
  {
    id: 'cat_flaggen',
    name: 'Flaggen erraten',
    questions: [
      // 100 PTS – Einfach
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'de', answer: 'Deutschland', acceptedAnswers: ['Deutschland', 'BRD', 'Germany'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'fr', answer: 'Frankreich', acceptedAnswers: ['Frankreich', 'France'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'it', answer: 'Italien', acceptedAnswers: ['Italien', 'Italy'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'jp', answer: 'Japan', acceptedAnswers: ['Japan', 'Nippon'] },
      // 200 PTS – Mittel
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'br', answer: 'Brasilien', acceptedAnswers: ['Brasilien', 'Brazil'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ca', answer: 'Kanada', acceptedAnswers: ['Kanada', 'Canada'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'au', answer: 'Australien', acceptedAnswers: ['Australien', 'Australia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'kr', answer: 'Südkorea', acceptedAnswers: ['Südkorea', 'Suedkorea', 'Korea', 'South Korea'] },
      // 300 PTS – Schwer
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'hr', answer: 'Kroatien', acceptedAnswers: ['Kroatien', 'Croatia'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'no', answer: 'Norwegen', acceptedAnswers: ['Norwegen', 'Norway'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ar', answer: 'Argentinien', acceptedAnswers: ['Argentinien', 'Argentina'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'th', answer: 'Thailand', acceptedAnswers: ['Thailand'] },
      // 500 PTS – Experte
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'kz', answer: 'Kasachstan', acceptedAnswers: ['Kasachstan', 'Kazakhstan'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bt', answer: 'Bhutan', acceptedAnswers: ['Bhutan'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'sc', answer: 'Seychellen', acceptedAnswers: ['Seychellen', 'Seychelles'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ee', answer: 'Estland', acceptedAnswers: ['Estland', 'Estonia'] },
    ],
  },
  {
    id: 'cat_abkuerzungen',
    name: 'Abkürzungen',
    questions: [
      { points: 100, prompt: 'Wofür steht die Abkürzung „z. B.“?', answer: 'zum Beispiel', acceptedAnswers: ['zum Beispiel', 'z.b.'] },
      { points: 100, prompt: 'Wofür steht die Abkürzung „usw.“?', answer: 'und so weiter', acceptedAnswers: ['und so weiter', 'und so weiters'] },
      { points: 200, prompt: 'Wofür steht „d. h.“?', answer: 'das heißt', acceptedAnswers: ['das heißt', 'das heisst', 'das heist'] },
      { points: 200, prompt: 'Wofür steht „bzw.“?', answer: 'beziehungsweise', acceptedAnswers: ['beziehungsweise'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „FAQ“ im Internet?', answer: 'Frequently Asked Questions', acceptedAnswers: ['Frequently Asked Questions', 'Häufig gestellte Fragen', 'Haeufig gestellte Fragen'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „AGB“?', answer: 'Allgemeine Geschäftsbedingungen', acceptedAnswers: ['Allgemeine Geschäftsbedingungen', 'Allgemeine Geschaeftsbedingungen'] },
      { points: 500, prompt: 'Wofür steht die Abkürzung „u. a. m.“?', answer: 'und anderes mehr', acceptedAnswers: ['und anderes mehr', 'und andere mehr', 'und ähnliches mehr'] },
      { points: 500, prompt: 'Wofür steht das „U“ in „USB“?', answer: 'Universal', acceptedAnswers: ['Universal', 'Universell', 'Universal Serial Bus'] },
    ],
  },
  {
    id: 'cat_geografie',
    name: 'Geografie',
    questions: [
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Frankreich?', answer: 'Paris', acceptedAnswers: ['Paris'] },
      { points: 100, prompt: 'Auf welchem Kontinent liegt Brasilien?', answer: 'Südamerika', acceptedAnswers: ['Südamerika', 'Suedamerika', 'Amerika'] },
      { points: 200, prompt: 'Welcher Fluss fließt direkt durch Wien, Budapest und Belgrad?', answer: 'Donau', acceptedAnswers: ['Donau', 'Die Donau'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Australien?', answer: 'Canberra', acceptedAnswers: ['Canberra'] },
      { points: 300, prompt: 'In welchem Land liegt die antike Stadt Petra?', answer: 'Jordanien', acceptedAnswers: ['Jordanien'] },
      { points: 300, prompt: 'Welches Land hat die meisten natürlichen Seen der Welt?', answer: 'Kanada', acceptedAnswers: ['Kanada', 'Canada'] },
      { points: 500, prompt: 'Wie heißt die Hauptstadt von Kasachstan?', answer: 'Astana', acceptedAnswers: ['Astana', 'Nur-Sultan', 'Nursultan'] },
      { points: 500, prompt: 'Welcher Staat liegt als Enklave komplett innerhalb von Rom?', answer: 'Vatikanstadt', acceptedAnswers: ['Vatikanstadt', 'Vatikan', 'Der Vatikan'] },
    ],
  },
  {
    id: 'cat_film_serien',
    name: 'Film & Serien',
    questions: [
      { points: 100, prompt: 'Wie heißt der Zauberlehrling mit der Blitz-Narbe auf der Stirn?', answer: 'Harry Potter', acceptedAnswers: ['Harry Potter', 'Potter'] },
      { points: 100, prompt: 'Wie heißt der Cowboy aus „Toy Story“?', answer: 'Woody', acceptedAnswers: ['Woody', 'Sheriff Woody'] },
      { points: 200, prompt: 'In welcher fiktiven Stadt lebt die gelbe Familie Simpson?', answer: 'Springfield', acceptedAnswers: ['Springfield'] },
      { points: 200, prompt: 'Wie heißt die Heimatwelt der blauen Na’vi in „Avatar“?', answer: 'Pandora', acceptedAnswers: ['Pandora'] },
      { points: 300, prompt: 'Wie heißt der Regisseur von „Inception“, „Interstellar“ und „Oppenheimer“?', answer: 'Christopher Nolan', acceptedAnswers: ['Christopher Nolan', 'Nolan'] },
      { points: 300, prompt: 'Wie heißt der Deckname von Walter White in „Breaking Bad“?', answer: 'Heisenberg', acceptedAnswers: ['Heisenberg'] },
      { points: 500, prompt: 'Welcher Film gewann als erster nicht-englischsprachiger Film den Oscar für den besten Film?', answer: 'Parasite', acceptedAnswers: ['Parasite', 'Gisaengchung'] },
      { points: 500, prompt: 'In welchem Jahr erschien der allererste „Star Wars“-Film im Kino?', answer: '1977', acceptedAnswers: ['1977'] },
    ],
  },
  {
    id: 'cat_sport',
    name: 'Sport',
    questions: [
      { points: 100, prompt: 'Wie viele Spieler einer Fußballmannschaft stehen regulär gleichzeitig auf dem Feld?', answer: '11', acceptedAnswers: ['11', 'elf'] },
      { points: 100, prompt: 'Wie viele Ringe zeigt das olympische Symbol?', answer: '5', acceptedAnswers: ['5', 'fünf', 'fuenf'] },
      { points: 200, prompt: 'In welcher Sportart gibt es vier „Grand Slam“-Turniere pro Jahr?', answer: 'Tennis', acceptedAnswers: ['Tennis', 'Golf'] },
      { points: 200, prompt: 'Wie viele Punkte bringt ein Treffer von hinter der Drei-Punkte-Linie im Basketball?', answer: '3', acceptedAnswers: ['3', 'drei'] },
      { points: 300, prompt: 'Welches Land gewann die erste Fußball-Weltmeisterschaft im Jahr 1930?', answer: 'Uruguay', acceptedAnswers: ['Uruguay'] },
      { points: 300, prompt: 'In welcher Stadt fanden die Olympischen Sommerspiele 2024 statt?', answer: 'Paris', acceptedAnswers: ['Paris'] },
      { points: 500, prompt: 'Wie viele Meter beträgt die exakte offizielle Distanz eines Marathonlaufs?', answer: '42195', acceptedAnswers: ['42195', '42.195', '42,195', '42195 meter', '42,195 km', '42.195 km', '42195m'] },
      { points: 500, prompt: 'Wie heißt das berühmteste und älteste Radrennen Frankreichs?', answer: 'Tour de France', acceptedAnswers: ['Tour de France', 'TourdeFrance'] },
    ],
  },
  {
    id: 'cat_wissenschaft',
    name: 'Wissenschaft',
    questions: [
      { points: 100, prompt: 'Welches chemische Element hat das Symbol „O“?', answer: 'Sauerstoff', acceptedAnswers: ['Sauerstoff', 'Oxygen'] },
      { points: 100, prompt: 'Bei wie viel Grad Celsius gefriert Wasser unter Normaldruck?', answer: '0', acceptedAnswers: ['0', '0 grad', 'null', '0°C', '0 c'] },
      { points: 200, prompt: 'Welcher Planet in unserem Sonnensystem wird als der „Rote Planet“ bezeichnet?', answer: 'Mars', acceptedAnswers: ['Mars'] },
      { points: 200, prompt: 'Welches chemische Symbol steht für Gold?', answer: 'Au', acceptedAnswers: ['Au'] },
      { points: 300, prompt: 'Wie heißt das härteste natürlich vorkommende Mineral auf der Mohs-Skala?', answer: 'Diamant', acceptedAnswers: ['Diamant'] },
      { points: 300, prompt: 'Welches Gas macht mit rund 78 % den größten Teil unserer Atemluft aus?', answer: 'Stickstoff', acceptedAnswers: ['Stickstoff', 'Nitrogen'] },
      { points: 500, prompt: 'Welches Organ im menschlichen Körper produziert das Hormon Insulin?', answer: 'Bauchspeicheldrüse', acceptedAnswers: ['Bauchspeicheldrüse', 'Bauchspeicheldruese', 'Pankreas'] },
      { points: 500, prompt: 'Wie heißt die Maßeinheit für elektrischen Widerstand?', answer: 'Ohm', acceptedAnswers: ['Ohm'] },
    ],
  },
  {
    id: 'cat_allgemeinwissen',
    name: 'Allgemeinwissen',
    questions: [
      { points: 100, prompt: 'Wie viele Minuten hat eine halbe Stunde?', answer: '30', acceptedAnswers: ['30', 'dreißig', 'dreissig', '30 minuten'] },
      { points: 100, prompt: 'Wie viele Tage hat ein Schaltjahr?', answer: '366', acceptedAnswers: ['366'] },
      { points: 200, prompt: 'In welcher Stadt steht das berühmte Brandenburger Tor?', answer: 'Berlin', acceptedAnswers: ['Berlin'] },
      { points: 200, prompt: 'Wie viele Bundesländer hat Deutschland?', answer: '16', acceptedAnswers: ['16', 'sechzehn'] },
      { points: 300, prompt: 'Aus welchem Land stammt ursprünglich die Erfindung des Kompasses?', answer: 'China', acceptedAnswers: ['China'] },
      { points: 300, prompt: 'Wie viele Sekunden hat eine ganze Stunde?', answer: '3600', acceptedAnswers: ['3600', '3.600', '3600 sekunden'] },
      { points: 500, prompt: 'In welchem Jahr fiel die Berliner Mauer?', answer: '1989', acceptedAnswers: ['1989'] },
      { points: 500, prompt: 'Wie heißt die kleinste anerkannte Hunderasse der Welt?', answer: 'Chihuahua', acceptedAnswers: ['Chihuahua'] },
    ],
  },
  {
    id: 'cat_musik',
    name: 'Musik',
    questions: [
      { points: 100, prompt: 'Wie viele Saiten hat eine klassische Standard-Gitarre?', answer: '6', acceptedAnswers: ['6', 'sechs'] },
      { points: 100, prompt: 'Welches Instrument spielte Wolfgang Amadeus Mozart besonders virtuos?', answer: 'Klavier', acceptedAnswers: ['Klavier', 'Piano', 'Cembalo', 'Geige', 'Violine'] },
      { points: 200, prompt: 'Welche britische Band sang den Welthit „Bohemian Rhapsody“?', answer: 'Queen', acceptedAnswers: ['Queen'] },
      { points: 200, prompt: 'Wie heißt der Sänger der Band „Coldplay“?', answer: 'Chris Martin', acceptedAnswers: ['Chris Martin', 'Martin'] },
      { points: 300, prompt: 'Wie viele weiße Tasten besitzt ein modernes Standard-Klavier mit 88 Tasten?', answer: '52', acceptedAnswers: ['52', 'zweiundfünfzig', 'zweiundfuenfzig'] },
      { points: 300, prompt: 'Aus welcher Stadt stammen „The Beatles“?', answer: 'Liverpool', acceptedAnswers: ['Liverpool'] },
      { points: 500, prompt: 'Aus welchem Land stammt der Komponist Edvard Grieg?', answer: 'Norwegen', acceptedAnswers: ['Norwegen'] },
      { points: 500, prompt: 'Wie viele Halbtöne umfasst eine komplette Oktave?', answer: '12', acceptedAnswers: ['12', 'zwölf', 'zwoelf'] },
    ],
  },
  {
    id: 'cat_technik',
    name: 'Technik & Gaming',
    questions: [
      { points: 100, prompt: 'Wie heißt der rote Klempner mit Mütze aus den Nintendo-Spielen?', answer: 'Mario', acceptedAnswers: ['Mario', 'Super Mario'] },
      { points: 100, prompt: 'Welches Unternehmen entwickelte die PlayStation?', answer: 'Sony', acceptedAnswers: ['Sony'] },
      { points: 200, prompt: 'Wofür steht die Abkürzung „CPU“ in einem Computer?', answer: 'Central Processing Unit', acceptedAnswers: ['Central Processing Unit', 'Zentraleinheit', 'Prozessor'] },
      { points: 200, prompt: 'Wie heißt die grüne Kreatur aus Minecraft, die beim Nähern explodiert?', answer: 'Creeper', acceptedAnswers: ['Creeper'] },
      { points: 300, prompt: 'In welchem Jahr erschien das erste iPhone von Apple?', answer: '2007', acceptedAnswers: ['2007'] },
      { points: 300, prompt: 'Wofür steht „RAM“ im Computer?', answer: 'Random Access Memory', acceptedAnswers: ['Random Access Memory', 'Arbeitsspeicher'] },
      { points: 500, prompt: 'Wie lautet der bürgerliche Name von Minecraft-Erfinder „Notch“?', answer: 'Markus Persson', acceptedAnswers: ['Markus Persson', 'Persson'] },
      { points: 500, prompt: 'Wie viele Bits bilden zusammen genau ein klassisches Byte?', answer: '8', acceptedAnswers: ['8', 'acht'] },
    ],
  },
  {
    id: 'cat_geschichte',
    name: 'Geschichte',
    questions: [
      { points: 100, prompt: 'In welchem Land stehen die berühmten Pyramiden von Gizeh?', answer: 'Ägypten', acceptedAnswers: ['Ägypten', 'Aegypten'] },
      { points: 100, prompt: 'Wie hieß das Schiff, das 1912 auf seiner Jungfernfahrt sank?', answer: 'Titanic', acceptedAnswers: ['Titanic', 'RMS Titanic'] },
      { points: 200, prompt: 'Wer entdeckte im Jahr 1492 Amerika im Auftrag Spaniens?', answer: 'Christoph Kolumbus', acceptedAnswers: ['Christoph Kolumbus', 'Kolumbus', 'Columbus', 'Christopher Columbus'] },
      { points: 200, prompt: 'Welcher Erfinder entwickelte in Mainz den modernen Buchdruck mit beweglichen Lettern?', answer: 'Johannes Gutenberg', acceptedAnswers: ['Johannes Gutenberg', 'Gutenberg'] },
      { points: 300, prompt: 'In welchem Jahr landeten die ersten Menschen auf dem Mond?', answer: '1969', acceptedAnswers: ['1969'] },
      { points: 300, prompt: 'Wie hieß die letzte Pharaonin Ägyptens?', answer: 'Kleopatra', acceptedAnswers: ['Kleopatra', 'Cleopatra', 'Kleopatra VII'] },
      { points: 500, prompt: 'In welchem Jahr begann der Erste Weltkrieg?', answer: '1914', acceptedAnswers: ['1914'] },
      { points: 500, prompt: 'Welche Mauer trennte Rom nicht, sondern lag in Großbritannien als römischer Grenzwall?', answer: 'Hadrianswall', acceptedAnswers: ['Hadrianswall', 'Hadrians Wall', 'Wall des Hadrian'] },
    ],
  },
  {
    id: 'cat_essen',
    name: 'Essen & Trinken',
    questions: [
      { points: 100, prompt: 'Aus welchem Land stammt ursprünglich die Pizza?', answer: 'Italien', acceptedAnswers: ['Italien'] },
      { points: 100, prompt: 'Was ist die Hauptzutat von Guacamole?', answer: 'Avocado', acceptedAnswers: ['Avocado', 'Avocados'] },
      { points: 200, prompt: 'Aus welchem Getreide wird klassisches japanisches Sushi hauptsächlich gerollt?', answer: 'Reis', acceptedAnswers: ['Reis', 'Sushireis'] },
      { points: 200, prompt: 'Welche Frucht liefert die Grundlage für Rosinen?', answer: 'Weintraube', acceptedAnswers: ['Weintraube', 'Traube', 'Trauben', 'Weintrauben'] },
      { points: 300, prompt: 'Welches Gewürz gilt als das teuerste der Welt?', answer: 'Safran', acceptedAnswers: ['Safran'] },
      { points: 300, prompt: 'Aus welcher Bohne wird Schokolade hergestellt?', answer: 'Kakaobohne', acceptedAnswers: ['Kakaobohne', 'Kakao', 'Kakaobohnen'] },
      { points: 500, prompt: 'In welcher italienischen Stadt liegt der Ursprung des Tiramisu laut gängigster Überlieferung?', answer: 'Treviso', acceptedAnswers: ['Treviso'] },
      { points: 500, prompt: 'Wie nennt man den japanischen Meerrettich, der oft zu Sushi gereicht wird?', answer: 'Wasabi', acceptedAnswers: ['Wasabi'] },
    ],
  },
  {
    id: 'cat_natur',
    name: 'Natur & Tiere',
    questions: [
      { points: 100, prompt: 'Welches ist das größte lebende Landsäugetier der Erde?', answer: 'Elefant', acceptedAnswers: ['Elefant', 'Afrikanischer Elefant'] },
      { points: 100, prompt: 'Wie viele Beine hat eine echte Spinne?', answer: '8', acceptedAnswers: ['8', 'acht'] },
      { points: 200, prompt: 'Welches ist das schnellste Landtier der Welt?', answer: 'Gepard', acceptedAnswers: ['Gepard'] },
      { points: 200, prompt: 'Wie viele Herzen besitzt ein Oktopus?', answer: '3', acceptedAnswers: ['3', 'drei'] },
      { points: 300, prompt: 'Welches ist das größte jemals lebende Tier der Erde?', answer: 'Blauwal', acceptedAnswers: ['Blauwal'] },
      { points: 300, prompt: 'Welches Säugetier kann tatsächlich aus eigener Kraft fliegen?', answer: 'Fledermaus', acceptedAnswers: ['Fledermaus', 'Fledermäuse', 'Flughund'] },
      { points: 500, prompt: 'Wie nennt man den Vorgang, bei dem Pflanzen mithilfe von Licht Zucker produzieren?', answer: 'Photosynthese', acceptedAnswers: ['Photosynthese', 'Fotosynthese'] },
      { points: 500, prompt: 'Welcher Vogel kann als einziger dauerhaft rückwärts fliegen?', answer: 'Kolibri', acceptedAnswers: ['Kolibri', 'Kolibris'] },
    ],
  },
  {
    id: 'cat_sprache',
    name: 'Sprache & Literatur',
    questions: [
      { points: 100, prompt: 'Wie heißt der Autor von „Faust“?', answer: 'Johann Wolfgang von Goethe', acceptedAnswers: ['Johann Wolfgang von Goethe', 'Goethe'] },
      { points: 100, prompt: 'Wie viele Buchstaben hat das deutsche Standard-Alphabet ohne Umlaute und ß?', answer: '26', acceptedAnswers: ['26', 'sechsundzwanzig'] },
      { points: 200, prompt: 'Wer schrieb die Kinderbücher um „Pippi Langstrumpf“?', answer: 'Astrid Lindgren', acceptedAnswers: ['Astrid Lindgren', 'Lindgren'] },
      { points: 200, prompt: 'Wie nennt man ein Wort, das vorwärts und rückwärts gelesen gleich lautet (z. B. Lagerregal)?', answer: 'Palindrom', acceptedAnswers: ['Palindrom'] },
      { points: 300, prompt: 'Wer schrieb die Romanreihe „Der Herr der Ringe“?', answer: 'J. R. R. Tolkien', acceptedAnswers: ['J. R. R. Tolkien', 'Tolkien', 'JRR Tolkien', 'John Ronald Reuel Tolkien'] },
      { points: 300, prompt: 'Welcher deutsche Dichter verfasste das Drama „Wilhelm Tell“?', answer: 'Friedrich Schiller', acceptedAnswers: ['Friedrich Schiller', 'Schiller'] },
      { points: 500, prompt: 'Aus welcher Sprache stammt das deutsche Lehnwort „Kindergarten“?', answer: 'Deutsch', acceptedAnswers: ['Deutsch', 'Es ist deutsch'] },
      { points: 500, prompt: 'Wie heißt der Roman von George Orwell über Überwachung und „Big Brother“?', answer: '1984', acceptedAnswers: ['1984', 'Neunzehnhundertvierundachtzig', 'Nineteen Eighty-Four'] },
    ],
  },
];

export function buildSeedRecords(): { categories: CategoryRecord[]; questions: QuestionRecord[] } {
  const now = new Date().toISOString();
  const categories: CategoryRecord[] = [];
  const questions: QuestionRecord[] = [];

  SEED_DATA.forEach((spec, idx) => {
    categories.push({
      id: spec.id,
      name: spec.name,
      order: idx,
      createdAt: now,
    });
    spec.questions.forEach((q, qIdx) => {
      questions.push({
        id: `q_${spec.id}_${q.points}_${qIdx}`,
        categoryId: spec.id,
        points: q.points,
        prompt: q.prompt,
        answer: q.answer,
        acceptedAnswers: q.acceptedAnswers,
        ...(q.flagCode ? { flagCode: q.flagCode } : {}),
        ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
        createdAt: now,
      });
    });
  });

  return { categories, questions };
}
