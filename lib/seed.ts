import type { CategoryRecord, PointValue, QuestionRecord } from '../src/types';

export interface SeedCategorySpec {
  id: string;
  name: string;
  questions: {
    points: PointValue;
    prompt: string;
    answer: string;
    acceptedAnswers: string[];
    options?: string[];
    flagCode?: string;
    imageUrl?: string;
  }[];
}

export const SEED_VERSION = '6';

export const SEED_DATA: SeedCategorySpec[] = [
  {
    id: 'cat_flaggen',
    name: 'Flaggen erraten',
    questions: [
      // 100 PTS – Knifflig, aber nicht alltäglich (12 Flaggen)
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bg', answer: 'Bulgarien', acceptedAnswers: ['Bulgarien', 'Bulgaria'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ro', answer: 'Rumänien', acceptedAnswers: ['Rumänien', 'Rumaenien', 'Romania'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'sk', answer: 'Slowakei', acceptedAnswers: ['Slowakei', 'Die Slowakei', 'Slovakia'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'si', answer: 'Slowenien', acceptedAnswers: ['Slowenien', 'Slovenia'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'lt', answer: 'Litauen', acceptedAnswers: ['Litauen', 'Lithuania'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'lv', answer: 'Lettland', acceptedAnswers: ['Lettland', 'Latvia'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'co', answer: 'Kolumbien', acceptedAnswers: ['Kolumbien', 'Colombia'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'uy', answer: 'Uruguay', acceptedAnswers: ['Uruguay'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'al', answer: 'Albanien', acceptedAnswers: ['Albanien', 'Albania'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'cr', answer: 'Costa Rica', acceptedAnswers: ['Costa Rica'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'pa', answer: 'Panama', acceptedAnswers: ['Panama'] },
      { points: 100, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'gt', answer: 'Guatemala', acceptedAnswers: ['Guatemala'] },
      // 200 PTS – Seltenere Länder & Verwechslungsgefahr (12 Flaggen)
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ge', answer: 'Georgien', acceptedAnswers: ['Georgien', 'Georgia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'am', answer: 'Armenien', acceptedAnswers: ['Armenien', 'Armenia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'az', answer: 'Aserbaidschan', acceptedAnswers: ['Aserbaidschan', 'Azerbaijan'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'md', answer: 'Moldau', acceptedAnswers: ['Moldau', 'Moldawien', 'Republik Moldau', 'Moldova'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'mk', answer: 'Nordmazedonien', acceptedAnswers: ['Nordmazedonien', 'Mazedonien', 'North Macedonia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'me', answer: 'Montenegro', acceptedAnswers: ['Montenegro'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ba', answer: 'Bosnien und Herzegowina', acceptedAnswers: ['Bosnien und Herzegowina', 'Bosnien', 'Bosnien-Herzegowina', 'Bosnia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ec', answer: 'Ecuador', acceptedAnswers: ['Ecuador'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bo', answer: 'Bolivien', acceptedAnswers: ['Bolivien', 'Bolivia'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'py', answer: 'Paraguay', acceptedAnswers: ['Paraguay'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'cy', answer: 'Zypern', acceptedAnswers: ['Zypern', 'Cyprus'] },
      { points: 200, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'dj', answer: 'Dschibuti', acceptedAnswers: ['Dschibuti', 'Djibouti'] },
      // 300 PTS – Schwer & exotisch (12 Flaggen)
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'uz', answer: 'Usbekistan', acceptedAnswers: ['Usbekistan', 'Uzbekistan'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'kg', answer: 'Kirgisistan', acceptedAnswers: ['Kirgisistan', 'Kirgistan', 'Kyrgyzstan'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'tj', answer: 'Tadschikistan', acceptedAnswers: ['Tadschikistan', 'Tajikistan'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'mn', answer: 'Mongolei', acceptedAnswers: ['Mongolei', 'Mongolia'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'kh', answer: 'Kambodscha', acceptedAnswers: ['Kambodscha', 'Cambodia'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'la', answer: 'Laos', acceptedAnswers: ['Laos'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'mm', answer: 'Myanmar', acceptedAnswers: ['Myanmar', 'Birma', 'Burma'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bn', answer: 'Brunei', acceptedAnswers: ['Brunei', 'Brunei Darussalam'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bw', answer: 'Botswana', acceptedAnswers: ['Botswana', 'Botsuana'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'na', answer: 'Namibia', acceptedAnswers: ['Namibia'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'km', answer: 'Komoren', acceptedAnswers: ['Komoren', 'Die Komoren', 'Comoros'] },
      { points: 300, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'cv', answer: 'Kap Verde', acceptedAnswers: ['Kap Verde', 'Cabo Verde', 'Cape Verde'] },
      // 500 PTS – Absolutes Experten-Niveau (12 sehr seltene Flaggen)
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'tm', answer: 'Turkmenistan', acceptedAnswers: ['Turkmenistan'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'tl', answer: 'Osttimor', acceptedAnswers: ['Osttimor', 'Timor-Leste', 'East Timor'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'sz', answer: 'Eswatini', acceptedAnswers: ['Eswatini', 'Swasiland', 'Swaziland'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'ls', answer: 'Lesotho', acceptedAnswers: ['Lesotho'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'sr', answer: 'Suriname', acceptedAnswers: ['Suriname', 'Surinam'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'gy', answer: 'Guyana', acceptedAnswers: ['Guyana'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'bz', answer: 'Belize', acceptedAnswers: ['Belize'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'dm', answer: 'Dominica', acceptedAnswers: ['Dominica'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'lc', answer: 'St. Lucia', acceptedAnswers: ['St. Lucia', 'Saint Lucia', 'Sankt Lucia'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'pw', answer: 'Palau', acceptedAnswers: ['Palau'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'st', answer: 'São Tomé und Príncipe', acceptedAnswers: ['São Tomé und Príncipe', 'Sao Tome und Principe', 'Sao Tome'] },
      { points: 500, prompt: 'Zu welchem Land gehört diese Flagge?', flagCode: 'vu', answer: 'Vanuatu', acceptedAnswers: ['Vanuatu'] },
    ],
  },
  {
    id: 'cat_historische_krimis',
    name: 'Historische Krimis',
    questions: [
      // 100 PTS – Bekannte Klassiker (Buch & Film/Serie)
      { points: 100, prompt: 'Wie heißt der berühmte britische Meisterdetektiv aus der Londoner Baker Street 221B?', answer: 'Sherlock Holmes', acceptedAnswers: ['Sherlock Holmes', 'Holmes'] },
      { points: 100, prompt: 'Welche britische Autorin schrieb „Mord im Orient-Express“ und „Tod auf dem Nil“?', answer: 'Agatha Christie', acceptedAnswers: ['Agatha Christie', 'Christie'] },
      { points: 100, prompt: 'In welcher deutschen Krimiserie ermittelt Gereon Rath im Berlin der späten 1920er-Jahre?', answer: 'Babylon Berlin', acceptedAnswers: ['Babylon Berlin'] },
      { points: 100, prompt: 'Wie heißt der belgische Meisterdetektiv mit gezwirbeltem Schnurrbart von Agatha Christie?', answer: 'Hercule Poirot', acceptedAnswers: ['Hercule Poirot', 'Poirot'] },
      { points: 100, prompt: 'In welchem historischen Kriminalroman von Umberto Eco geschehen rätselhafte Morde in einem mittelalterlichen Kloster?', answer: 'Der Name der Rose', acceptedAnswers: ['Der Name der Rose', 'Name der Rose'] },
      { points: 100, prompt: 'Welche erfolgreiche britische Gangster- und Krimiserie spielt in Birmingham nach dem Ersten Weltkrieg?', answer: 'Peaky Blinders', acceptedAnswers: ['Peaky Blinders'] },
      // 200 PTS – Mittelschwer (Romane & Klassiker)
      { points: 200, prompt: 'Wie heißt der berühmte Sherlock-Holmes-Roman über einen unheimlichen Geisterhund im Dartmoor?', answer: 'Der Hund von Baskerville', acceptedAnswers: ['Der Hund von Baskerville', 'Der Hund der Baskervilles', 'Hund von Baskerville'] },
      { points: 200, prompt: 'Wie heißt die scharfsinnige ältere Hobby-Ermittlerin aus dem Dorf St. Mary Mead von Agatha Christie?', answer: 'Miss Marple', acceptedAnswers: ['Miss Marple', 'Jane Marple', 'Marple'] },
      { points: 200, prompt: 'Welcher deutsche Autor verfasste die Gereon-Rath-Romane, die als Vorlage für „Babylon Berlin“ dienen?', answer: 'Volker Kutscher', acceptedAnswers: ['Volker Kutscher', 'Kutscher'] },
      { points: 200, prompt: 'Wie heißt der historische Roman von Patrick Süskind über den Mörder Jean-Baptiste Grenouille im Paris des 18. Jahrhunderts?', answer: 'Das Parfum', acceptedAnswers: ['Das Parfum', 'Parfum'] },
      { points: 200, prompt: 'Wie nennt man den berüchtigten, nie gefassten Serienmörder aus dem Londoner Stadtteil Whitechapel im Jahr 1888?', answer: 'Jack the Ripper', acceptedAnswers: ['Jack the Ripper'] },
      { points: 200, prompt: 'Wie heißt Fritz Langs berühmter deutscher Krimi-Klassiker aus dem Jahr 1931 mit Peter Lorre?', answer: 'M – Eine Stadt sucht einen Mörder', acceptedAnswers: ['M – Eine Stadt sucht einen Mörder', 'M - Eine Stadt sucht einen Mörder', 'Eine Stadt sucht einen Mörder', 'M'] },
      // 300 PTS – Anspruchsvolle Literatur & Filmgeschichte
      { points: 300, prompt: 'Wie heißt der scharfsinnige Franziskanermönch, der in „Der Name der Rose“ die Mordserie aufklärt?', answer: 'William von Baskerville', acceptedAnswers: ['William von Baskerville', 'Bruder William', 'William'] },
      { points: 300, prompt: 'Welche Kurzgeschichte von Edgar Allan Poe aus dem Jahr 1841 gilt als erste moderne Detektivgeschichte der Welt?', answer: 'Die Morde in der Rue Morgue', acceptedAnswers: ['Die Morde in der Rue Morgue', 'Der Doppelmord in der Rue Morgue', 'Rue Morgue'] },
      { points: 300, prompt: 'Wie heißt der berühmte Film-Noir-Klassiker aus dem Nachkriegs-Wien von 1949 mit Orson Welles als Harry Lime?', answer: 'Der dritte Mann', acceptedAnswers: ['Der dritte Mann', 'The Third Man'] },
      { points: 300, prompt: 'Wie heißt Roman Polańskis legendärer Neo-Noir-Krimi von 1974 über einen Wasserskandal im Los Angeles der 1930er-Jahre?', answer: 'Chinatown', acceptedAnswers: ['Chinatown'] },
      { points: 300, prompt: 'Wie heißt der hartgesottene Privatdetektiv in Dashiell Hammetts Roman „Der Malteser Falke“?', answer: 'Sam Spade', acceptedAnswers: ['Sam Spade', 'Spade'] },
      { points: 300, prompt: 'Wie heißt der berühmte zynische Privatdetektiv des Autors Raymond Chandler (z. B. in „Der große Schlaf“)?', answer: 'Philip Marlowe', acceptedAnswers: ['Philip Marlowe', 'Marlowe'] },
      // 500 PTS – Expertenwissen
      { points: 500, prompt: 'Wie heißt der blinde ehemalige Bibliothekar, der in „Der Name der Rose“ das vergiftete Buch versteckt?', answer: 'Jorge von Burgos', acceptedAnswers: ['Jorge von Burgos', 'Jorge'] },
      { points: 500, prompt: 'Wie heißt der Pariser Privatdetektiv von Edgar Allan Poe, der als Urvater aller literarischen Ermittler gilt?', answer: 'Auguste Dupin', acceptedAnswers: ['Auguste Dupin', 'C. Auguste Dupin', 'Dupin'] },
      { points: 500, prompt: 'Wie heißt der mittelalterliche Benediktinermönch und Hobbydetektiv in den historischen Krimis von Ellis Peters?', answer: 'Bruder Cadfael', acceptedAnswers: ['Bruder Cadfael', 'Cadfael'] },
      { points: 500, prompt: 'Wie heißt Fritz Langs berühmter Stummfilm-Krimi aus dem Jahr 1922 um einen genialen Verbrecher und Hypnotiseur?', answer: 'Dr. Mabuse, der Spieler', acceptedAnswers: ['Dr. Mabuse, der Spieler', 'Dr. Mabuse', 'Doktor Mabuse'] },
      { points: 500, prompt: 'Welcher Regisseur inszenierte 1941 den Film-Noir-Klassiker „Die Spur des Falken“ mit Humphrey Bogart?', answer: 'John Huston', acceptedAnswers: ['John Huston', 'Huston'] },
      { points: 500, prompt: 'Welcher Schweizer Schriftsteller verfasste 1958 das Drehbuch zum Krimi-Klassiker „Es geschah am hellichten Tag“?', answer: 'Friedrich Dürrenmatt', acceptedAnswers: ['Friedrich Dürrenmatt', 'Dürrenmatt', 'Duerrenmatt'] },
    ],
  },
  {
    id: 'cat_personen',
    name: 'Wer ist diese Person?',
    questions: [
      // 100 PTS – Weltstars (sofort erkennbar, geprüfte Porträts)
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Cristiano_Ronaldo_2018.jpg/500px-Cristiano_Ronaldo_2018.jpg', answer: 'Cristiano Ronaldo', acceptedAnswers: ['Cristiano Ronaldo', 'Ronaldo', 'CR7'] },
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Lionel-Messi-Argentina-2022-FIFA-World-Cup.jpg/500px-Lionel-Messi-Argentina-2022-FIFA-World-Cup.jpg', answer: 'Lionel Messi', acceptedAnswers: ['Lionel Messi', 'Messi'] },
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Taylor_Swift_2019_by_Glenn_Francis_(cropped).jpg/500px-Taylor_Swift_2019_by_Glenn_Francis_(cropped).jpg', answer: 'Taylor Swift', acceptedAnswers: ['Taylor Swift', 'Swift'] },
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Albert_Einstein_1921_by_F_Schmutzer.jpg/500px-Albert_Einstein_1921_by_F_Schmutzer.jpg', answer: 'Albert Einstein', acceptedAnswers: ['Albert Einstein', 'Einstein'] },
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Leonardo_Dicaprio_Cannes_2019.jpg/500px-Leonardo_Dicaprio_Cannes_2019.jpg', answer: 'Leonardo DiCaprio', acceptedAnswers: ['Leonardo DiCaprio', 'DiCaprio'] },
      { points: 100, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Angela_Merkel_2019_(cropped).jpg/500px-Angela_Merkel_2019_(cropped).jpg', answer: 'Angela Merkel', acceptedAnswers: ['Angela Merkel', 'Merkel'] },
      // 200 PTS – Sehr bekannt
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Keanu_Reeves_2019_(cropped).jpg/500px-Keanu_Reeves_2019_(cropped).jpg', answer: 'Keanu Reeves', acceptedAnswers: ['Keanu Reeves', 'Reeves'] },
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Thomas_M%C3%BCller_2022_(cropped).jpg/500px-Thomas_M%C3%BCller_2022_(cropped).jpg', answer: 'Thomas Müller', acceptedAnswers: ['Thomas Müller', 'Thomas Mueller', 'Müller', 'Mueller'] },
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Brad_Pitt_2019_by_Glenn_Francis_(cropped).jpg/500px-Brad_Pitt_2019_by_Glenn_Francis_(cropped).jpg', answer: 'Brad Pitt', acceptedAnswers: ['Brad Pitt', 'Pitt'] },
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Eminem_-_Concert_for_Valor_in_Washington%2C_D.C._Nov._11%2C_2014_%282%29_%28cropped%29.jpg/500px-Eminem_-_Concert_for_Valor_in_Washington%2C_D.C._Nov._11%2C_2014_%282%29_%28cropped%29.jpg', answer: 'Eminem', acceptedAnswers: ['Eminem', 'Marshall Mathers', 'Slim Shady'] },
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Beyonce_cropped.jpg/500px-Beyonce_cropped.jpg', answer: 'Beyoncé', acceptedAnswers: ['Beyoncé', 'Beyonce', 'Beyoncé Knowles'] },
      { points: 200, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Rihanna_Met_Gala_2014.jpg/500px-Rihanna_Met_Gala_2014.jpg', answer: 'Rihanna', acceptedAnswers: ['Rihanna'] },
      // 300 PTS – Bekannt, etwas kniffliger
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Kylian_Mbapp%C3%A9_2018.jpg/500px-Kylian_Mbapp%C3%A9_2018.jpg', answer: 'Kylian Mbappé', acceptedAnswers: ['Kylian Mbappé', 'Kylian Mbappe', 'Mbappé', 'Mbappe'] },
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Emma_Watson_2013.jpg/500px-Emma_Watson_2013.jpg', answer: 'Emma Watson', acceptedAnswers: ['Emma Watson', 'Watson'] },
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Ed_Sheeran-6886_%28cropped%29.jpg/500px-Ed_Sheeran-6886_%28cropped%29.jpg', answer: 'Ed Sheeran', acceptedAnswers: ['Ed Sheeran', 'Sheeran'] },
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/J%C3%BCrgen_Klopp.jpg/500px-J%C3%BCrgen_Klopp.jpg', answer: 'Jürgen Klopp', acceptedAnswers: ['Jürgen Klopp', 'Juergen Klopp', 'Klopp'] },
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Manuel_Neuer_2012_(cropped).jpg/500px-Manuel_Neuer_2012_(cropped).jpg', answer: 'Manuel Neuer', acceptedAnswers: ['Manuel Neuer', 'Neuer'] },
      { points: 300, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Robert_Downey_Jr._2014_Comic-Con.jpg/500px-Robert_Downey_Jr._2014_Comic-Con.jpg', answer: 'Robert Downey Jr.', acceptedAnswers: ['Robert Downey Jr.', 'Robert Downey Jr', 'Robert Downey', 'RDJ'] },
      // 500 PTS – Kenner & historische Persönlichkeiten
      { points: 500, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/Tesla_circa_1890.jpeg/500px-Tesla_circa_1890.jpeg', answer: 'Nikola Tesla', acceptedAnswers: ['Nikola Tesla', 'Tesla'] },
      { points: 500, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Marie_Curie_c._1920s.jpg/500px-Marie_Curie_c._1920s.jpg', answer: 'Marie Curie', acceptedAnswers: ['Marie Curie', 'Curie'] },
      { points: 500, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Ada_Lovelace.jpg/500px-Ada_Lovelace.jpg', answer: 'Ada Lovelace', acceptedAnswers: ['Ada Lovelace', 'Lovelace'] },
      { points: 500, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Cillian_Murphy-2014.jpg/500px-Cillian_Murphy-2014.jpg', answer: 'Cillian Murphy', acceptedAnswers: ['Cillian Murphy', 'Murphy'] },
      { points: 500, prompt: 'Wer ist diese Person?', imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Billie_Eilish_2019_by_Glenn_Francis.jpg/500px-Billie_Eilish_2019_by_Glenn_Francis.jpg', answer: 'Billie Eilish', acceptedAnswers: ['Billie Eilish', 'Eilish'] },
    ],
  },
  {
    id: 'cat_abkuerzungen',
    name: 'Abkürzungen',
    questions: [
      // 100 PTS – Alltag
      { points: 100, prompt: 'Wofür steht die Abkürzung „z. B.“?', answer: 'zum Beispiel', acceptedAnswers: ['zum Beispiel', 'z.b.'] },
      { points: 100, prompt: 'Wofür steht die Abkürzung „usw.“?', answer: 'und so weiter', acceptedAnswers: ['und so weiter'] },
      { points: 100, prompt: 'Wofür steht die Abkürzung „ca.“?', answer: 'circa', acceptedAnswers: ['circa', 'zirka', 'ungefähr'] },
      { points: 100, prompt: 'Wofür steht die Abkürzung „vgl.“?', answer: 'vergleiche', acceptedAnswers: ['vergleiche'] },
      { points: 100, prompt: 'Wofür steht „d. h.“?', answer: 'das heißt', acceptedAnswers: ['das heißt', 'das heisst', 'das heist'] },
      { points: 100, prompt: 'Wofür steht „bzw.“?', answer: 'beziehungsweise', acceptedAnswers: ['beziehungsweise'] },
      // 200 PTS – Geläufig
      { points: 200, prompt: 'Wofür steht die Abkürzung „inkl.“?', answer: 'inklusive', acceptedAnswers: ['inklusive', 'einschließlich'] },
      { points: 200, prompt: 'Wofür steht „PKW“?', answer: 'Personenkraftwagen', acceptedAnswers: ['Personenkraftwagen'] },
      { points: 200, prompt: 'Wofür steht die Abkürzung „AGB“?', answer: 'Allgemeine Geschäftsbedingungen', acceptedAnswers: ['Allgemeine Geschäftsbedingungen', 'Allgemeine Geschaeftsbedingungen'] },
      { points: 200, prompt: 'Wofür steht „PDF“ bei Dokumenten?', answer: 'Portable Document Format', acceptedAnswers: ['Portable Document Format'] },
      { points: 200, prompt: 'Wofür steht „PIN“ bei einer Bankkarte?', answer: 'Personal Identification Number', acceptedAnswers: ['Personal Identification Number', 'Persönliche Identifikationsnummer', 'Persoenliche Identifikationsnummer'] },
      { points: 200, prompt: 'Wofür steht „USB“?', answer: 'Universal Serial Bus', acceptedAnswers: ['Universal Serial Bus'] },
      // 300 PTS – Mittel bis schwer
      { points: 300, prompt: 'Wofür steht die Abkürzung „FAQ“ im Internet?', answer: 'Frequently Asked Questions', acceptedAnswers: ['Frequently Asked Questions', 'Häufig gestellte Fragen', 'Haeufig gestellte Fragen'] },
      { points: 300, prompt: 'Wofür steht „WLAN“?', answer: 'Wireless Local Area Network', acceptedAnswers: ['Wireless Local Area Network', 'Drahtloses lokales Netzwerk'] },
      { points: 300, prompt: 'Wofür steht „GPS“?', answer: 'Global Positioning System', acceptedAnswers: ['Global Positioning System'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „u. a. m.“?', answer: 'und anderes mehr', acceptedAnswers: ['und anderes mehr', 'und ähnliches mehr'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „o. Ä.“?', answer: 'oder Ähnliches', acceptedAnswers: ['oder Ähnliches', 'oder Aehnliches', 'oder ähnliches'] },
      { points: 300, prompt: 'Wofür steht „NATO“ auf Deutsch oder Englisch?', answer: 'North Atlantic Treaty Organization', acceptedAnswers: ['North Atlantic Treaty Organization', 'Nordatlantikpakt', 'Organisation des Nordatlantikvertrags'] },
      // 500 PTS – Lateinisch & Experten
      { points: 500, prompt: 'Wofür steht die mathematisch-lateinische Abkürzung „q. e. d.“ (ausgeschrieben)?', answer: 'quod erat demonstrandum', acceptedAnswers: ['quod erat demonstrandum', 'was zu beweisen war'] },
      { points: 500, prompt: 'Wofür steht die akademische Zeitangabe „c. t.“ bei Vorlesungen?', answer: 'cum tempore', acceptedAnswers: ['cum tempore', 'mit akademischem Viertel'] },
      { points: 500, prompt: 'Wofür steht die lateinische Abkürzung „i. e.“ (ausgeschrieben)?', answer: 'id est', acceptedAnswers: ['id est', 'das heißt', 'das ist'] },
      { points: 500, prompt: 'Wofür steht die Abkürzung „N. N.“ in Programmen oder Verzeichnissen?', answer: 'nomen nescio', acceptedAnswers: ['nomen nescio', 'nomen nominandum', 'Name unbekannt'] },
      { points: 500, prompt: 'Wofür steht der Zusatz „a. D.“ bei ehemaligen Beamten oder Offizieren?', answer: 'außer Dienst', acceptedAnswers: ['außer Dienst', 'ausser Dienst'] },
      { points: 500, prompt: 'Wofür steht die Abkürzung „m. W.“ im Schriftdeutsch?', answer: 'meines Wissens', acceptedAnswers: ['meines Wissens'] },
    ],
  },
  {
    id: 'cat_geografie',
    name: 'Geografie',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Frankreich?', answer: 'Paris', acceptedAnswers: ['Paris'] },
      { points: 100, prompt: 'Auf welchem Kontinent liegt Brasilien?', answer: 'Südamerika', acceptedAnswers: ['Südamerika', 'Suedamerika'] },
      { points: 100, prompt: 'Welcher ist der größte Ozean der Erde?', answer: 'Pazifik', acceptedAnswers: ['Pazifik', 'Pazifischer Ozean', 'Stiller Ozean'] },
      { points: 100, prompt: 'Welcher Fluss fließt durch London?', answer: 'Themse', acceptedAnswers: ['Themse', 'Thames', 'Die Themse'] },
      { points: 100, prompt: 'Auf welchem Kontinent liegt Ägypten größtenteils?', answer: 'Afrika', acceptedAnswers: ['Afrika'] },
      { points: 100, prompt: 'Wie heißt der höchste Berg Deutschlands?', answer: 'Zugspitze', acceptedAnswers: ['Zugspitze', 'Die Zugspitze'] },
      // 200 PTS
      { points: 200, prompt: 'Welcher Fluss fließt direkt durch Wien, Budapest und Belgrad?', answer: 'Donau', acceptedAnswers: ['Donau', 'Die Donau'] },
      { points: 200, prompt: 'Wie heißt die größte Insel der Welt?', answer: 'Grönland', acceptedAnswers: ['Grönland', 'Groenland', 'Greenland'] },
      { points: 200, prompt: 'Welches Gebirge liegt zwischen Frankreich und Spanien?', answer: 'Pyrenäen', acceptedAnswers: ['Pyrenäen', 'Pyrenaeen', 'Die Pyrenäen'] },
      { points: 200, prompt: 'Welche Wüste ist die größte heiße Wüste der Erde?', answer: 'Sahara', acceptedAnswers: ['Sahara', 'Die Sahara'] },
      { points: 200, prompt: 'Welches Meer liegt zwischen Europa und Afrika?', answer: 'Mittelmeer', acceptedAnswers: ['Mittelmeer', 'Das Mittelmeer'] },
      { points: 200, prompt: 'Welcher Fluss mündet bei Hamburg in die Nordsee?', answer: 'Elbe', acceptedAnswers: ['Elbe', 'Die Elbe'] },
      // 300 PTS
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Australien?', answer: 'Canberra', acceptedAnswers: ['Canberra'] },
      { points: 300, prompt: 'In welchem Land liegt die antike Felsenstadt Petra?', answer: 'Jordanien', acceptedAnswers: ['Jordanien'] },
      { points: 300, prompt: 'Welches Land besitzt die längste Küstenlinie der Welt?', answer: 'Kanada', acceptedAnswers: ['Kanada', 'Canada'] },
      { points: 300, prompt: 'Welche Meerenge trennt Spanien von Marokko?', answer: 'Straße von Gibraltar', acceptedAnswers: ['Straße von Gibraltar', 'Strasse von Gibraltar', 'Gibraltar'] },
      { points: 300, prompt: 'Wie heißt der tiefste bekannte See der Welt?', answer: 'Baikalsee', acceptedAnswers: ['Baikalsee', 'Baikal'] },
      { points: 300, prompt: 'Wie heißt der tiefste Punkt der Ozeane im Westpazifik?', answer: 'Marianengraben', acceptedAnswers: ['Marianengraben', 'Challengertief'] },
      // 500 PTS
      { points: 500, prompt: 'Wie heißt das größte Binnenland der Erde ohne Zugang zu einem Weltmeer?', answer: 'Kasachstan', acceptedAnswers: ['Kasachstan', 'Kazakhstan'] },
      { points: 500, prompt: 'Welcher Fluss bildet einen Großteil der Grenze zwischen den USA und Mexiko?', answer: 'Rio Grande', acceptedAnswers: ['Rio Grande', 'Río Bravo'] },
      { points: 500, prompt: 'Wie heißt die Meerenge zwischen Russland und Alaska?', answer: 'Beringstraße', acceptedAnswers: ['Beringstraße', 'Beringstrasse', 'Bering Strait'] },
      { points: 500, prompt: 'Welcher afrikanische Staat liegt vollständig als Enklave innerhalb Südafrikas?', answer: 'Lesotho', acceptedAnswers: ['Lesotho'] },
      { points: 500, prompt: 'Wie heißt der höchste Wasserfall der Welt in Venezuela?', answer: 'Salto Ángel', acceptedAnswers: ['Salto Ángel', 'Salto Angel', 'Angel Falls'] },
      { points: 500, prompt: 'Welche Wüste im Norden Chiles gilt als die trockenste nicht-polare Wüste der Erde?', answer: 'Atacama', acceptedAnswers: ['Atacama', 'Atacama-Wüste', 'Atacamawüste'] },
    ],
  },
  {
    id: 'cat_film_serien',
    name: 'Film & Serien',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt der Zauberlehrling mit der Blitz-Narbe auf der Stirn?', answer: 'Harry Potter', acceptedAnswers: ['Harry Potter', 'Potter'] },
      { points: 100, prompt: 'Wie heißt der Cowboy aus „Toy Story“?', answer: 'Woody', acceptedAnswers: ['Woody', 'Sheriff Woody'] },
      { points: 100, prompt: 'Wie heißt der kleine Clownfisch, der in einem Disney-Pixar-Film gesucht wird?', answer: 'Nemo', acceptedAnswers: ['Nemo'] },
      { points: 100, prompt: 'Welcher Superheld schwingt an Spinnennetzen durch New York?', answer: 'Spider-Man', acceptedAnswers: ['Spider-Man', 'Spiderman', 'Peter Parker'] },
      { points: 100, prompt: 'Wie heißt der grüne Oger aus der bekannten DreamWorks-Filmreihe?', answer: 'Shrek', acceptedAnswers: ['Shrek'] },
      { points: 100, prompt: 'Wie heißt der Löwenjunge aus „Der König der Löwen“?', answer: 'Simba', acceptedAnswers: ['Simba'] },
      // 200 PTS
      { points: 200, prompt: 'In welcher fiktiven Stadt lebt die gelbe Familie Simpson?', answer: 'Springfield', acceptedAnswers: ['Springfield'] },
      { points: 200, prompt: 'Wie heißt die Heimatwelt der blauen Na’vi in „Avatar“?', answer: 'Pandora', acceptedAnswers: ['Pandora'] },
      { points: 200, prompt: 'Wie heißt der sprechende Schneemann aus „Die Eiskönigin“?', answer: 'Olaf', acceptedAnswers: ['Olaf'] },
      { points: 200, prompt: 'Welche Netflix-Serie dreht sich um ein rotes Masken-Team bei einem Überfall auf die spanische Banknotendruckerei?', answer: 'Haus des Geldes', acceptedAnswers: ['Haus des Geldes', 'La Casa de Papel', 'Money Heist'] },
      { points: 200, prompt: 'Wie heißt der verrückte Piratenkapitän aus „Fluch der Karibik“?', answer: 'Jack Sparrow', acceptedAnswers: ['Jack Sparrow', 'Captain Jack Sparrow'] },
      { points: 200, prompt: 'In welcher Serie verschwinden Kinder im fiktiven Ort Hawkins?', answer: 'Stranger Things', acceptedAnswers: ['Stranger Things'] },
      // 300 PTS
      { points: 300, prompt: 'Wie heißt der Regisseur von „Inception“, „Interstellar“ und „Oppenheimer“?', answer: 'Christopher Nolan', acceptedAnswers: ['Christopher Nolan', 'Nolan'] },
      { points: 300, prompt: 'Wie heißt der Deckname von Walter White in „Breaking Bad“?', answer: 'Heisenberg', acceptedAnswers: ['Heisenberg'] },
      { points: 300, prompt: 'Wer komponierte die Filmmusik zu „Der König der Löwen“ und „Inception“?', answer: 'Hans Zimmer', acceptedAnswers: ['Hans Zimmer', 'Zimmer'] },
      { points: 300, prompt: 'In welcher Serie kämpfen Häuser wie Stark und Lannister um den Eisernen Thron?', answer: 'Game of Thrones', acceptedAnswers: ['Game of Thrones', 'Das Lied von Eis und Feuer'] },
      { points: 300, prompt: 'Welcher Regisseur schuf „Pulp Fiction“ und „Django Unchained“?', answer: 'Quentin Tarantino', acceptedAnswers: ['Quentin Tarantino', 'Tarantino'] },
      { points: 300, prompt: 'Wie heißt der fiktive Staat in „Black Panther“?', answer: 'Wakanda', acceptedAnswers: ['Wakanda'] },
      // 500 PTS
      { points: 500, prompt: 'Welcher Film gewann 2020 als erster nicht-englischsprachiger Film den Oscar für den besten Film?', answer: 'Parasite', acceptedAnswers: ['Parasite', 'Gisaengchung'] },
      { points: 500, prompt: 'In welchem Jahr erschien der allererste „Star Wars“-Film im Kino?', answer: '1977', acceptedAnswers: ['1977'] },
      { points: 500, prompt: 'Welcher Film von Studio Ghibli gewann 2003 den Oscar als bester Animationsfilm?', answer: 'Chihiros Reise ins Zauberland', acceptedAnswers: ['Chihiros Reise ins Zauberland', 'Spirited Away', 'Chihiro'] },
      { points: 500, prompt: 'Wie heißt der Wüstenplanet, auf dem „Dune“ hauptsächlich spielt?', answer: 'Arrakis', acceptedAnswers: ['Arrakis'] },
      { points: 500, prompt: 'Wie heißt der japanische Regisseur des Klassikers „Die sieben Samurai“?', answer: 'Akira Kurosawa', acceptedAnswers: ['Akira Kurosawa', 'Kurosawa'] },
      { points: 500, prompt: 'Wer führte Regie bei dem Sci-Fi-Klassiker „2001: Odyssee im Weltraum“?', answer: 'Stanley Kubrick', acceptedAnswers: ['Stanley Kubrick', 'Kubrick'] },
    ],
  },
  {
    id: 'cat_sport',
    name: 'Sport',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie viele Spieler einer Fußballmannschaft stehen regulär gleichzeitig auf dem Feld?', answer: '11', acceptedAnswers: ['11', 'elf'] },
      { points: 100, prompt: 'Wie viele Ringe zeigt das olympische Symbol?', answer: '5', acceptedAnswers: ['5', 'fünf', 'fuenf'] },
      { points: 100, prompt: 'Wie lange dauert ein reguläres Fußballspiel ohne Nachspielzeit (in Minuten)?', answer: '90', acceptedAnswers: ['90', '90 minuten', 'neunzig'] },
      { points: 100, prompt: 'Welche Farbe hat die Karte für einen direkten Platzverweis im Fußball?', answer: 'Rot', acceptedAnswers: ['Rot', 'Rote Karte'] },
      { points: 100, prompt: 'Wie heißt das berühmteste und älteste Radrennen Frankreichs?', answer: 'Tour de France', acceptedAnswers: ['Tour de France', 'TourdeFrance'] },
      { points: 100, prompt: 'Wie heißt der Sprinter, der den 100-Meter-Weltrekord von 9,58 Sekunden hält?', answer: 'Usain Bolt', acceptedAnswers: ['Usain Bolt', 'Bolt'] },
      // 200 PTS
      { points: 200, prompt: 'In welcher Sportart gibt es vier „Grand Slam“-Turniere pro Jahr?', answer: 'Tennis', acceptedAnswers: ['Tennis', 'Golf'] },
      { points: 200, prompt: 'In welcher Sportart wird der „Super Bowl“ ausgetragen?', answer: 'American Football', acceptedAnswers: ['American Football', 'Football'] },
      { points: 200, prompt: 'Wie viele Spieler stehen beim Volleyball pro Team gleichzeitig auf dem Feld?', answer: '6', acceptedAnswers: ['6', 'sechs'] },
      { points: 200, prompt: 'Wie heißt das berühmte Rasen-Tennisturnier in London?', answer: 'Wimbledon', acceptedAnswers: ['Wimbledon'] },
      { points: 200, prompt: 'Wie viele Minuten dauert ein reguläres Eishockey-Drittel?', answer: '20', acceptedAnswers: ['20', 'zwanzig', '20 minuten'] },
      { points: 200, prompt: 'Wie viele Punkte bringt ein Treffer von hinter der Drei-Punkte-Linie im Basketball?', answer: '3', acceptedAnswers: ['3', 'drei'] },
      // 300 PTS
      { points: 300, prompt: 'Welches Land gewann die erste Fußball-Weltmeisterschaft im Jahr 1930?', answer: 'Uruguay', acceptedAnswers: ['Uruguay'] },
      { points: 300, prompt: 'In welcher Stadt fanden die Olympischen Sommerspiele 2024 statt?', answer: 'Paris', acceptedAnswers: ['Paris'] },
      { points: 300, prompt: 'Wer führte Argentinien 2022 in Katar als Kapitän zum WM-Titel?', answer: 'Lionel Messi', acceptedAnswers: ['Lionel Messi', 'Messi'] },
      { points: 300, prompt: 'Welches Land gewann die meisten Fußball-Weltmeisterschaften der Herren insgesamt?', answer: 'Brasilien', acceptedAnswers: ['Brasilien', 'Brazil'] },
      { points: 300, prompt: 'Wie nennt man es beim Golf, wenn man ein Loch mit genau einem Schlag einlocht?', answer: 'Hole-in-One', acceptedAnswers: ['Hole-in-One', 'Hole in One', 'Ass'] },
      { points: 300, prompt: 'Wie heißt die höchste Basketball-Profiliga in Nordamerika?', answer: 'NBA', acceptedAnswers: ['NBA', 'National Basketball Association'] },
      // 500 PTS
      { points: 500, prompt: 'Wie viele Meter beträgt die exakte offizielle Distanz eines Marathonlaufs?', answer: '42195', acceptedAnswers: ['42195', '42.195', '42,195', '42195 meter', '42,195 km', '42.195 km', '42195m'] },
      { points: 500, prompt: 'Wie viele Punkte beträgt ein reguläres Maximum Break in einem einzelnen Snooker-Frame?', answer: '147', acceptedAnswers: ['147'] },
      { points: 500, prompt: 'In welchem Jahr fand die erste offizielle FIFA Frauen-Fußball-Weltmeisterschaft statt?', answer: '1991', acceptedAnswers: ['1991'] },
      { points: 500, prompt: 'Wie heißt die von einem US-Hochspringer 1968 revolutionierte Rückwärts-Sprungtechnik?', answer: 'Fosbury-Flop', acceptedAnswers: ['Fosbury-Flop', 'Fosbury Flop'] },
      { points: 500, prompt: 'In welchem französischen Skiort fanden 1924 die allerersten Olympischen Winterspiele statt?', answer: 'Chamonix', acceptedAnswers: ['Chamonix'] },
      { points: 500, prompt: 'Welcher Leichtathlet gewann 1936 in Berlin vier olympische Goldmedaillen?', answer: 'Jesse Owens', acceptedAnswers: ['Jesse Owens', 'Owens'] },
    ],
  },
  {
    id: 'cat_wissenschaft',
    name: 'Wissenschaft',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Welches chemische Element hat das Symbol „O“?', answer: 'Sauerstoff', acceptedAnswers: ['Sauerstoff', 'Oxygen'] },
      { points: 100, prompt: 'Bei wie viel Grad Celsius gefriert Wasser unter Normaldruck?', answer: '0', acceptedAnswers: ['0', '0 grad', 'null', '0°C', '0 c'] },
      { points: 100, prompt: 'Wie lautet die chemische Formel für Wasser?', answer: 'H2O', acceptedAnswers: ['H2O', 'H₂O'] },
      { points: 100, prompt: 'Bei wie viel Grad Celsius siedet Wasser auf Meereshöhe?', answer: '100', acceptedAnswers: ['100', '100 grad', '100°C'] },
      { points: 100, prompt: 'Welches chemische Element hat die Ordnungszahl 1 im Periodensystem?', answer: 'Wasserstoff', acceptedAnswers: ['Wasserstoff', 'Hydrogen', 'H'] },
      { points: 100, prompt: 'Wie heißt die Einheit für die elektrische Spannung?', answer: 'Volt', acceptedAnswers: ['Volt'] },
      // 200 PTS
      { points: 200, prompt: 'Welches chemische Symbol steht für Gold?', answer: 'Au', acceptedAnswers: ['Au'] },
      { points: 200, prompt: 'Welches Metall ist bei Raumtemperatur flüssig?', answer: 'Quecksilber', acceptedAnswers: ['Quecksilber', 'Hg'] },
      { points: 200, prompt: 'Wer formulierte die allgemeine Relativitätstheorie?', answer: 'Albert Einstein', acceptedAnswers: ['Albert Einstein', 'Einstein'] },
      { points: 200, prompt: 'Welches Gas macht mit rund 78 % den größten Teil unserer Atemluft aus?', answer: 'Stickstoff', acceptedAnswers: ['Stickstoff', 'Nitrogen'] },
      { points: 200, prompt: 'Wie heißt das härteste natürlich vorkommende Mineral auf der Mohs-Skala?', answer: 'Diamant', acceptedAnswers: ['Diamant'] },
      { points: 200, prompt: 'Welches chemische Element hat das Symbol „Fe“?', answer: 'Eisen', acceptedAnswers: ['Eisen', 'Iron'] },
      // 300 PTS
      { points: 300, prompt: 'Welches Organ im menschlichen Körper produziert das Hormon Insulin?', answer: 'Bauchspeicheldrüse', acceptedAnswers: ['Bauchspeicheldrüse', 'Bauchspeicheldruese', 'Pankreas'] },
      { points: 300, prompt: 'Wie heißt die Maßeinheit für elektrischen Widerstand?', answer: 'Ohm', acceptedAnswers: ['Ohm'] },
      { points: 300, prompt: 'Wie nennt man das „Kraftwerk“ innerhalb einer biologischen Zelle?', answer: 'Mitochondrium', acceptedAnswers: ['Mitochondrium', 'Mitochondrien'] },
      { points: 300, prompt: 'Welcher pH-Wert gilt für reines Wasser bei Raumtemperatur als neutral?', answer: '7', acceptedAnswers: ['7', 'sieben'] },
      { points: 300, prompt: 'Wie nennt man den direkten Übergang eines Stoffes vom festen in den gasförmigen Zustand?', answer: 'Sublimation', acceptedAnswers: ['Sublimation', 'Sublimieren'] },
      { points: 300, prompt: 'Welches Edelgas bringt in Leuchtröhren klassischerweise ein rotes Licht hervor?', answer: 'Neon', acceptedAnswers: ['Neon'] },
      // 500 PTS
      { points: 500, prompt: 'Welcher russische Chemiker veröffentlichte 1869 das erste weithin anerkannte Periodensystem der Elemente?', answer: 'Dmitri Mendelejew', acceptedAnswers: ['Dmitri Mendelejew', 'Mendelejew', 'Mendeleev'] },
      { points: 500, prompt: 'Wie heißt die SI-Einheit der elektrischen Ladung?', answer: 'Coulomb', acceptedAnswers: ['Coulomb'] },
      { points: 500, prompt: 'Welches chemische Element besitzt im Periodensystem das Symbol „W“?', answer: 'Wolfram', acceptedAnswers: ['Wolfram', 'Tungsten'] },
      { points: 500, prompt: 'Wie heißt die SI-Einheit des physikalischen Drucks?', answer: 'Pascal', acceptedAnswers: ['Pascal'] },
      { points: 500, prompt: 'Welches chemische Element trägt das Symbol „K“?', answer: 'Kalium', acceptedAnswers: ['Kalium', 'Potassium'] },
      { points: 500, prompt: 'Wie heißt der Vorgang, bei dem Lösungsmittel durch eine halbdurchlässige Membran diffundiert?', answer: 'Osmose', acceptedAnswers: ['Osmose'] },
    ],
  },
  {
    id: 'cat_allgemeinwissen',
    name: 'Allgemeinwissen',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie viele Minuten hat eine halbe Stunde?', answer: '30', acceptedAnswers: ['30', 'dreißig', 'dreissig', '30 minuten'] },
      { points: 100, prompt: 'Wie viele Tage hat ein Schaltjahr?', answer: '366', acceptedAnswers: ['366'] },
      { points: 100, prompt: 'Wie viele Bundesländer hat Deutschland?', answer: '16', acceptedAnswers: ['16', 'sechzehn'] },
      { points: 100, prompt: 'Wie viele Monate im Jahr haben genau 31 Tage?', answer: '7', acceptedAnswers: ['7', 'sieben'] },
      { points: 100, prompt: 'Welche Farbe entsteht, wenn man Blau und Gelb mischt?', answer: 'Grün', acceptedAnswers: ['Grün', 'Gruen'] },
      { points: 100, prompt: 'Wie viele Felder hat ein klassisches Schachbrett?', answer: '64', acceptedAnswers: ['64', 'vierundsechzig'] },
      // 200 PTS
      { points: 200, prompt: 'Wie heißt die Währung, die in Großbritannien verwendet wird?', answer: 'Pfund', acceptedAnswers: ['Pfund', 'Britisches Pfund', 'Pfund Sterling', 'Pound'] },
      { points: 200, prompt: 'Wie viele Sekunden hat eine ganze Stunde?', answer: '3600', acceptedAnswers: ['3600', '3.600', '3600 sekunden'] },
      { points: 200, prompt: 'Wie viele Grad hat die Winkelsumme eines Dreiecks?', answer: '180', acceptedAnswers: ['180', '180 grad'] },
      { points: 200, prompt: 'In welchem Jahr fiel die Berliner Mauer?', answer: '1989', acceptedAnswers: ['1989'] },
      { points: 200, prompt: 'Wie heißt die kleinste anerkannte Hunderasse der Welt?', answer: 'Chihuahua', acceptedAnswers: ['Chihuahua'] },
      { points: 200, prompt: 'In welchem Land steht der schiefe Turm von Pisa?', answer: 'Italien', acceptedAnswers: ['Italien'] },
      // 300 PTS
      { points: 300, prompt: 'Aus welchem Land stammt ursprünglich die Erfindung des Kompasses?', answer: 'China', acceptedAnswers: ['China'] },
      { points: 300, prompt: 'Wie heißt das größte Binnengewässer der Erde (eigentlich ein Salzsee)?', answer: 'Kaspisches Meer', acceptedAnswers: ['Kaspisches Meer', 'Kaspisee'] },
      { points: 300, prompt: 'Wie heißt die Währung, die in der Schweiz genutzt wird?', answer: 'Schweizer Franken', acceptedAnswers: ['Schweizer Franken', 'Franken', 'CHF'] },
      { points: 300, prompt: 'Wie viele Zähne besitzt ein ausgewachsener Mensch normalerweise einschließlich Weisheitszähnen?', answer: '32', acceptedAnswers: ['32', 'zweiunddreißig', 'zweiunddreissig'] },
      { points: 300, prompt: 'In welcher Stadt findet jedes Jahr das berühmte Münchner Oktoberfest statt?', answer: 'München', acceptedAnswers: ['München', 'Muenchen'] },
      { points: 300, prompt: 'Wie heißt die römische Zahl für 500?', answer: 'D', acceptedAnswers: ['D'] },
      // 500 PTS
      { points: 500, prompt: 'Wie nennt man eine Zahl, die nur durch 1 und sich selbst teilbar ist und größer als 1 ist?', answer: 'Primzahl', acceptedAnswers: ['Primzahl'] },
      { points: 500, prompt: 'Welcher Kalender ersetzte 1582 in vielen Ländern den julianischen Kalender?', answer: 'Gregorianischer Kalender', acceptedAnswers: ['Gregorianischer Kalender', 'Gregorianisch'] },
      { points: 500, prompt: 'Wie viele Zeitzonen umfasst das Staatsgebiet von Frankreich inklusive seiner Überseegebiete?', answer: '12', acceptedAnswers: ['12', 'zwölf', 'zwoelf'] },
      { points: 500, prompt: 'In welchem Jahr wurde der Euro als Bargeld in zwölf europäischen Ländern eingeführt?', answer: '2002', acceptedAnswers: ['2002'] },
      { points: 500, prompt: 'Wie nennt man ein Vieleck mit genau zwölf Seiten?', answer: 'Zwölfeck', acceptedAnswers: ['Zwölfeck', 'Dodekagon', 'Zwoelfeck'] },
      { points: 500, prompt: 'Welches Land schenkte den USA 1886 die Freiheitsstatue?', answer: 'Frankreich', acceptedAnswers: ['Frankreich', 'France'] },
    ],
  },
  {
    id: 'cat_musik',
    name: 'Musik',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie viele Saiten hat eine klassische Standard-Gitarre?', answer: '6', acceptedAnswers: ['6', 'sechs'] },
      { points: 100, prompt: 'Wie viele Saiten hat eine klassische Violine (Geige)?', answer: '4', acceptedAnswers: ['4', 'vier'] },
      { points: 100, prompt: 'Wen nennt man den „King of Pop“?', answer: 'Michael Jackson', acceptedAnswers: ['Michael Jackson', 'Jackson'] },
      { points: 100, prompt: 'In welcher österreichischen Stadt wurde Wolfgang Amadeus Mozart geboren?', answer: 'Salzburg', acceptedAnswers: ['Salzburg'] },
      { points: 100, prompt: 'Aus welchem Land kommt die Popgruppe ABBA?', answer: 'Schweden', acceptedAnswers: ['Schweden'] },
      { points: 100, prompt: 'Welche britische Band sang den Welthit „Bohemian Rhapsody“?', answer: 'Queen', acceptedAnswers: ['Queen'] },
      // 200 PTS
      { points: 200, prompt: 'Wie heißt der Sänger der Band „Coldplay“?', answer: 'Chris Martin', acceptedAnswers: ['Chris Martin', 'Martin'] },
      { points: 200, prompt: 'Aus welcher Stadt stammen „The Beatles“?', answer: 'Liverpool', acceptedAnswers: ['Liverpool'] },
      { points: 200, prompt: 'Welche Band landete mit „Smells Like Teen Spirit“ einen Grunge-Welthit?', answer: 'Nirvana', acceptedAnswers: ['Nirvana'] },
      { points: 200, prompt: 'Welcher deutsche Komponist schrieb die „9. Sinfonie“ mit der „Ode an die Freude“?', answer: 'Ludwig van Beethoven', acceptedAnswers: ['Ludwig van Beethoven', 'Beethoven'] },
      { points: 200, prompt: 'Wie nennt man das Taktgerät, das Musikern das Tempo vorgibt?', answer: 'Metronom', acceptedAnswers: ['Metronom'] },
      { points: 200, prompt: 'Wie heißt das tiefste Streichinstrument im klassischen Orchester?', answer: 'Kontrabass', acceptedAnswers: ['Kontrabass', 'Bass'] },
      // 300 PTS
      { points: 300, prompt: 'Wie viele weiße Tasten besitzt ein modernes Standard-Klavier mit 88 Tasten?', answer: '52', acceptedAnswers: ['52', 'zweiundfünfzig', 'zweiundfuenfzig'] },
      { points: 300, prompt: 'Wie viele Halbtöne umfasst eine komplette Oktave?', answer: '12', acceptedAnswers: ['12', 'zwölf', 'zwoelf'] },
      { points: 300, prompt: 'Aus welchem Land stammt der Komponist Edvard Grieg?', answer: 'Norwegen', acceptedAnswers: ['Norwegen'] },
      { points: 300, prompt: 'Welcher französische Komponist schuf die Oper „Carmen“?', answer: 'Georges Bizet', acceptedAnswers: ['Georges Bizet', 'Bizet'] },
      { points: 300, prompt: 'Wie heißt die bekannteste sinfonische Dichtung von Bedřich Smetana über einen Fluss in Tschechien?', answer: 'Die Moldau', acceptedAnswers: ['Die Moldau', 'Moldau', 'Vltava'] },
      { points: 300, prompt: 'Welche Tonart gilt bei weißen Klaviertasten ab C ohne Vorzeichen als Grund-Durtonart?', answer: 'C-Dur', acceptedAnswers: ['C-Dur', 'C Dur', 'C'] },
      // 500 PTS
      { points: 500, prompt: 'Welcher französische Komponist schuf 1928 das Orchesterwerk „Boléro“?', answer: 'Maurice Ravel', acceptedAnswers: ['Maurice Ravel', 'Ravel'] },
      { points: 500, prompt: 'Wer schrieb das Libretto zu Mozarts Oper „Die Zauberflöte“?', answer: 'Emanuel Schikaneder', acceptedAnswers: ['Emanuel Schikaneder', 'Schikaneder'] },
      { points: 500, prompt: 'Wie viele Saiten hat eine klassische Doppelpedal-Konzert-Harfe normalerweise?', answer: '47', acceptedAnswers: ['47', 'siebenundvierzig'] },
      { points: 500, prompt: 'Von welchem romantischen Komponisten stammt der Klavierzyklus „Kinderszenen“ mit der „Träumerei“?', answer: 'Robert Schumann', acceptedAnswers: ['Robert Schumann', 'Schumann'] },
      { points: 500, prompt: 'Wie nennt man ein musikalisches Intervall von genau sieben Halbtönen (z. B. C bis G)?', answer: 'Quinte', acceptedAnswers: ['Quinte', 'Reine Quinte'] },
      { points: 500, prompt: 'Welcher Komponist schuf die berühmten „Goldberg-Variationen“?', answer: 'Johann Sebastian Bach', acceptedAnswers: ['Johann Sebastian Bach', 'Bach'] },
    ],
  },
  {
    id: 'cat_technik',
    name: 'Technik & Gaming',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt der rote Klempner mit Mütze aus den Nintendo-Spielen?', answer: 'Mario', acceptedAnswers: ['Mario', 'Super Mario'] },
      { points: 100, prompt: 'Welches Unternehmen entwickelte die PlayStation?', answer: 'Sony', acceptedAnswers: ['Sony'] },
      { points: 100, prompt: 'Welches Unternehmen stellt die Xbox-Spielkonsole her?', answer: 'Microsoft', acceptedAnswers: ['Microsoft'] },
      { points: 100, prompt: 'Wie heißt das gelbe Elektro-Pokémon aus der ersten Generation?', answer: 'Pikachu', acceptedAnswers: ['Pikachu'] },
      { points: 100, prompt: 'Wie heißt der Held mit grünem Gewand in „The Legend of Zelda“?', answer: 'Link', acceptedAnswers: ['Link'] },
      { points: 100, prompt: 'Wie heißt das Betriebssystem mit dem Pinguin „Tux“ als Maskottchen?', answer: 'Linux', acceptedAnswers: ['Linux'] },
      // 200 PTS
      { points: 200, prompt: 'Wofür steht die Abkürzung „CPU“ in einem Computer?', answer: 'Central Processing Unit', acceptedAnswers: ['Central Processing Unit', 'Zentraleinheit', 'Prozessor'] },
      { points: 200, prompt: 'Wie heißt die grüne Kreatur aus Minecraft, die beim Nähern explodiert?', answer: 'Creeper', acceptedAnswers: ['Creeper'] },
      { points: 200, prompt: 'Wofür steht „RAM“ im Computer?', answer: 'Random Access Memory', acceptedAnswers: ['Random Access Memory', 'Arbeitsspeicher'] },
      { points: 200, prompt: 'Wie viele Bits bilden zusammen genau ein klassisches Byte?', answer: '8', acceptedAnswers: ['8', 'acht'] },
      { points: 200, prompt: 'In welchem Jahr erschien das erste iPhone von Apple?', answer: '2007', acceptedAnswers: ['2007'] },
      { points: 200, prompt: 'In welchem Jahr erschien die erste Nintendo Switch?', answer: '2017', acceptedAnswers: ['2017'] },
      // 300 PTS
      { points: 300, prompt: 'Wofür steht die Abkürzung „HTML“ im Web?', answer: 'Hypertext Markup Language', acceptedAnswers: ['Hypertext Markup Language'] },
      { points: 300, prompt: 'Wie lautet der bürgerliche Name von Minecraft-Erfinder „Notch“?', answer: 'Markus Persson', acceptedAnswers: ['Markus Persson', 'Persson'] },
      { points: 300, prompt: 'Wofür steht „URL“ bei einer Internetadresse?', answer: 'Uniform Resource Locator', acceptedAnswers: ['Uniform Resource Locator'] },
      { points: 300, prompt: 'Welche Zahl steht im Binärsystem für die Dezimalzahl 5?', answer: '101', acceptedAnswers: ['101'] },
      { points: 300, prompt: 'Wie heißt der Standard-Port für unverschlüsseltes HTTP im Internet?', answer: '80', acceptedAnswers: ['80'] },
      { points: 300, prompt: 'Wofür steht die Dateierweiterung „PNG“ bei Bildern?', answer: 'Portable Network Graphics', acceptedAnswers: ['Portable Network Graphics'] },
      // 500 PTS
      { points: 500, prompt: 'Welcher deutsche Ingenieur baute 1941 mit der Z3 den ersten funktionsfähigen Digitalrechner der Welt?', answer: 'Konrad Zuse', acceptedAnswers: ['Konrad Zuse', 'Zuse'] },
      { points: 500, prompt: 'Welcher finnische Programmierer initiierte 1991 den Linux-Kernel?', answer: 'Linus Torvalds', acceptedAnswers: ['Linus Torvalds', 'Torvalds'] },
      { points: 500, prompt: 'Über welchen Standard-TCP-Port läuft verschlüsseltes HTTPS?', answer: '443', acceptedAnswers: ['443'] },
      { points: 500, prompt: 'Welchen dezimalen ASCII-Code besitzt der Großbuchstabe „A“?', answer: '65', acceptedAnswers: ['65'] },
      { points: 500, prompt: 'Wer entwickelte maßgeblich die Programmiersprache C und das Betriebssystem Unix mit?', answer: 'Dennis Ritchie', acceptedAnswers: ['Dennis Ritchie', 'Ritchie'] },
      { points: 500, prompt: 'Wie heißt das 1969 gestartete Forschungsnetz, das als Vorläufer des heutigen Internets gilt?', answer: 'ARPANET', acceptedAnswers: ['ARPANET', 'Arpanet'] },
    ],
  },
  {
    id: 'cat_geschichte',
    name: 'Geschichte',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'In welchem Land stehen die berühmten Pyramiden von Gizeh?', answer: 'Ägypten', acceptedAnswers: ['Ägypten', 'Aegypten'] },
      { points: 100, prompt: 'Wie hieß das Schiff, das 1912 auf seiner Jungfernfahrt sank?', answer: 'Titanic', acceptedAnswers: ['Titanic', 'RMS Titanic'] },
      { points: 100, prompt: 'In welchem Jahr landeten die ersten Menschen auf dem Mond?', answer: '1969', acceptedAnswers: ['1969'] },
      { points: 100, prompt: 'In welchem Jahr endete der Zweite Weltkrieg in Europa?', answer: '1945', acceptedAnswers: ['1945'] },
      { points: 100, prompt: 'In welchem Jahr wurde Deutschland wiedervereinigt?', answer: '1990', acceptedAnswers: ['1990'] },
      { points: 100, prompt: 'Welcher römische Feldherr wurde an den Iden des März ermordet?', answer: 'Julius Caesar', acceptedAnswers: ['Julius Caesar', 'Caesar', 'Cäsar', 'Julius Cäsar'] },
      // 200 PTS
      { points: 200, prompt: 'Wer entdeckte im Jahr 1492 Amerika im Auftrag Spaniens?', answer: 'Christoph Kolumbus', acceptedAnswers: ['Christoph Kolumbus', 'Kolumbus', 'Columbus', 'Christopher Columbus'] },
      { points: 200, prompt: 'Welcher Erfinder entwickelte in Mainz den modernen Buchdruck mit beweglichen Lettern?', answer: 'Johannes Gutenberg', acceptedAnswers: ['Johannes Gutenberg', 'Gutenberg'] },
      { points: 200, prompt: 'Wie hieß die letzte Pharaonin Ägyptens?', answer: 'Kleopatra', acceptedAnswers: ['Kleopatra', 'Cleopatra', 'Kleopatra VII'] },
      { points: 200, prompt: 'Wie hieß der erste Bundeskanzler der Bundesrepublik Deutschland?', answer: 'Konrad Adenauer', acceptedAnswers: ['Konrad Adenauer', 'Adenauer'] },
      { points: 200, prompt: 'In welchem Jahr begann der Erste Weltkrieg?', answer: '1914', acceptedAnswers: ['1914'] },
      { points: 200, prompt: 'Welcher Vulkan verschüttete im Jahr 79 n. Chr. die römische Stadt Pompeji?', answer: 'Vesuv', acceptedAnswers: ['Vesuv', 'Der Vesuv'] },
      // 300 PTS
      { points: 300, prompt: 'In welchem Jahr begann die Französische Revolution?', answer: '1789', acceptedAnswers: ['1789'] },
      { points: 300, prompt: 'Wie hieß die antike Handelsstadt in Nordafrika, die gegen Rom die Punischen Kriege führte?', answer: 'Karthago', acceptedAnswers: ['Karthago', 'Carthago'] },
      { points: 300, prompt: 'Welches antike Weltwunder war ein riesiger Leuchtturm in Ägypten?', answer: 'Leuchtturm von Alexandria', acceptedAnswers: ['Leuchtturm von Alexandria', 'Pharos', 'Alexandria'] },
      { points: 300, prompt: 'Welche römische Mauer trennte Nordengland vom Gebiet der Pikten?', answer: 'Hadrianswall', acceptedAnswers: ['Hadrianswall', 'Hadrians Wall', 'Wall des Hadrian'] },
      { points: 300, prompt: 'In welchem Jahr veröffentlichte Martin Luther der Überlieferung nach seine 95 Thesen?', answer: '1517', acceptedAnswers: ['1517'] },
      { points: 300, prompt: 'In welchem Jahr wurde der Vertrag von Versailles unterzeichnet?', answer: '1919', acceptedAnswers: ['1919'] },
      // 500 PTS
      { points: 500, prompt: 'In welchem Jahr beendete der Westfälische Frieden den Dreißigjährigen Krieg?', answer: '1648', acceptedAnswers: ['1648'] },
      { points: 500, prompt: 'In welchem Jahr unterzeichnete der englische König Johann Ohneland die Magna Carta?', answer: '1215', acceptedAnswers: ['1215'] },
      { points: 500, prompt: 'In welchem Jahr eroberten die Osmanen die Stadt Konstantinopel?', answer: '1453', acceptedAnswers: ['1453'] },
      { points: 500, prompt: 'In welchem Jahr nach Christus fand die berühmte Varusschlacht im Teutoburger Wald statt?', answer: '9', acceptedAnswers: ['9', '9 n. chr.', '9 n. chr', '9 n chr'] },
      { points: 500, prompt: 'In welchem Jahr wurde Karl der Große in Rom zum Kaiser gekrönt?', answer: '800', acceptedAnswers: ['800'] },
      { points: 500, prompt: 'In welchem Jahr fand die entscheidende Schlacht bei Waterloo statt?', answer: '1815', acceptedAnswers: ['1815'] },
    ],
  },
  {
    id: 'cat_essen',
    name: 'Essen & Trinken',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Aus welchem Land stammt ursprünglich die Pizza?', answer: 'Italien', acceptedAnswers: ['Italien'] },
      { points: 100, prompt: 'Was ist die Hauptzutat von Guacamole?', answer: 'Avocado', acceptedAnswers: ['Avocado', 'Avocados'] },
      { points: 100, prompt: 'Welches Gemüse gibt Pommes frites ihre Basis?', answer: 'Kartoffel', acceptedAnswers: ['Kartoffel', 'Kartoffeln'] },
      { points: 100, prompt: 'Aus welchem Getreide wird klassisches japanisches Sushi hauptsächlich gerollt?', answer: 'Reis', acceptedAnswers: ['Reis', 'Sushireis'] },
      { points: 100, prompt: 'Welche Frucht liefert die Grundlage für Rosinen?', answer: 'Weintraube', acceptedAnswers: ['Weintraube', 'Traube', 'Trauben', 'Weintrauben'] },
      { points: 100, prompt: 'Welches Getränk wird aus gemahlenen gerösteten Bohnen aufgebrüht?', answer: 'Kaffee', acceptedAnswers: ['Kaffee', 'Espresso'] },
      // 200 PTS
      { points: 200, prompt: 'Aus welcher Hülsenfrucht wird klassischer Hummus hergestellt?', answer: 'Kichererbse', acceptedAnswers: ['Kichererbse', 'Kichererbsen'] },
      { points: 200, prompt: 'Welcher Käse gehört traditionell auf eine echte Pizza Margherita?', answer: 'Mozzarella', acceptedAnswers: ['Mozzarella'] },
      { points: 200, prompt: 'Aus welcher Bohne wird Schokolade hergestellt?', answer: 'Kakaobohne', acceptedAnswers: ['Kakaobohne', 'Kakao', 'Kakaobohnen'] },
      { points: 200, prompt: 'Welche Nuss ist die Hauptzutat von echtem Marzipan?', answer: 'Mandel', acceptedAnswers: ['Mandel', 'Mandeln'] },
      { points: 200, prompt: 'Wie nennt man den japanischen Meerrettich, der oft zu Sushi gereicht wird?', answer: 'Wasabi', acceptedAnswers: ['Wasabi'] },
      { points: 200, prompt: 'Aus welchem Land stammt die spanische Reispfanne „Paella“?', answer: 'Spanien', acceptedAnswers: ['Spanien'] },
      // 300 PTS
      { points: 300, prompt: 'Welches Gewürz gilt als das teuerste der Welt?', answer: 'Safran', acceptedAnswers: ['Safran'] },
      { points: 300, prompt: 'Wie heißt das japanische Gericht aus dünn geschnittenem rohem Fisch ohne Reis?', answer: 'Sashimi', acceptedAnswers: ['Sashimi'] },
      { points: 300, prompt: 'Wie nennt man den japanischen Geschmackssinn für herzhaft-würzig (fünfte Geschmacksrichtung)?', answer: 'Umami', acceptedAnswers: ['Umami'] },
      { points: 300, prompt: 'Wie heißt der traditionelle weiße Salzlakenkäse aus Schafs- und Ziegenmilch im griechischen Bauernsalat?', answer: 'Feta', acceptedAnswers: ['Feta', 'Schafskäse'] },
      { points: 300, prompt: 'Welches berühmte italienische Gericht wird klassisch mit Guanciale, Ei, Pecorino und Pfeffer zubereitet?', answer: 'Carbonara', acceptedAnswers: ['Carbonara', 'Spaghetti Carbonara'] },
      { points: 300, prompt: 'Aus welcher Pflanze werden echte Kapern geerntet?', answer: 'Kapernstrauch', acceptedAnswers: ['Kapernstrauch', 'Kaper', 'Knospen'] },
      // 500 PTS
      { points: 500, prompt: 'In welcher italienischen Stadt liegt der Ursprung des Tiramisu laut gängigster Überlieferung?', answer: 'Treviso', acceptedAnswers: ['Treviso'] },
      { points: 500, prompt: 'Aus welcher französischen Hafenstadt stammt die berühmte Fischsuppe Bouillabaisse?', answer: 'Marseille', acceptedAnswers: ['Marseille'] },
      { points: 500, prompt: 'Aus den Blütenfäden welcher Pflanze wird echter Safran gewonnen?', answer: 'Krokus', acceptedAnswers: ['Krokus', 'Safrankrokus'] },
      { points: 500, prompt: 'Welcher kleine Fisch ist ein traditioneller Bestandteil der klassischen englischen Worcestersauce?', answer: 'Sardelle', acceptedAnswers: ['Sardelle', 'Sardellen', 'Anchovis'] },
      { points: 500, prompt: 'Wie heißt die mexikanische Schokoladen-Chili-Sauce zu herzhaften Gerichten?', answer: 'Mole', acceptedAnswers: ['Mole', 'Mole poblano'] },
      { points: 500, prompt: 'Wie nennt man den klassischen italienischen Blauschimmelkäse aus der Lombardei?', answer: 'Gorgonzola', acceptedAnswers: ['Gorgonzola'] },
    ],
  },
  {
    id: 'cat_natur',
    name: 'Natur & Tiere',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Welches ist das größte lebende Landsäugetier der Erde?', answer: 'Elefant', acceptedAnswers: ['Elefant', 'Afrikanischer Elefant'] },
      { points: 100, prompt: 'Wie viele Beine hat eine echte Spinne?', answer: '8', acceptedAnswers: ['8', 'acht'] },
      { points: 100, prompt: 'Welches ist das schnellste Landtier der Welt?', answer: 'Gepard', acceptedAnswers: ['Gepard'] },
      { points: 100, prompt: 'Welches Tier gilt wegen seines langen Halses als das höchste Landtier der Welt?', answer: 'Giraffe', acceptedAnswers: ['Giraffe'] },
      { points: 100, prompt: 'Welches Insekt produziert Honig?', answer: 'Biene', acceptedAnswers: ['Biene', 'Honigbiene', 'Bienen'] },
      { points: 100, prompt: 'Wie viele Beine hat eine Ameise oder ein anderes Insekt?', answer: '6', acceptedAnswers: ['6', 'sechs'] },
      // 200 PTS
      { points: 200, prompt: 'Wie viele Herzen besitzt ein Oktopus?', answer: '3', acceptedAnswers: ['3', 'drei'] },
      { points: 200, prompt: 'Welches ist das größte jemals lebende Tier der Erde?', answer: 'Blauwal', acceptedAnswers: ['Blauwal'] },
      { points: 200, prompt: 'Welches Säugetier kann tatsächlich aus eigener Kraft aktiv fliegen?', answer: 'Fledermaus', acceptedAnswers: ['Fledermaus', 'Fledermäuse', 'Flughund'] },
      { points: 200, prompt: 'Wie nennt man den Vorgang, bei dem Pflanzen mithilfe von Licht Zucker produzieren?', answer: 'Photosynthese', acceptedAnswers: ['Photosynthese', 'Fotosynthese'] },
      { points: 200, prompt: 'Welcher Vogel kann als einziger dauerhaft rückwärts fliegen?', answer: 'Kolibri', acceptedAnswers: ['Kolibri', 'Kolibris'] },
      { points: 200, prompt: 'Wie nennt man ein weibliches Pferd?', answer: 'Stute', acceptedAnswers: ['Stute'] },
      // 300 PTS
      { points: 300, prompt: 'Wie nennt man die Verwandlung von einer Raupe zum Schmetterling?', answer: 'Metamorphose', acceptedAnswers: ['Metamorphose', 'Verpuppung'] },
      { points: 300, prompt: 'Welches australische Säugetier legt neben dem Ameisenigel Eier?', answer: 'Schnabeltier', acceptedAnswers: ['Schnabeltier'] },
      { points: 300, prompt: 'Wie heißt die größte lebende Echse der Welt, die in Indonesien lebt?', answer: 'Komodowaran', acceptedAnswers: ['Komodowaran', 'Komodo-Waran'] },
      { points: 300, prompt: 'Wie nennt man Tiere, die sowohl an Land als auch im Wasser leben (z. B. Frösche)?', answer: 'Amphibien', acceptedAnswers: ['Amphibien', 'Lurche'] },
      { points: 300, prompt: 'Welches Meeres-Säugetier nutzt ein langes, gedrehtes Horn, das eigentlich ein Zahn ist?', answer: 'Narwal', acceptedAnswers: ['Narwal'] },
      { points: 300, prompt: 'Welcher Kontinent ist der einzige, auf dem Pinguine in riesigen Kolonien im ewigen Eis leben?', answer: 'Antarktis', acceptedAnswers: ['Antarktis', 'Südpol'] },
      // 500 PTS
      { points: 500, prompt: 'Wie heißt der extrem widerstandsfähige mexikanische Schwanzlurch, der Gliedmaßen nachwachsen lässt?', answer: 'Axolotl', acceptedAnswers: ['Axolotl'] },
      { points: 500, prompt: 'Wie nennt man das mikroskopisch kleine Tier, das Vakuum, Frost und extreme Strahlung überlebt?', answer: 'Bärtierchen', acceptedAnswers: ['Bärtierchen', 'Baertierchen', 'Tardigrade'] },
      { points: 500, prompt: 'Wie heißt das grüne Blattpigment, das Pflanzen für die Photosynthese benötigen?', answer: 'Chlorophyll', acceptedAnswers: ['Chlorophyll'] },
      { points: 500, prompt: 'Wie nennt man die Symbiose zwischen einem Pilz und einer Alge bzw. einem Cyanobakterium?', answer: 'Flechte', acceptedAnswers: ['Flechte', 'Flechten'] },
      { points: 500, prompt: 'Welcher Baum gilt als größte bekannte lebende Pflanzenart nach Holzvolumen (in Kalifornien)?', answer: 'Riesenmammutbaum', acceptedAnswers: ['Riesenmammutbaum', 'Mammutbaum', 'Sequoiadendron'] },
      { points: 500, prompt: 'Wie nennt man wechselwarme Tiere im Fachbegriff?', answer: 'poikilotherm', acceptedAnswers: ['poikilotherm', 'ektotherm'] },
    ],
  },
  {
    id: 'cat_sprache',
    name: 'Sprache & Literatur',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt der Autor von „Faust“?', answer: 'Johann Wolfgang von Goethe', acceptedAnswers: ['Johann Wolfgang von Goethe', 'Goethe'] },
      { points: 100, prompt: 'Wie viele Buchstaben hat das deutsche Standard-Alphabet ohne Umlaute und ß?', answer: '26', acceptedAnswers: ['26', 'sechsundzwanzig'] },
      { points: 100, prompt: 'Wie heißt der berühmte englische Dramatiker, der „Romeo und Julia“ schrieb?', answer: 'William Shakespeare', acceptedAnswers: ['William Shakespeare', 'Shakespeare'] },
      { points: 100, prompt: 'Wie viele Vokale (a, e, i, o, u) gibt es im deutschen Grundalphabet?', answer: '5', acceptedAnswers: ['5', 'fünf', 'fuenf'] },
      { points: 100, prompt: 'Wer schrieb die Jugendbücher rund um „Harry Potter“?', answer: 'J. K. Rowling', acceptedAnswers: ['J. K. Rowling', 'Rowling', 'Joanne K. Rowling', 'Joanne Rowling'] },
      { points: 100, prompt: 'Wer schrieb die Kinderbücher um „Pippi Langstrumpf“?', answer: 'Astrid Lindgren', acceptedAnswers: ['Astrid Lindgren', 'Lindgren'] },
      // 200 PTS
      { points: 200, prompt: 'Wie nennt man ein Wort, das vorwärts und rückwärts gelesen gleich lautet (z. B. Lagerregal)?', answer: 'Palindrom', acceptedAnswers: ['Palindrom'] },
      { points: 200, prompt: 'Wer schrieb die Romanreihe „Der Herr der Ringe“?', answer: 'J. R. R. Tolkien', acceptedAnswers: ['J. R. R. Tolkien', 'Tolkien', 'JRR Tolkien', 'John Ronald Reuel Tolkien'] },
      { points: 200, prompt: 'Welcher deutsche Dichter verfasste das Drama „Wilhelm Tell“?', answer: 'Friedrich Schiller', acceptedAnswers: ['Friedrich Schiller', 'Schiller'] },
      { points: 200, prompt: 'Wie nennt man ein Wort mit gegenteiliger Bedeutung (z. B. heiß / kalt)?', answer: 'Antonym', acceptedAnswers: ['Antonym', 'Gegenteil', 'Gegenwort'] },
      { points: 200, prompt: 'Welches Brüderpaar sammelte im 19. Jahrhundert berühmte deutsche Märchen?', answer: 'Brüder Grimm', acceptedAnswers: ['Brüder Grimm', 'Brueder Grimm', 'Gebrüder Grimm', 'Grimm'] },
      { points: 200, prompt: 'Wie heißt der Roman von George Orwell über Überwachung und „Big Brother“?', answer: '1984', acceptedAnswers: ['1984', 'Neunzehnhundertvierundachtzig', 'Nineteen Eighty-Four'] },
      // 300 PTS
      { points: 300, prompt: 'Wer schrieb das weltberühmte Buch „Der kleine Prinz“?', answer: 'Antoine de Saint-Exupéry', acceptedAnswers: ['Antoine de Saint-Exupéry', 'Saint-Exupery', 'Saint-Exupéry'] },
      { points: 300, prompt: 'Wie nennt man die Lehre von der Herkunft und Geschichte der Wörter?', answer: 'Etymologie', acceptedAnswers: ['Etymologie'] },
      { points: 300, prompt: 'Wie heißt das berühmte Epos von Homer über die Irrfahrt des Odysseus?', answer: 'Odyssee', acceptedAnswers: ['Odyssee', 'Die Odyssee'] },
      { points: 300, prompt: 'Wie heißt die Hauptfigur in Franz Kafkas Erzählung „Die Verwandlung“?', answer: 'Gregor Samsa', acceptedAnswers: ['Gregor Samsa', 'Samsa'] },
      { points: 300, prompt: 'Aus welcher Sprache stammt das international verwendete Lehnwort „Kindergarten“?', answer: 'Deutsch', acceptedAnswers: ['Deutsch'] },
      { points: 300, prompt: 'Wie nennt man ein Wort, das genau die gleiche Aussprache oder Schreibweise wie ein anderes hat, aber etwas anderes bedeutet (z. B. Bank)?', answer: 'Homonym', acceptedAnswers: ['Homonym'] },
      // 500 PTS
      { points: 500, prompt: 'Wie nennt man das Stilmittel aus zwei sich widersprechenden Begriffen (z. B. „bittersüß“ oder „alter Knabe“)?', answer: 'Oxymoron', acceptedAnswers: ['Oxymoron'] },
      { points: 500, prompt: 'Wie nennt man eine überkreuzte Anordnung von Satzgliedern im Stilmittel (z. B. „Die Kunst ist lang, und kurz ist unser Leben“)?', answer: 'Chiasmus', acceptedAnswers: ['Chiasmus'] },
      { points: 500, prompt: 'Welcher italienische Dichter verfasste das Versepos „Die Göttliche Komödie“?', answer: 'Dante Alighieri', acceptedAnswers: ['Dante Alighieri', 'Dante'] },
      { points: 500, prompt: 'Wie heißt der erste Roman in Thomas Manns großem Gesellschaftswerk über eine Lübecker Kaufmannsfamilie?', answer: 'Buddenbrooks', acceptedAnswers: ['Buddenbrooks', 'Die Buddenbrooks'] },
      { points: 500, prompt: 'Wie nennt man die japanische Kurzgedichtform aus genau drei Zeilen mit 5-7-5 Silben?', answer: 'Haiku', acceptedAnswers: ['Haiku'] },
      { points: 500, prompt: 'Wie heißt der Erzähler in Herman Melvilles Roman „Moby-Dick“ (bekannt durch den ersten Satz „Nennt mich ...“)?', answer: 'Ismael', acceptedAnswers: ['Ismael', 'Ishmael'] },
    ],
  },
  {
    id: 'cat_weltraum',
    name: 'Weltraum & Astronomie',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt der Stern im Zentrum unseres Sonnensystems?', answer: 'Sonne', acceptedAnswers: ['Sonne', 'Die Sonne'] },
      { points: 100, prompt: 'Wie heißt der natürliche Satellit, der die Erde umkreist?', answer: 'Mond', acceptedAnswers: ['Mond', 'Der Mond'] },
      { points: 100, prompt: 'Welcher Planet ist der größte in unserem Sonnensystem?', answer: 'Jupiter', acceptedAnswers: ['Jupiter'] },
      { points: 100, prompt: 'Welcher Planet ist bekannt für sein auffälliges Ringsystem?', answer: 'Saturn', acceptedAnswers: ['Saturn'] },
      { points: 100, prompt: 'Welcher Planet in unserem Sonnensystem heißt „der Rote Planet“?', answer: 'Mars', acceptedAnswers: ['Mars'] },
      { points: 100, prompt: 'Wie heißt unsere eigene Galaxie?', answer: 'Milchstraße', acceptedAnswers: ['Milchstraße', 'Milchstrasse'] },
      // 200 PTS
      { points: 200, prompt: 'Welcher Planet liegt der Sonne am nächsten?', answer: 'Merkur', acceptedAnswers: ['Merkur', 'Mercury'] },
      { points: 200, prompt: 'Welcher Planet wird wegen seiner dicken Atmosphäre auch „Abendstern“ genannt?', answer: 'Venus', acceptedAnswers: ['Venus'] },
      { points: 200, prompt: 'Wie heißt die große Raumstation, die die Erde umkreist?', answer: 'ISS', acceptedAnswers: ['ISS', 'Internationale Raumstation', 'International Space Station'] },
      { points: 200, prompt: 'Wer war der erste Mensch, der den Mond betrat?', answer: 'Neil Armstrong', acceptedAnswers: ['Neil Armstrong', 'Armstrong'] },
      { points: 200, prompt: 'Wer war 1961 der erste Mensch im Weltall?', answer: 'Juri Gagarin', acceptedAnswers: ['Juri Gagarin', 'Gagarin'] },
      { points: 200, prompt: 'Welcher Planet hat die weiteste Umlaufbahn unter den acht Planeten?', answer: 'Neptun', acceptedAnswers: ['Neptun', 'Neptune'] },
      // 300 PTS
      { points: 300, prompt: 'Wie nennt man die Grenze um ein Schwarzes Loch, ab der nicht einmal Licht entkommt?', answer: 'Ereignishorizont', acceptedAnswers: ['Ereignishorizont'] },
      { points: 300, prompt: 'Wie heißt der höchste bekannte Vulkan im Sonnensystem (auf dem Mars)?', answer: 'Olympus Mons', acceptedAnswers: ['Olympus Mons'] },
      { points: 300, prompt: 'Wie heißt unsere nächstgelegene große Nachbargalaxie?', answer: 'Andromedagalaxie', acceptedAnswers: ['Andromedagalaxie', 'Andromeda'] },
      { points: 300, prompt: 'Wie viele Minuten braucht das Licht ungefähr von der Sonne bis zur Erde?', answer: '8', acceptedAnswers: ['8', 'acht', '8 minuten', 'circa 8'] },
      { points: 300, prompt: 'Wie heißt der größte Mond des Planeten Saturn mit einer dichten Atmosphäre?', answer: 'Titan', acceptedAnswers: ['Titan'] },
      { points: 300, prompt: 'Welches berühmte Weltraumteleskop wurde im Dezember 2021 als Nachfolger von Hubble gestartet?', answer: 'James-Webb-Teleskop', acceptedAnswers: ['James-Webb-Teleskop', 'James Webb', 'JWST'] },
      // 500 PTS
      { points: 500, prompt: 'Wie heißt der uns am nächsten gelegene Stern außerhalb unseres Sonnensystems?', answer: 'Proxima Centauri', acceptedAnswers: ['Proxima Centauri'] },
      { points: 500, prompt: 'Wie heißt die gigantische hypothetische Kugelschale aus Kometenkernen ganz außen um unser Sonnensystem?', answer: 'Oortsche Wolke', acceptedAnswers: ['Oortsche Wolke', 'Oort-Wolke'] },
      { points: 500, prompt: 'Wie heißt die eisige Region jenseits der Neptunbahn, in der auch Pluto liegt?', answer: 'Kuipergürtel', acceptedAnswers: ['Kuipergürtel', 'Kuiperguertel'] },
      { points: 500, prompt: 'Wie heißt der größte Mond im gesamten Sonnensystem (ein Mond des Jupiter)?', answer: 'Ganymed', acceptedAnswers: ['Ganymed', 'Ganymede'] },
      { points: 500, prompt: 'Wie nennt man eine gewaltige Explosion am Lebensende eines massereichen Sterns?', answer: 'Supernova', acceptedAnswers: ['Supernova'] },
      { points: 500, prompt: 'Wie heißt die Einheit, die dem mittleren Abstand zwischen Erde und Sonne entspricht?', answer: 'Astronomische Einheit', acceptedAnswers: ['Astronomische Einheit', 'AE', 'AU'] },
    ],
  },
  {
    id: 'cat_mythologie',
    name: 'Mythologie & Legenden',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt der griechische Göttervater, der Blitze schleudert?', answer: 'Zeus', acceptedAnswers: ['Zeus'] },
      { points: 100, prompt: 'Wie heißt der nordische Donnergott mit dem Hammer Mjölnir?', answer: 'Thor', acceptedAnswers: ['Thor'] },
      { points: 100, prompt: 'Auf welchem Berg wohnten die olympischen Götter in der griechischen Mythologie?', answer: 'Olymp', acceptedAnswers: ['Olymp', 'Der Olymp'] },
      { points: 100, prompt: 'Welches Fabelwesen besteht aus einem Pferd mit einem Horn auf der Stirn?', answer: 'Einhorn', acceptedAnswers: ['Einhorn'] },
      { points: 100, prompt: 'Wie heißt der griechische Gott des Meeres mit dem Dreizack?', answer: 'Poseidon', acceptedAnswers: ['Poseidon'] },
      { points: 100, prompt: 'Wie heißt der römische Gott der Liebe mit Pfeil und Bogen?', answer: 'Amor', acceptedAnswers: ['Amor', 'Cupido'] },
      // 200 PTS
      { points: 200, prompt: 'Welches Ungeheuer in der griechischen Sage verwandelte Menschen durch ihren Blick in Stein?', answer: 'Medusa', acceptedAnswers: ['Medusa'] },
      { points: 200, prompt: 'Wie heißt der oberste Gott in der nordischen Mythologie (Vater von Thor)?', answer: 'Odin', acceptedAnswers: ['Odin', 'Wotan'] },
      { points: 200, prompt: 'Wie heißt das geflügelte Pferd aus der griechischen Mythologie?', answer: 'Pegasus', acceptedAnswers: ['Pegasus', 'Pegasos'] },
      { points: 200, prompt: 'Wie hieß das legendäre Schwert von König Artus?', answer: 'Excalibur', acceptedAnswers: ['Excalibur'] },
      { points: 200, prompt: 'Welcher Vogel steigt in der Sage aus seiner eigenen Asche wieder auf?', answer: 'Phönix', acceptedAnswers: ['Phönix', 'Phoenix', 'Phoinix'] },
      { points: 200, prompt: 'Wie heißt das riesige Mischwesen mit Stierkopf und Menschenkörper im Labyrinth von Kreta?', answer: 'Minotaurus', acceptedAnswers: ['Minotaurus'] },
      // 300 PTS
      { points: 300, prompt: 'Wie heißt der dreiköpfige Hund, der den Eingang zur Unterwelt bewacht?', answer: 'Zerberus', acceptedAnswers: ['Zerberus', 'Kerberos', 'Cerberus'] },
      { points: 300, prompt: 'Wie hieß der Fährmann, der die Seelen über den Fluss Styx in die Unterwelt brachte?', answer: 'Charon', acceptedAnswers: ['Charon'] },
      { points: 300, prompt: 'Welcher Titan stahl den Göttern das Feuer, um es den Menschen zu schenken?', answer: 'Prometheus', acceptedAnswers: ['Prometheus'] },
      { points: 300, prompt: 'Wie heißt der Weltenbaum in der nordischen Mythologie?', answer: 'Yggdrasil', acceptedAnswers: ['Yggdrasil'] },
      { points: 300, prompt: 'Wie heißt der ägyptische schakalköpfige Gott der Einbalsamierung?', answer: 'Anubis', acceptedAnswers: ['Anubis'] },
      { points: 300, prompt: 'Welcher griechische Held flog der Sonne zu nah, bis das Wachs seiner Flügel schmolz?', answer: 'Ikarus', acceptedAnswers: ['Ikarus'] },
      // 500 PTS
      { points: 500, prompt: 'Wie heißen die beiden Raben des nordischen Gottes Odin?', answer: 'Hugin und Munin', acceptedAnswers: ['Hugin und Munin', 'Hugin & Munin'] },
      { points: 500, prompt: 'Wie heißt der gewaltige Wolf der nordischen Mythologie, der zu Ragnarök Odin verschlingt?', answer: 'Fenriswolf', acceptedAnswers: ['Fenriswolf', 'Fenrir'] },
      { points: 500, prompt: 'Wie heißt der Drache, der an den Wurzeln des Weltenbaums Yggdrasil nagt?', answer: 'Nidhöggr', acceptedAnswers: ['Nidhöggr', 'Nidhoeggr', 'Nidhogg'] },
      { points: 500, prompt: 'Welche trojanische Seherin war dazu verflucht, dass niemand ihren wahren Prophezeiungen glaubte?', answer: 'Kassandra', acceptedAnswers: ['Kassandra', 'Cassandra'] },
      { points: 500, prompt: 'Wie heißt der König aus der griechischen Sage, der in der Unterwelt ewigen Hunger und Durst litt?', answer: 'Tantalus', acceptedAnswers: ['Tantalus', 'Tantalos'] },
      { points: 500, prompt: 'Wie heißt die Brücke aus Regenbogen, die in der nordischen Mythologie die Menschenwelt mit Asgard verbindet?', answer: 'Bifröst', acceptedAnswers: ['Bifröst', 'Bifroest', 'Bifrost'] },
    ],
  },
  {
    id: 'cat_marken',
    name: 'Marken & Wirtschaft',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Welche bekannte Getränkemarke hat eine rote Dose mit weißer Schreibschrift?', answer: 'Coca-Cola', acceptedAnswers: ['Coca-Cola', 'Coca Cola', 'Coke'] },
      { points: 100, prompt: 'Welches Obst ist das Logo des Technikkonzerns Apple?', answer: 'Apfel', acceptedAnswers: ['Apfel', 'Angebissener Apfel'] },
      { points: 100, prompt: 'Welches schwedische Möbelhaus ist bekannt für blaue und gelbe Farben und Hotdogs?', answer: 'IKEA', acceptedAnswers: ['IKEA'] },
      { points: 100, prompt: 'Welche Sportmarke hat den Slogan „Just Do It“?', answer: 'Nike', acceptedAnswers: ['Nike'] },
      { points: 100, prompt: 'Welche Fast-Food-Kette hat ein goldenes „M“ als Logo?', answer: 'McDonald’s', acceptedAnswers: ['McDonald’s', 'McDonalds', 'Mc Donalds'] },
      { points: 100, prompt: 'Wie heißt die europäische Gemeinschaftswährung in Deutschland und Frankreich?', answer: 'Euro', acceptedAnswers: ['Euro'] },
      // 200 PTS
      { points: 200, prompt: 'Aus welchem Land stammt die Sportmarke Adidas?', answer: 'Deutschland', acceptedAnswers: ['Deutschland'] },
      { points: 200, prompt: 'Welcher bekannte Online-Händler startete 1994 als Buchladen?', answer: 'Amazon', acceptedAnswers: ['Amazon'] },
      { points: 200, prompt: 'Aus welchem Land stammt der Spielzeughersteller LEGO?', answer: 'Dänemark', acceptedAnswers: ['Dänemark', 'Daenemark'] },
      { points: 200, prompt: 'Welcher Konzern besitzt die Marken Instagram und WhatsApp?', answer: 'Meta', acceptedAnswers: ['Meta', 'Facebook', 'Meta Platforms'] },
      { points: 200, prompt: 'In welchem US-Bundesstaat liegt das berühmte „Silicon Valley“?', answer: 'Kalifornien', acceptedAnswers: ['Kalifornien', 'California'] },
      { points: 200, prompt: 'Wie heißt die weltweit älteste bekannte Kryptowährung, die 2009 startete?', answer: 'Bitcoin', acceptedAnswers: ['Bitcoin', 'BTC'] },
      // 300 PTS
      { points: 300, prompt: 'In welcher deutschen Stadt befindet sich die Europäische Zentralbank (EZB)?', answer: 'Frankfurt am Main', acceptedAnswers: ['Frankfurt am Main', 'Frankfurt'] },
      { points: 300, prompt: 'Wie heißt der bekannte deutsche Aktienindex der 40 größten Börsenunternehmen?', answer: 'DAX', acceptedAnswers: ['DAX', 'Deutscher Aktienindex'] },
      { points: 300, prompt: 'Wofür steht „BIP“ in der Wirtschaft?', answer: 'Bruttoinlandsprodukt', acceptedAnswers: ['Bruttoinlandsprodukt'] },
      { points: 300, prompt: 'Aus welchem Land stammt der Konzern Samsung?', answer: 'Südkorea', acceptedAnswers: ['Südkorea', 'Suedkorea', 'Korea'] },
      { points: 300, prompt: 'Wie heißt der US-Aktienindex der 500 größten börsennotierten US-Unternehmen?', answer: 'S&P 500', acceptedAnswers: ['S&P 500', 'SP 500', 'S&P500'] },
      { points: 300, prompt: 'In welcher Stadt steht die berühmte New York Stock Exchange (NYSE)?', answer: 'New York', acceptedAnswers: ['New York', 'New York City', 'Manhattan'] },
      // 500 PTS
      { points: 500, prompt: 'Wie hieß der schwedische Gründer des Möbelhauses IKEA?', answer: 'Ingvar Kamprad', acceptedAnswers: ['Ingvar Kamprad', 'Kamprad'] },
      { points: 500, prompt: 'Aus dem Namen welches Gründers und welcher Stadt entstand der Markenname „Haribo“?', answer: 'Hans Riegel Bonn', acceptedAnswers: ['Hans Riegel Bonn', 'Hans Riegel'] },
      { points: 500, prompt: 'In welchem Jahr wurde der japanische Konzern Nintendo ursprünglich als Spielkartenhersteller gegründet?', answer: '1889', acceptedAnswers: ['1889'] },
      { points: 500, prompt: 'In welchem europäischen Land sitzt der weltweit führende Lithografiemaschinen-Hersteller ASML?', answer: 'Niederlande', acceptedAnswers: ['Niederlande', 'Holland'] },
      { points: 500, prompt: 'Wie nennt man einen Markt, auf dem es nur einen einzigen Anbieter gibt?', answer: 'Monopol', acceptedAnswers: ['Monopol'] },
      { points: 500, prompt: 'Wie heißt die größte Börse Deutschlands im Frankfurter Stadtzentrum?', answer: 'Frankfurter Wertpapierbörse', acceptedAnswers: ['Frankfurter Wertpapierbörse', 'Xetra', 'Deutsche Börse', 'Börse Frankfurt'] },
    ],
  },
  {
    id: 'cat_autos',
    name: 'Autos & Verkehr',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie viele Räder hat ein normales Pkw-Auto im Straßenverkehr?', answer: '4', acceptedAnswers: ['4', 'vier'] },
      { points: 100, prompt: 'Welche deutsche Automarke trägt einen Stern als Logo?', answer: 'Mercedes-Benz', acceptedAnswers: ['Mercedes-Benz', 'Mercedes', 'Daimler'] },
      { points: 100, prompt: 'Welche Farbe hat ein klassisches Stoppschild im Straßenverkehr?', answer: 'Rot', acceptedAnswers: ['Rot'] },
      { points: 100, prompt: 'Welche Automarke trägt vier ineinander verschlungene Ringe?', answer: 'Audi', acceptedAnswers: ['Audi'] },
      { points: 100, prompt: 'Aus welchem Land stammt die Sportwagenmarke Ferrari?', answer: 'Italien', acceptedAnswers: ['Italien'] },
      { points: 100, prompt: 'Welche E-Automarke wird von Elon Musk geleitet?', answer: 'Tesla', acceptedAnswers: ['Tesla'] },
      // 200 PTS
      { points: 200, prompt: 'Wofür steht die Abkürzung „BMW“?', answer: 'Bayerische Motoren Werke', acceptedAnswers: ['Bayerische Motoren Werke', 'Bayrische Motoren Werke'] },
      { points: 200, prompt: 'Aus welchem Land stammt der Autohersteller Toyota?', answer: 'Japan', acceptedAnswers: ['Japan'] },
      { points: 200, prompt: 'Aus welchem Land stammt die Automarke Volvo ursprünglich?', answer: 'Schweden', acceptedAnswers: ['Schweden'] },
      { points: 200, prompt: 'Wie heißt der weltbekannte Hochgeschwindigkeitszug in Japan?', answer: 'Shinkansen', acceptedAnswers: ['Shinkansen'] },
      { points: 200, prompt: 'In welcher deutschen Stadt liegt der Hauptsitz von Porsche?', answer: 'Stuttgart', acceptedAnswers: ['Stuttgart'] },
      { points: 200, prompt: 'Welches Land ist berühmt für Autobahnen ohne generelles Tempolimit?', answer: 'Deutschland', acceptedAnswers: ['Deutschland'] },
      // 300 PTS
      { points: 300, prompt: 'Wie heißt die berühmteste Rennstrecke in Deutschland, bekannt als „Grüne Hölle“?', answer: 'Nürburgring', acceptedAnswers: ['Nürburgring', 'Nuerburgring', 'Nordschleife'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „ABS“ beim Auto?', answer: 'Antiblockiersystem', acceptedAnswers: ['Antiblockiersystem'] },
      { points: 300, prompt: 'Wofür steht die Abkürzung „ESP“ im Auto?', answer: 'Elektronisches Stabilitätsprogramm', acceptedAnswers: ['Elektronisches Stabilitätsprogramm', 'Elektronisches Stabilitaetsprogramm'] },
      { points: 300, prompt: 'Wie heißt der längste Eisenbahntunnel der Welt (in der Schweiz)?', answer: 'Gotthard-Basistunnel', acceptedAnswers: ['Gotthard-Basistunnel', 'Gotthardtunnel', 'Gotthard'] },
      { points: 300, prompt: 'In welchem Land wird der berühmte Hochgeschwindigkeitszug TGV eingesetzt?', answer: 'Frankreich', acceptedAnswers: ['Frankreich'] },
      { points: 300, prompt: 'Welche Farbe hat ein normaler Bahnübergangs-Balken in Deutschland zusammen mit Rot?', answer: 'Weiß', acceptedAnswers: ['Weiß', 'Weiss'] },
      // 500 PTS
      { points: 500, prompt: 'Welcher deutsche Ingenieur erfand den nach ihm benannten Kreiskolbenmotor?', answer: 'Felix Wankel', acceptedAnswers: ['Felix Wankel', 'Wankel'] },
      { points: 500, prompt: 'Wie hieß die Ehefrau von Carl Benz, die 1888 die erste Überlandfahrt mit dem Auto von Mannheim nach Pforzheim unternahm?', answer: 'Bertha Benz', acceptedAnswers: ['Bertha Benz'] },
      { points: 500, prompt: 'Aus welchem Land stammt die Hypersportwagen-Manufaktur Koenigsegg?', answer: 'Schweden', acceptedAnswers: ['Schweden'] },
      { points: 500, prompt: 'Bei welcher italienischen Stadt befindet sich der historische Stammsitz von Ferrari (Maranello liegt in dieser Provinz)?', answer: 'Modena', acceptedAnswers: ['Modena'] },
      { points: 500, prompt: 'Wie heißt das berühmte 24-Stunden-Langstreckenrennen in Frankreich an der Sarthe?', answer: 'Le Mans', acceptedAnswers: ['Le Mans', '24 Stunden von Le Mans'] },
      { points: 500, prompt: 'Welcher schwedische Ingenieur entwickelte 1959 bei Volvo den modernen Dreipunkt-Sicherheitsgurt?', answer: 'Nils Bohlin', acceptedAnswers: ['Nils Bohlin', 'Bohlin'] },
    ],
  },
  {
    id: 'cat_hauptstaedte',
    name: 'Hauptstädte der Welt',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Deutschland?', answer: 'Berlin', acceptedAnswers: ['Berlin'] },
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Italien?', answer: 'Rom', acceptedAnswers: ['Rom', 'Rome'] },
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Spanien?', answer: 'Madrid', acceptedAnswers: ['Madrid'] },
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Österreich?', answer: 'Wien', acceptedAnswers: ['Wien', 'Vienna'] },
      { points: 100, prompt: 'Wie heißt die Hauptstadt von Griechenland?', answer: 'Athen', acceptedAnswers: ['Athen', 'Athens'] },
      { points: 100, prompt: 'Wie heißt die Hauptstadt der Niederlande?', answer: 'Amsterdam', acceptedAnswers: ['Amsterdam'] },
      // 200 PTS
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Japan?', answer: 'Tokio', acceptedAnswers: ['Tokio', 'Tokyo'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Portugal?', answer: 'Lissabon', acceptedAnswers: ['Lissabon', 'Lisboa'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Schweden?', answer: 'Stockholm', acceptedAnswers: ['Stockholm'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Ägypten?', answer: 'Kairo', acceptedAnswers: ['Kairo', 'Cairo'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Polen?', answer: 'Warschau', acceptedAnswers: ['Warschau', 'Warsaw'] },
      { points: 200, prompt: 'Wie heißt die Hauptstadt von Dänemark?', answer: 'Kopenhagen', acceptedAnswers: ['Kopenhagen', 'Copenhagen'] },
      // 300 PTS
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Kanada?', answer: 'Ottawa', acceptedAnswers: ['Ottawa'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Brasilien?', answer: 'Brasília', acceptedAnswers: ['Brasília', 'Brasilia'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Südkorea?', answer: 'Seoul', acceptedAnswers: ['Seoul'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Thailand?', answer: 'Bangkok', acceptedAnswers: ['Bangkok', 'Krung Thep'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt der Türkei?', answer: 'Ankara', acceptedAnswers: ['Ankara'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Island?', answer: 'Reykjavík', acceptedAnswers: ['Reykjavík', 'Reykjavik'] },
      // 500 PTS – Echte Hauptstadt-Experten
      { points: 500, prompt: 'Wie heißt die Hauptstadt der Mongolei?', answer: 'Ulaanbaatar', acceptedAnswers: ['Ulaanbaatar', 'Ulan-Bator', 'Ulan Bator'] },
      { points: 500, prompt: 'Wie heißt die offizielle Hauptstadt von Myanmar (seit 2005)?', answer: 'Naypyidaw', acceptedAnswers: ['Naypyidaw', 'Nay Pyi Taw'] },
      { points: 500, prompt: 'Wie heißt die offizielle Hauptstadt von Tansania (nicht Daressalam)?', answer: 'Dodoma', acceptedAnswers: ['Dodoma'] },
      { points: 500, prompt: 'Wie heißt die Hauptstadt von Burkina Faso?', answer: 'Ouagadougou', acceptedAnswers: ['Ouagadougou'] },
      { points: 500, prompt: 'Wie heißt die Hauptstadt von Bhutan?', answer: 'Thimphu', acceptedAnswers: ['Thimphu'] },
      { points: 500, prompt: 'Wie heißt die offizielle Hauptstadt der Elfenbeinküste (nicht Abidjan)?', answer: 'Yamoussoukro', acceptedAnswers: ['Yamoussoukro'] },
    ],
  },
  {
    id: 'cat_mc_mix',
    name: 'Multiple Choice Mix',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Welcher Planet wird auch der „Rote Planet“ genannt?', options: ['Mars', 'Venus', 'Jupiter', 'Merkur'], answer: 'Mars', acceptedAnswers: ['Mars'] },
      { points: 100, prompt: 'Wie viele Tage hat ein normales Schaltjahr?', options: ['366', '365', '364', '367'], answer: '366', acceptedAnswers: ['366'] },
      { points: 100, prompt: 'Aus welchem Land kommt die Speise Sushi ursprünglich?', options: ['Japan', 'China', 'Thailand', 'Südkorea'], answer: 'Japan', acceptedAnswers: ['Japan'] },
      { points: 100, prompt: 'Welche Farbe entsteht, wenn man Blau und Gelb mischt?', options: ['Grün', 'Violett', 'Orange', 'Braun'], answer: 'Grün', acceptedAnswers: ['Grün', 'Gruen'] },
      { points: 100, prompt: 'Wie viele Spieler einer Fußballmannschaft stehen regulär gleichzeitig auf dem Feld?', options: ['11', '9', '10', '12'], answer: '11', acceptedAnswers: ['11'] },
      { points: 100, prompt: 'In welcher Stadt steht das berühmte Kolosseum?', options: ['Rom', 'Athen', 'Neapel', 'Verona'], answer: 'Rom', acceptedAnswers: ['Rom'] },
      // 200 PTS
      { points: 200, prompt: 'Welches Instrument hat 88 Tasten?', options: ['Klavier', 'Akkordeon', 'Cembalo', 'Orgel'], answer: 'Klavier', acceptedAnswers: ['Klavier'] },
      { points: 200, prompt: 'Wie heißt das größte Säugetier der Erde?', options: ['Blauwal', 'Afrikanischer Elefant', 'Orca', 'Pottwal'], answer: 'Blauwal', acceptedAnswers: ['Blauwal'] },
      { points: 200, prompt: 'Wie viele Bundesländer hat Deutschland?', options: ['16', '14', '15', '17'], answer: '16', acceptedAnswers: ['16'] },
      { points: 200, prompt: 'Welche Sprache wird in Brasilien hauptsächlich gesprochen?', options: ['Portugiesisch', 'Spanisch', 'Französisch', 'Italienisch'], answer: 'Portugiesisch', acceptedAnswers: ['Portugiesisch'] },
      { points: 200, prompt: 'Welcher Maler schnitt sich der Legende nach einen Teil seines Ohrs ab?', options: ['Vincent van Gogh', 'Pablo Picasso', 'Claude Monet', 'Salvador Dalí'], answer: 'Vincent van Gogh', acceptedAnswers: ['Vincent van Gogh', 'Van Gogh'] },
      { points: 200, prompt: 'Wie heißt der kleinste Staat der Welt nach Fläche?', options: ['Vatikanstadt', 'Monaco', 'Nauru', 'San Marino'], answer: 'Vatikanstadt', acceptedAnswers: ['Vatikanstadt', 'Vatikan'] },
      // 300 PTS
      { points: 300, prompt: 'Welches chemische Element hat das Symbol „Au“?', options: ['Gold', 'Silber', 'Aluminium', 'Argon'], answer: 'Gold', acceptedAnswers: ['Gold'] },
      { points: 300, prompt: 'Welches Land erfand den Papiergeldschein als erstes?', options: ['China', 'Ägypten', 'Griechenland', 'Italien'], answer: 'China', acceptedAnswers: ['China'] },
      { points: 300, prompt: 'Welcher Ozean ist der flächenmäßig kleinste der Erde?', options: ['Arktischer Ozean', 'Indischer Ozean', 'Atlantik', 'Südlicher Ozean'], answer: 'Arktischer Ozean', acceptedAnswers: ['Arktischer Ozean'] },
      { points: 300, prompt: 'Wer schrieb den Roman „1984“?', options: ['George Orwell', 'Aldous Huxley', 'Ray Bradbury', 'J. R. R. Tolkien'], answer: 'George Orwell', acceptedAnswers: ['George Orwell', 'Orwell'] },
      { points: 300, prompt: 'Welches Land besitzt die meisten Zeitzonen (inklusive Überseegebiete)?', options: ['Frankreich', 'Russland', 'USA', 'China'], answer: 'Frankreich', acceptedAnswers: ['Frankreich'] },
      { points: 300, prompt: 'Wie heißt die Hauptstadt von Neuseeland?', options: ['Wellington', 'Auckland', 'Christchurch', 'Canberra'], answer: 'Wellington', acceptedAnswers: ['Wellington'] },
      // 500 PTS – Anspruchsvolle MC-Fragen
      { points: 500, prompt: 'Welches ist das älteste noch durchgehend genutzte Parlament der Welt (Althing)?', options: ['Island', 'Großbritannien', 'San Marino', 'Griechenland'], answer: 'Island', acceptedAnswers: ['Island'] },
      { points: 500, prompt: 'Welcher Staat liegt auf den Kontinenten Europa und Asien – mit einer Hauptstadt in Asien?', options: ['Türkei', 'Ägypten', 'Kasachstan', 'Russland'], answer: 'Türkei', acceptedAnswers: ['Türkei'] },
      { points: 500, prompt: 'In welchem Land befindet sich die antike Inkastadt Machu Picchu?', options: ['Peru', 'Bolivien', 'Ecuador', 'Chile'], answer: 'Peru', acceptedAnswers: ['Peru'] },
      { points: 500, prompt: 'Welche Sprache hat weltweit die zweitmeisten Muttersprachler nach Mandarin-Chinesisch?', options: ['Spanisch', 'Englisch', 'Hindi', 'Arabisch'], answer: 'Spanisch', acceptedAnswers: ['Spanisch'] },
      { points: 500, prompt: 'Welcher Komponist schrieb die berühmte „Mondscheinsonate“?', options: ['Ludwig van Beethoven', 'Wolfgang Amadeus Mozart', 'Frédéric Chopin', 'Franz Liszt'], answer: 'Ludwig van Beethoven', acceptedAnswers: ['Ludwig van Beethoven', 'Beethoven'] },
      { points: 500, prompt: 'Welches afrikanische Land wurde nie dauerhaft von einer europäischen Macht kolonialisiert?', options: ['Äthiopien', 'Kenia', 'Ghana', 'Senegal'], answer: 'Äthiopien', acceptedAnswers: ['Äthiopien'] },
    ],
  },
  {
    id: 'cat_mc_wissen',
    name: 'Multiple Choice: Wissen',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie lautet die chemische Formel von Wasser?', options: ['H2O', 'CO2', 'O2', 'NaCl'], answer: 'H2O', acceptedAnswers: ['H2O'] },
      { points: 100, prompt: 'Welches Organ pumpt Blut durch den menschlichen Körper?', options: ['Herz', 'Lunge', 'Leber', 'Niere'], answer: 'Herz', acceptedAnswers: ['Herz'] },
      { points: 100, prompt: 'In welcher Einheit wird elektrische Spannung gemessen?', options: ['Volt', 'Watt', 'Ampere', 'Ohm'], answer: 'Volt', acceptedAnswers: ['Volt'] },
      { points: 100, prompt: 'Wie viele Kontinente unterscheidet man im deutschsprachigen Raum meistens?', options: ['7', '5', '6', '8'], answer: '7', acceptedAnswers: ['7'] },
      { points: 100, prompt: 'Wie heißt das größte Organ des Menschen?', options: ['Haut', 'Leber', 'Darm', 'Gehirn'], answer: 'Haut', acceptedAnswers: ['Haut'] },
      { points: 100, prompt: 'Welcher Planet hat das ausgeprägteste Ringsystem?', options: ['Saturn', 'Jupiter', 'Uranus', 'Neptun'], answer: 'Saturn', acceptedAnswers: ['Saturn'] },
      // 200 PTS
      { points: 200, prompt: 'Welches Gas macht den größten Teil der Erdatmosphäre aus?', options: ['Stickstoff', 'Sauerstoff', 'Kohlendioxid', 'Argon'], answer: 'Stickstoff', acceptedAnswers: ['Stickstoff'] },
      { points: 200, prompt: 'Wer formulierte die Relativitätstheorie?', options: ['Albert Einstein', 'Isaac Newton', 'Galileo Galilei', 'Stephen Hawking'], answer: 'Albert Einstein', acceptedAnswers: ['Albert Einstein'] },
      { points: 200, prompt: 'In welchem Jahr fiel die Berliner Mauer?', options: ['1989', '1987', '1990', '1991'], answer: '1989', acceptedAnswers: ['1989'] },
      { points: 200, prompt: 'Welches Element hat die Ordnungszahl 1 im Periodensystem?', options: ['Wasserstoff', 'Helium', 'Sauerstoff', 'Kohlenstoff'], answer: 'Wasserstoff', acceptedAnswers: ['Wasserstoff'] },
      { points: 200, prompt: 'Welches Vitamin bildet die Haut mithilfe von Sonnenlicht?', options: ['Vitamin D', 'Vitamin C', 'Vitamin B12', 'Vitamin A'], answer: 'Vitamin D', acceptedAnswers: ['Vitamin D'] },
      { points: 200, prompt: 'Welches Metall ist bei Raumtemperatur flüssig?', options: ['Quecksilber', 'Blei', 'Zinn', 'Gallium'], answer: 'Quecksilber', acceptedAnswers: ['Quecksilber'] },
      // 300 PTS
      { points: 300, prompt: 'Welcher Knochen ist der längste im menschlichen Körper?', options: ['Oberschenkelknochen', 'Oberarmknochen', 'Schienbein', 'Wirbelsäule'], answer: 'Oberschenkelknochen', acceptedAnswers: ['Oberschenkelknochen', 'Femur'] },
      { points: 300, prompt: 'Wie schnell ist das Licht im Vakuum ungefähr?', options: ['300.000 km/s', '150.000 km/s', '30.000 km/s', '1.000.000 km/s'], answer: '300.000 km/s', acceptedAnswers: ['300.000 km/s'] },
      { points: 300, prompt: 'Wer entdeckte 1928 zufällig das Penicillin?', options: ['Alexander Fleming', 'Louis Pasteur', 'Robert Koch', 'Marie Curie'], answer: 'Alexander Fleming', acceptedAnswers: ['Alexander Fleming'] },
      { points: 300, prompt: 'In welcher Stadt fand die erste moderne Olympiade 1896 statt?', options: ['Athen', 'Paris', 'London', 'Rom'], answer: 'Athen', acceptedAnswers: ['Athen'] },
      { points: 300, prompt: 'Wie nennt man die Einheit für elektrische Stromstärke?', options: ['Ampere', 'Watt', 'Ohm', 'Joule'], answer: 'Ampere', acceptedAnswers: ['Ampere'] },
      { points: 300, prompt: 'Welcher Blutbestandteil ist hauptsächlich für den Sauerstofftransport zuständig?', options: ['Erythrozyten', 'Leukozyten', 'Thrombozyten', 'Plasma'], answer: 'Erythrozyten', acceptedAnswers: ['Erythrozyten'] },
      // 500 PTS – Anspruchsvolles Fachwissen
      { points: 500, prompt: 'Welches chemische Symbol steht im Periodensystem für das Element Wolfram?', options: ['W', 'Wo', 'Wf', 'Wr'], answer: 'W', acceptedAnswers: ['W'] },
      { points: 500, prompt: 'Wie heißt die offizielle Hauptstadt von Myanmar?', options: ['Naypyidaw', 'Rangun', 'Mandalay', 'Vientiane'], answer: 'Naypyidaw', acceptedAnswers: ['Naypyidaw'] },
      { points: 500, prompt: 'Wer entdeckte 1895 die nach ihm benannten X-Strahlen (Röntgenstrahlung)?', options: ['Wilhelm Conrad Röntgen', 'Max Planck', 'Robert Koch', 'Heinrich Hertz'], answer: 'Wilhelm Conrad Röntgen', acceptedAnswers: ['Wilhelm Conrad Röntgen', 'Röntgen'] },
      { points: 500, prompt: 'Welche SI-Einheit misst die elektrische Kapazität?', options: ['Farad', 'Henry', 'Tesla', 'Weber'], answer: 'Farad', acceptedAnswers: ['Farad'] },
      { points: 500, prompt: 'Welcher Planet unseres Sonnensystems rotiert rückläufig (entgegen dem Drehsinn der meisten anderen)?', options: ['Venus', 'Mars', 'Merkur', 'Neptun'], answer: 'Venus', acceptedAnswers: ['Venus'] },
      { points: 500, prompt: 'In welchem Jahr wurde in England die Magna Carta unterzeichnet?', options: ['1215', '1066', '1348', '1415'], answer: '1215', acceptedAnswers: ['1215'] },
    ],
  },
  {
    id: 'cat_koerper',
    name: 'Körper & Gesundheit',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wie viele Sinne werden klassischerweise beim Menschen gezählt?', answer: '5', acceptedAnswers: ['5', 'fünf', 'fuenf'] },
      { points: 100, prompt: 'Welches Organ filtert Schadstoffe wie Alkohol aus dem Blut?', answer: 'Leber', acceptedAnswers: ['Leber', 'Die Leber'] },
      { points: 100, prompt: 'Wie viele Milchzähne hat ein Kleinkind in der Regel insgesamt?', answer: '20', acceptedAnswers: ['20', 'zwanzig'] },
      { points: 100, prompt: 'Wie viele Kammern hat das menschliche Herz?', answer: '4', acceptedAnswers: ['4', 'vier'] },
      { points: 100, prompt: 'Welcher Nährstoff liefert pro Gramm am meisten Energie?', answer: 'Fett', acceptedAnswers: ['Fett', 'Fette'] },
      { points: 100, prompt: 'Welche Farbe haben rote Blutkörperchen wegen des Hämoglobins?', answer: 'Rot', acceptedAnswers: ['Rot'] },
      // 200 PTS
      { points: 200, prompt: 'Wie viele Knochen besitzt ein erwachsener Mensch ungefähr?', answer: '206', acceptedAnswers: ['206'] },
      { points: 200, prompt: 'In welchem Organ wird Insulin produziert?', answer: 'Bauchspeicheldrüse', acceptedAnswers: ['Bauchspeicheldrüse', 'Bauchspeicheldruese', 'Pankreas'] },
      { points: 200, prompt: 'Welcher Muskel liegt unterhalb der Lunge und ist wichtig für die Atmung?', answer: 'Zwerchfell', acceptedAnswers: ['Zwerchfell', 'Diaphragma'] },
      { points: 200, prompt: 'Wie nennt man die Kraftwerke der menschlichen Zellen?', answer: 'Mitochondrien', acceptedAnswers: ['Mitochondrien', 'Mitochondrium'] },
      { points: 200, prompt: 'Welche Sehne ist die kräftigste im menschlichen Körper?', answer: 'Achillessehne', acceptedAnswers: ['Achillessehne'] },
      { points: 200, prompt: 'Wie heißt das Pigment, das Haut und Haaren ihre Farbe gibt?', answer: 'Melanin', acceptedAnswers: ['Melanin'] },
      // 300 PTS
      { points: 300, prompt: 'Welche Blutgruppe gilt als Universalspender für rote Blutkörperchen?', answer: '0 negativ', acceptedAnswers: ['0 negativ', 'O negativ', '0-', 'O-', 'Null negativ'] },
      { points: 300, prompt: 'Wie nennt man die weißen Blutkörperchen im Fachbegriff?', answer: 'Leukozyten', acceptedAnswers: ['Leukozyten'] },
      { points: 300, prompt: 'Wie heißt das kleinste Knöchelchen im menschlichen Körper?', answer: 'Steigbügel', acceptedAnswers: ['Steigbügel', 'Steigbuegel', 'Stapes'] },
      { points: 300, prompt: 'Wie heißt der längste Nerv im menschlichen Körper?', answer: 'Ischiasnerv', acceptedAnswers: ['Ischiasnerv', 'Ischias', 'Nervus ischiadicus'] },
      { points: 300, prompt: 'Wie nennt man die Blutplättchen, die für die Blutgerinnung wichtig sind?', answer: 'Thrombozyten', acceptedAnswers: ['Thrombozyten'] },
      { points: 300, prompt: 'Wie heißt das äußerste harte Gewebe, das unsere Zahnkronen bedeckt?', answer: 'Zahnschmelz', acceptedAnswers: ['Zahnschmelz'] },
      // 500 PTS – Medizinisches Expertenwissen
      { points: 500, prompt: 'Wie heißt der natürliche elektrische Taktgeber des Herzens im rechten Vorhof?', answer: 'Sinusknoten', acceptedAnswers: ['Sinusknoten'] },
      { points: 500, prompt: 'Welches Hormon (abgekürzt EPO) regt vor allem in den Nieren die Bildung roter Blutkörperchen an?', answer: 'Erythropoetin', acceptedAnswers: ['Erythropoetin', 'EPO'] },
      { points: 500, prompt: 'Wie nennt man die große Nervenfaserbrücke, die die linke und rechte Großhirnhälfte verbindet?', answer: 'Balken', acceptedAnswers: ['Balken', 'Corpus callosum'] },
      { points: 500, prompt: 'Wie heißt die große Umschaltstation im Zwischenhirn, durch die fast alle Sinnesreize laufen?', answer: 'Thalamus', acceptedAnswers: ['Thalamus'] },
      { points: 500, prompt: 'Wie heißt das Enzym im Speichel, das Stärke in kleinere Zucker spaltet?', answer: 'Amylase', acceptedAnswers: ['Amylase', 'Ptyalin'] },
      { points: 500, prompt: 'Wie nennt man die schützende Hülle aus Fettgewebe, die viele Nervenfasern elektrisch isoliert?', answer: 'Myelinscheide', acceptedAnswers: ['Myelinscheide', 'Myelin'] },
    ],
  },
  {
    id: 'cat_erfindungen',
    name: 'Erfindungen & Rekorde',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Wer erfand den modernen Buchdruck mit beweglichen Lettern in Europa?', answer: 'Johannes Gutenberg', acceptedAnswers: ['Johannes Gutenberg', 'Gutenberg'] },
      { points: 100, prompt: 'Wie heißt das derzeit höchste Gebäude der Welt in Dubai?', answer: 'Burj Khalifa', acceptedAnswers: ['Burj Khalifa', 'Burdsch Chalifa'] },
      { points: 100, prompt: 'Welche Firma entwickelte das erste iPhone?', answer: 'Apple', acceptedAnswers: ['Apple'] },
      { points: 100, prompt: 'Welcher Erfinder ließ die kommerziell erfolgreiche Glühlampe patentieren?', answer: 'Thomas Edison', acceptedAnswers: ['Thomas Edison', 'Thomas Alva Edison', 'Edison'] },
      { points: 100, prompt: 'Welches Gebäude in Indien gilt als berühmtestes Mausoleum aus weißem Marmor?', answer: 'Taj Mahal', acceptedAnswers: ['Taj Mahal', 'Tadsch Mahal'] },
      { points: 100, prompt: 'Wie heißt das größte bekannte Tier, das je auf der Erde gelebt hat?', answer: 'Blauwal', acceptedAnswers: ['Blauwal'] },
      // 200 PTS
      { points: 200, prompt: 'Wer gilt als Erfinder des Automobils mit Verbrennungsmotor (1886)?', answer: 'Carl Benz', acceptedAnswers: ['Carl Benz', 'Karl Benz', 'Benz'] },
      { points: 200, prompt: 'Wie heißt der schnellste Vogel der Welt im Sturzflug?', answer: 'Wanderfalke', acceptedAnswers: ['Wanderfalke'] },
      { points: 200, prompt: 'Wer meldete 1876 das Telefon in den USA erfolgreich zum Patent an?', answer: 'Alexander Graham Bell', acceptedAnswers: ['Alexander Graham Bell', 'Bell'] },
      { points: 200, prompt: 'In welchem Land wurde das Dynamit von Alfred Nobel erfunden?', answer: 'Schweden', acceptedAnswers: ['Schweden'] },
      { points: 200, prompt: 'Welches Land eröffnete 1964 den ersten Hochgeschwindigkeitszug „Shinkansen“?', answer: 'Japan', acceptedAnswers: ['Japan'] },
      { points: 200, prompt: 'Welches Unternehmen stellte 1981 den ersten erfolgreichen Massenmarkt-PC vor?', answer: 'IBM', acceptedAnswers: ['IBM'] },
      // 300 PTS
      { points: 300, prompt: 'Wer erfand 1989 am CERN das World Wide Web?', answer: 'Tim Berners-Lee', acceptedAnswers: ['Tim Berners-Lee', 'Berners-Lee'] },
      { points: 300, prompt: 'Wie heißt der längste Tunnel der Welt (für Eisenbahnverkehr)?', answer: 'Gotthard-Basistunnel', acceptedAnswers: ['Gotthard-Basistunnel', 'Gotthardtunnel', 'Gotthard'] },
      { points: 300, prompt: 'Wer erfand 1817 in Mannheim die erste Laufmaschine (Vorläufer des Fahrrads)?', answer: 'Karl Drais', acceptedAnswers: ['Karl Drais', 'Drais', 'Karl von Drais'] },
      { points: 300, prompt: 'In welchem Jahr entdeckte Wilhelm Conrad Röntgen die Röntgenstrahlung?', answer: '1895', acceptedAnswers: ['1895'] },
      { points: 300, prompt: 'Wie heißt das tiefste jemals von Menschen gebohrte Loch auf der russischen Halbinsel Kola?', answer: 'Kola-Bohrung', acceptedAnswers: ['Kola-Bohrung', 'Übertiefe Bohrung Kola', 'SG-3'] },
      { points: 300, prompt: 'Welches Brüderpaar unternahm 1903 den ersten gesteuerten Motorflug der Geschichte?', answer: 'Gebrüder Wright', acceptedAnswers: ['Gebrüder Wright', 'Wright', 'Orville und Wilbur Wright'] },
      // 500 PTS – Tiefere Technik- & Rekordgeschichte
      { points: 500, prompt: 'Wie heißt der antike griechische Zahnrad-Mechanismus, der als ältester Analogrechner der Welt gilt?', answer: 'Antikythera-Mechanismus', acceptedAnswers: ['Antikythera-Mechanismus', 'Mechanismus von Antikythera'] },
      { points: 500, prompt: 'In welchem Jahr führte Konrad Zuse seinen programmgesteuerten Rechner Z3 offiziell vor?', answer: '1941', acceptedAnswers: ['1941'] },
      { points: 500, prompt: 'Wer entwickelte 1796 durch Versuche mit Kuhpocken die erste moderne Impfung?', answer: 'Edward Jenner', acceptedAnswers: ['Edward Jenner', 'Jenner'] },
      { points: 500, prompt: 'Wie hieß das Schiff, mit dem 1911 Roald Amundsens Team zur Eroberung des Südpols reiste?', answer: 'Fram', acceptedAnswers: ['Fram'] },
      { points: 500, prompt: 'Welcher deutsche Ingenieur ließ sich 1892 den nach ihm benannten Selbstzündungsmotor patentieren?', answer: 'Rudolf Diesel', acceptedAnswers: ['Rudolf Diesel', 'Diesel'] },
      { points: 500, prompt: 'Wie heißt die längste Hängebrücke der Welt (Stand 2022, in der Türkei über den Dardanellen)?', answer: '1915 Çanakkale-Brücke', acceptedAnswers: ['1915 Çanakkale-Brücke', 'Canakkale-Brücke', 'Çanakkale-Brücke', '1915 Canakkale'] },
    ],
  },
  {
    id: 'cat_internet',
    name: 'Gaming & Internetkultur',
    questions: [
      // 100 PTS
      { points: 100, prompt: 'Welches Videospiel besteht fast vollständig aus Blöcken und wurde von Mojang entwickelt?', answer: 'Minecraft', acceptedAnswers: ['Minecraft'] },
      { points: 100, prompt: 'Welche Videoplattform gehört zu Google?', answer: 'YouTube', acceptedAnswers: ['YouTube', 'Youtube'] },
      { points: 100, prompt: 'Welches Battle-Royale-Spiel von Epic Games wurde durch den „Bus“ bekannt?', answer: 'Fortnite', acceptedAnswers: ['Fortnite'] },
      { points: 100, prompt: 'Wie heißt die Streaming-Plattform mit lila Logo, die besonders fürs Gaming bekannt ist?', answer: 'Twitch', acceptedAnswers: ['Twitch'] },
      { points: 100, prompt: 'In welchem Spiel suchen Spieler auf einem Raumschiff nach den „Impostors“?', answer: 'Among Us', acceptedAnswers: ['Among Us'] },
      { points: 100, prompt: 'Wie heißt die allererste erfolgreiche Konsole von Sony?', answer: 'PlayStation', acceptedAnswers: ['PlayStation', 'PS1', 'PlayStation 1'] },
      // 200 PTS
      { points: 200, prompt: 'Wofür steht die Gaming-Abkürzung „AFK“?', answer: 'Away From Keyboard', acceptedAnswers: ['Away From Keyboard', 'Nicht an der Tastatur', 'Weg von der Tastatur'] },
      { points: 200, prompt: 'Wofür steht die Gamer-Abkürzung „NPC“?', answer: 'Non-Player Character', acceptedAnswers: ['Non-Player Character', 'Non Playable Character', 'Nicht-Spieler-Charakter'] },
      { points: 200, prompt: 'Welcher Fehlercode im Web bedeutet „Seite nicht gefunden“?', answer: '404', acceptedAnswers: ['404', 'Error 404'] },
      { points: 200, prompt: 'Wie heißt der Protagonist der „The Witcher“-Spielereihe?', answer: 'Geralt von Riva', acceptedAnswers: ['Geralt von Riva', 'Geralt', 'Geralt of Rivia'] },
      { points: 200, prompt: 'Wie heißt die fiktive Stadt, in der GTA V spielt?', answer: 'Los Santos', acceptedAnswers: ['Los Santos'] },
      { points: 200, prompt: 'Welches Studio entwickelte „Grand Theft Auto V“ und „Red Dead Redemption 2“?', answer: 'Rockstar Games', acceptedAnswers: ['Rockstar Games', 'Rockstar'] },
      // 300 PTS
      { points: 300, prompt: 'Wer erfand das Puzzle-Spiel „Tetris“ im Jahr 1984?', answer: 'Alexei Paschitnow', acceptedAnswers: ['Alexei Paschitnow', 'Alexey Pajitnov', 'Paschitnow', 'Pajitnov'] },
      { points: 300, prompt: 'Wie heißt der berühmte japanische Spieleentwickler hinter Mario, Zelda und Donkey Kong?', answer: 'Shigeru Miyamoto', acceptedAnswers: ['Shigeru Miyamoto', 'Miyamoto'] },
      { points: 300, prompt: 'Welcher HTTP-Statuscode bedeutet umgangssprachlich „Alles okay“?', answer: '200', acceptedAnswers: ['200'] },
      { points: 300, prompt: 'In welchem Spiel kämpft man im Modus „League“ auf der Karte „Kluft der Beschwörer“?', answer: 'League of Legends', acceptedAnswers: ['League of Legends', 'LoL'] },
      { points: 300, prompt: 'Wie heißt das legendäre Valve-Spiel mit der Portal-Gun und der KI GLaDOS?', answer: 'Portal', acceptedAnswers: ['Portal', 'Portal 2'] },
      { points: 300, prompt: 'Welches Studio entwickelte „Elden Ring“ und „Dark Souls“?', answer: 'FromSoftware', acceptedAnswers: ['FromSoftware', 'From Software'] },
      // 500 PTS – Nerd- & Retro-Experten
      { points: 500, prompt: 'Welcher scherzhafte HTTP-Statuscode lautet offiziell „I’m a teapot“?', answer: '418', acceptedAnswers: ['418'] },
      { points: 500, prompt: 'Wie hieß die allererste kommerzielle Heim-Spielkonsole der Welt aus dem Jahr 1972?', answer: 'Magnavox Odyssey', acceptedAnswers: ['Magnavox Odyssey', 'Odyssey'] },
      { points: 500, prompt: 'Welcher Programmierer war federführend an den 3D-Engines von „Doom“ und „Quake“ beteiligt?', answer: 'John Carmack', acceptedAnswers: ['John Carmack', 'Carmack'] },
      { points: 500, prompt: 'Wie heißt das 1995 in Japan erschienene Rollenspiel von Square mit Zeitreisen, entworfen vom „Dream Team“?', answer: 'Chrono Trigger', acceptedAnswers: ['Chrono Trigger'] },
      { points: 500, prompt: 'Wie heißt die berühmte Cheat-Kombination „oben, oben, unten, unten, links, rechts, links, rechts, B, A“?', answer: 'Konami-Code', acceptedAnswers: ['Konami-Code', 'Konami Code'] },
      { points: 500, prompt: 'Wie heißt der fiktive Virus bzw. die Plage in „The Last of Us“, die auf einem realen Pilz basiert?', answer: 'Cordyceps', acceptedAnswers: ['Cordyceps'] },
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
        ...(q.options && q.options.length >= 2 ? { options: q.options } : {}),
        ...(q.flagCode ? { flagCode: q.flagCode } : {}),
        ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
        createdAt: now,
      });
    });
  });

  return { categories, questions };
}
