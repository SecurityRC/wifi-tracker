'use strict';
/* The 14 invited branches and the languages people there use. Countrywide figures from census and statistics offices, checked December 2026.
   They are not a count of delegates. main = national or main language, with where. also = next most used. few = smaller groups. */
window.WTLANG = (() => {
  const own = { English: 'English', Spanish: 'Español', French: 'Français', German: 'Deutsch', Italian: 'Italiano', Polish: 'Polski', Finnish: 'Suomi', Swedish: 'Svenska', Danish: 'Dansk', Norwegian: 'Norsk', Slovenian: 'Slovenščina', Estonian: 'Eesti', Latvian: 'Latviešu', Lithuanian: 'Lietuvių', Icelandic: 'Íslenska', Greenlandic: 'Kalaallisut', Faroese: 'Føroyskt',
    Chinese: '中文', Punjabi: 'ਪੰਜਾਬੀ', Arabic: 'العربية', Tagalog: 'Tagalog', Hindi: 'हिन्दी', Portuguese: 'Português', Turkish: 'Türkçe', Russian: 'Русский', Ukrainian: 'Українська', Albanian: 'Shqip', Croatian: 'Hrvatski', Serbian: 'Српски', Bosnian: 'Bosanski', Catalan: 'Català', Galician: 'Galego', Basque: 'Euskara', 'Haitian Creole': 'Kreyòl ayisyen',
    Mapudungun: 'Mapudungun', Kichwa: 'Kichwa', Quechua: 'Runasimi', Aymara: 'Aymar aru', Nahuatl: 'Nāhuatl', 'Yucatec Maya': 'Maayaʼ tʼaan', 'Kʼicheʼ': 'Kʼicheʼ', 'Qʼeqchiʼ': 'Qʼeqchiʼ', Mam: 'Mam',
    Kaqchikel: 'Kaqchikel', Tseltal: 'Batsʼil kʼop', Tsotsil: 'Batsʼi kʼop', Mixtec: 'Tuʼun savi', Zapotec: 'Diidxazá', Garifuna: 'Garifuna', Miskito: 'Miskitu', 'Ngäbere': 'Ngäbere', Shuar: 'Shuar', 'Asháninka': 'Asháninka', 'Awajún': 'Awajún', Romanian: 'Română', Luxembourgish: 'Lëtzebuergesch', Romansh: 'Rumantsch', Somali: 'Soomaali', Persian: 'فارسی', Belarusian: 'Беларуская', Hungarian: 'Magyar', Macedonian: 'Македонски', 'Trinidadian French Creole': 'Patois' };
  const B = [
    ['Canada', ['Canada'], [['English', ''], ['French', 'mostly Quebec']], ['Spanish', 'Chinese', 'Punjabi', 'Arabic', 'Hindi', 'Tagalog'], ['Italian', 'Ukrainian'], 'Chinese covers Mandarin and Cantonese speakers.'],
    ['Central America', ['Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama'], [['Spanish', 'Mexico, Guatemala, Honduras, El Salvador, Nicaragua, Costa Rica, Panama'], ['English', 'Belize']], ['Nahuatl', 'Kʼicheʼ', 'Qʼeqchiʼ', 'Yucatec Maya', 'Mam'], ['Kaqchikel', 'Tseltal', 'Tsotsil', 'Mixtec', 'Zapotec', 'Garifuna', 'Miskito', 'Ngäbere'], 'In Mexico, about nine in ten speakers of an Indigenous language also speak Spanish.'],
    ['Central Europe', ['Germany', 'Austria', 'Switzerland', 'Luxembourg', 'Liechtenstein'], [['German', 'Germany, Austria, Switzerland, Luxembourg, Liechtenstein'], ['French', 'Switzerland, Luxembourg'], ['Italian', 'Switzerland']], ['English', 'Turkish', 'Russian', 'Arabic', 'Polish', 'Portuguese', 'Albanian'], ['Ukrainian', 'Croatian', 'Serbian', 'Romanian', 'Spanish', 'Luxembourgish', 'Romansh'], ''],
    ['Chile', ['Chile'], [['Spanish', '']], ['Haitian Creole', 'Mapudungun'], ['English', 'Quechua', 'Aymara'], ''],
    ['Cuba', ['Cuba'], [['Spanish', '']], ['Haitian Creole'], ['English'], ''],
    ['Dominican Republic', ['Dominican Republic'], [['Spanish', '']], ['Haitian Creole'], ['English', 'French'], ''],
    ['Ecuador', ['Ecuador'], [['Spanish', '']], ['Kichwa'], ['Shuar', 'English'], 'About 4 in 100 people speak an Indigenous language.'],
    ['Finland', ['Finland', 'Estonia', 'Latvia', 'Lithuania'], [['Finnish', 'Finland'], ['Swedish', 'Finland'], ['Estonian', 'Estonia'], ['Latvian', 'Latvia'], ['Lithuanian', 'Lithuania']], ['Russian', 'English', 'Ukrainian', 'Arabic'], ['Polish', 'Somali', 'Persian'], 'Ask the branch whether delegates are also coming from Estonia, Latvia and Lithuania.'],
    ['Peru', ['Peru'], [['Spanish', '']], ['Quechua', 'Aymara'], ['Asháninka', 'Awajún', 'English'], 'About 14 in 100 people grew up speaking Quechua.'],
    ['Poland', ['Poland'], [['Polish', '']], ['Ukrainian', 'English', 'Russian'], ['Belarusian', 'German'], ''],
    ['Scandinavia', ['Denmark', 'Norway', 'Sweden', 'Iceland', 'Greenland', 'Faroe Islands'], [['Danish', 'Denmark'], ['Norwegian', 'Norway'], ['Swedish', 'Sweden'], ['Icelandic', 'Iceland'], ['Greenlandic', 'Greenland'], ['Faroese', 'Faroe Islands']], ['English', 'Arabic', 'Polish', 'Finnish'], ['Somali', 'Persian', 'Turkish', 'Spanish', 'Bosnian', 'Serbian', 'Croatian'], ''],
    ['Slovenia', ['Slovenia'], [['Slovenian', '']], ['Croatian', 'Serbian', 'Bosnian', 'English', 'Albanian'], ['Italian', 'Hungarian', 'German', 'Macedonian'], ''],
    ['Spain', ['Spain'], [['Spanish', '']], ['Catalan', 'Galician', 'Basque', 'English'], ['Romanian', 'Arabic', 'Portuguese'], 'Catalan includes Valencian.'],
    ['Trinidad & Tobago', ['Trinidad and Tobago'], [['English', '']], ['Spanish'], ['Hindi', 'Trinidadian French Creole', 'Chinese'], 'Ask the branch whether delegates are also coming from nearby islands.'],
  ].map(([name, where, main, also, few, note]) => ({ name, where, main: main.map(([l, w]) => ({ l, w })), also, few, note }));
  const uniq = a => [...new Set(a)], main = uniq(B.flatMap(b => b.main.map(m => m.l))), also = uniq(B.flatMap(b => b.also)).filter(l => !main.includes(l)), few = uniq(B.flatMap(b => b.few)).filter(l => !main.includes(l) && !also.includes(l));
  const n = l => B.filter(b => b.main.some(m => m.l === l)).length, m = l => B.filter(b => b.also.includes(l)).length, by = (x, y) => n(y) - n(x) || m(y) - m(x);
  const where = l => uniq(B.flatMap(b => b.main.filter(x => x.l === l).flatMap(x => { const w = x.w.split(', '); return x.w && w.length < 3 && b.where.length > 1 ? w : [b.name]; })));
  return { B, own, where, main: main.sort(by), also: also.sort(by), few, uses: (l, k) => B.filter(b => k === 'main' ? b.main.some(m => m.l === l) : b[k].includes(l)).map(b => b.name) };
})();
