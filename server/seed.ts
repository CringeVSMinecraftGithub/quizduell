import type { CategoryRecord, PointValue, QuestionRecord } from '../src/types.ts';

export interface SeedCategorySpec {
  id: string;
  name: string;
  questions: {
    points: PointValue;
    prompt: string;
    answer: string;
    acceptedAnswers: string[];
  }[];
}

export const SEED_DATA: SeedCategorySpec[] = [
  {
    id: 'cat_abkuerzungen',
    name: 'Abkürzungen',
    questions: [
      {
        points: 100,
        prompt: 'Wofür steht die Abkürzung „z. B.“?',
        answer: 'zum Beispiel',
        acceptedAnswers: ['zum Beispiel', 'z.b.', 'zum beispiel'],
      },
      {
        points: 200,
        prompt: 'Wofür steht „d. h.“?',
        answer: 'das heißt',
        acceptedAnswers: ['das heißt', 'das heisst', 'das heist'],
      },
      {
        points: 300,
        prompt: 'Wofür steht die Abkürzung „FAQ“ im Internet?',
        answer: 'Frequently Asked Questions',
        acceptedAnswers: ['Frequently Asked Questions', 'Häufig gestellte Fragen', 'Haeufig gestellte Fragen'],
      },
      {
        points: 500,
        prompt: 'Wofür steht die Abkürzung „u. a. m.“?',
        answer: 'und anderes mehr',
        acceptedAnswers: ['und anderes mehr', 'und andere mehr', 'und ähnliches mehr'],
      },
    ],
  },
  {
    id: 'cat_geografie',
    name: 'Geografie',
    questions: [
      {
        points: 100,
        prompt: 'Wie heißt die Hauptstadt von Frankreich?',
        answer: 'Paris',
        acceptedAnswers: ['Paris'],
      },
      {
        points: 200,
        prompt: 'Welcher Fluss fließt direkt durch Wien, Budapest und Belgrad?',
        answer: 'Donau',
        acceptedAnswers: ['Donau', 'Die Donau'],
      },
      {
        points: 300,
        prompt: 'In welchem Land liegt die antike Stadt Petra?',
        answer: 'Jordanien',
        acceptedAnswers: ['Jordanien'],
      },
      {
        points: 500,
        prompt: 'Wie heißt die Hauptstadt von Kasachstan?',
        answer: 'Astana',
        acceptedAnswers: ['Astana', 'Nur-Sultan', 'Nursultan'],
      },
    ],
  },
  {
    id: 'cat_film_serien',
    name: 'Film & Serien',
    questions: [
      {
        points: 100,
        prompt: 'Wie heißt der Zauberlehrling mit der Blitz-Narbe auf der Stirn?',
        answer: 'Harry Potter',
        acceptedAnswers: ['Harry Potter', 'Potter'],
      },
      {
        points: 200,
        prompt: 'In welcher fiktiven Stadt lebt die gelbe Familie Simpson?',
        answer: 'Springfield',
        acceptedAnswers: ['Springfield'],
      },
      {
        points: 300,
        prompt: 'Wie heißt der Regisseur von „Inception“, „Interstellar“ und „Oppenheimer“?',
        answer: 'Christopher Nolan',
        acceptedAnswers: ['Christopher Nolan', 'Nolan'],
      },
      {
        points: 500,
        prompt: 'Welcher Film gewann als erster nicht-englischsprachiger Film den Oscar für den besten Film?',
        answer: 'Parasite',
        acceptedAnswers: ['Parasite', 'Gisaengchung'],
      },
    ],
  },
  {
    id: 'cat_sport',
    name: 'Sport',
    questions: [
      {
        points: 100,
        prompt: 'Wie viele Spieler einer Fußballmannschaft stehen regulär gleichzeitig auf dem Feld?',
        answer: '11',
        acceptedAnswers: ['11', 'elf'],
      },
      {
        points: 200,
        prompt: 'In welcher Sportart gibt es den Begriff „Grand Slam“ nicht nur einmal, sondern vier große Turniere pro Jahr?',
        answer: 'Tennis',
        acceptedAnswers: ['Tennis', 'Golf'],
      },
      {
        points: 300,
        prompt: 'Welches Land gewann die erste Fußball-Weltmeisterschaft im Jahr 1930?',
        answer: 'Uruguay',
        acceptedAnswers: ['Uruguay'],
      },
      {
        points: 500,
        prompt: 'Wie viele Meter beträgt die exakte offizielle Distanz eines Marathonlaufs?',
        answer: '42195',
        acceptedAnswers: ['42195', '42.195', '42,195', '42195 meter', '42,195 km', '42.195 km', '42195m'],
      },
    ],
  },
  {
    id: 'cat_wissenschaft',
    name: 'Wissenschaft',
    questions: [
      {
        points: 100,
        prompt: 'Welches chemische Element hat das Symbol „O“?',
        answer: 'Sauerstoff',
        acceptedAnswers: ['Sauerstoff', 'Oxygen'],
      },
      {
        points: 200,
        prompt: 'Welcher Planet in unserem Sonnensystem wird als der „Rote Planet“ bezeichnet?',
        answer: 'Mars',
        acceptedAnswers: ['Mars', 'Der Mars'],
      },
      {
        points: 300,
        prompt: 'Wie heißt das härteste natürlich vorkommende Mineral auf der Mohs-Skala?',
        answer: 'Diamant',
        acceptedAnswers: ['Diamant', 'Der Diamant'],
      },
      {
        points: 500,
        prompt: 'Welches Organ im menschlichen Körper produziert das Hormon Insulin?',
        answer: 'Bauchspeicheldrüse',
        acceptedAnswers: ['Bauchspeicheldrüse', 'Bauchspeicheldruese', 'Pankreas'],
      },
    ],
  },
  {
    id: 'cat_allgemeinwissen',
    name: 'Allgemeinwissen',
    questions: [
      {
        points: 100,
        prompt: 'Wie viele Minuten hat eine halbe Stunde?',
        answer: '30',
        acceptedAnswers: ['30', 'dreißig', 'dreissig', '30 minuten'],
      },
      {
        points: 200,
        prompt: 'In welcher Stadt steht das berühmte Brandenburger Tor?',
        answer: 'Berlin',
        acceptedAnswers: ['Berlin'],
      },
      {
        points: 300,
        prompt: 'Aus welchem Land stammt ursprünglich die Erfindung des Kompasses?',
        answer: 'China',
        acceptedAnswers: ['China'],
      },
      {
        points: 500,
        prompt: 'In welchem Jahr fiel die Berliner Mauer?',
        answer: '1989',
        acceptedAnswers: ['1989'],
      },
    ],
  },
  {
    id: 'cat_musik',
    name: 'Musik',
    questions: [
      {
        points: 100,
        prompt: 'Wie viele Saiten hat eine klassische Standard-Gitarre?',
        answer: '6',
        acceptedAnswers: ['6', 'sechs'],
      },
      {
        points: 200,
        prompt: 'Welche britische Band sang den Welthit „Bohemian Rhapsody“?',
        answer: 'Queen',
        acceptedAnswers: ['Queen'],
      },
      {
        points: 300,
        prompt: 'Wie viele weiße Tasten besitzt ein modernes Standard-Klavier mit 88 Tasten?',
        answer: '52',
        acceptedAnswers: ['52', 'zweiundfünfzig', 'zweiundfuenfzig'],
      },
      {
        points: 500,
        prompt: 'Aus welchem Land stammt der Komponist Edvard Grieg?',
        answer: 'Norwegen',
        acceptedAnswers: ['Norwegen'],
      },
    ],
  },
  {
    id: 'cat_technik',
    name: 'Technik & Gaming',
    questions: [
      {
        points: 100,
        prompt: 'Wie heißt der rote Klempner mit Mütze aus den Nintendo-Spielen?',
        answer: 'Mario',
        acceptedAnswers: ['Mario', 'Super Mario'],
      },
      {
        points: 200,
        prompt: 'Wofür steht die Abkürzung „CPU“ in einem Computer?',
        answer: 'Central Processing Unit',
        acceptedAnswers: ['Central Processing Unit', 'Zentraleinheit', 'Prozessor'],
      },
      {
        points: 300,
        prompt: 'In welchem Jahr erschien das erste iPhone von Apple?',
        answer: '2007',
        acceptedAnswers: ['2007'],
      },
      {
        points: 500,
        prompt: 'Wie heißt das Computerspiel, in dem man Blöcke abbaut und gegen Creeper kämpft, mit dem Erfinder „Notch“?',
        answer: 'Minecraft',
        acceptedAnswers: ['Minecraft'],
      },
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
        createdAt: now,
      });
    });
  });

  return { categories, questions };
}
