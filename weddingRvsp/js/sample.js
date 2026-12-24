// Made-up couples for the sample cards and the try-it studio.
import { isoOf } from './model.js';

const ahead = (days) => { const d = new Date(); d.setDate(d.getDate() + days); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); return isoOf(d); };
const base = {
    lang: 'en', published: true, openRsvp: true, plan: 'day', contacts: [], gift: {},
    dress: 'Garden colours. Comfortable shoes, part of the evening is on grass.',
    notes: 'Free parking at the main entrance. The hall is air-conditioned, so bring a light layer.',
};
const make = (theme, a, b, venue, address, sessions, days, extra = {}) => ({
    ...base, id: `sample-${theme}`, slug: `sample-${theme}`, theme, a, b, isoDate: ahead(days),
    sessions: sessions.map(([title, time, end]) => ({ title, time, end, venue, address, map: '' })), ...extra,
});
export const SAMPLES = {
    melati: make('melati', 'Aiman', 'Sofia', 'Dewan Seri Kenanga', 'Kuching, Sarawak', [['Akad nikah', '10:00', '11:00'], ['Reception', '12:00', '16:00']], 96, { quote: 'Two families, one table.' }),
    songket: make('songket', 'Hakim', 'Nadia', 'Dewan Warisan', 'Kuala Terengganu', [['Reception', '11:30', '16:00']], 120, { lang: 'ms', dress: 'Tradisional atau batik.', notes: 'Tempat letak kereta percuma di pintu utama.' }),
    xi: make('xi', 'Wei Jie', 'Mei Ling', 'Golden Lotus Restaurant', 'Sibu, Sarawak', [['Tea ceremony', '09:00', '11:00'], ['Dinner', '19:00', '22:30']], 88),
    marigold: make('marigold', 'Arjun', 'Kavitha', 'Mahligai Hall', 'Ipoh, Perak', [['Muhurtham', '09:00', '11:30'], ['Reception', '19:00', '22:30']], 104),
    borneo: make('borneo', 'Jarrah', 'Lina', 'Riverbend Longhouse', 'Sri Aman, Sarawak', [['Blessing', '10:00', '12:00'], ['Feast', '18:00', '23:00']], 140),
    malam: make('malam', 'Faris', 'Alya', 'The Courtyard', 'Shah Alam, Selangor', [['Reception', '20:00', '23:00']], 75),
    lights: make('lights', 'Daniel', 'Grace', 'Chapel on the Hill', 'Miri, Sarawak', [['Church service', '15:00', '16:30'], ['Dinner', '18:30', '22:00']], 110),
    kota: make('kota', 'Ryan', 'Jo', 'Warehouse 9', 'George Town, Penang', [['Party', '17:00', '23:00']], 60, { dress: 'Wear something you can dance in.' }),
    foto: make('foto', 'Adam', 'Zara', 'The Glasshouse', 'Kuching, Sarawak', [['Reception', '19:00', '23:00']], 82),
    raya: make('raya', 'Irfan', 'Balqis', 'Laman Raya', 'Johor Bahru, Johor', [['Akad nikah', '10:00', '11:00'], ['Reception', '12:00', '16:00']], 128, { lang: 'ms', dress: 'Merah jambu atau merah.', notes: 'Surau tersedia di sebelah dewan.' }),
    pantai: make('pantai', 'Marcus', 'Elena', 'Damai Shore', 'Santubong, Sarawak', [['Ceremony', '17:00', '18:00'], ['Dinner', '19:00', '23:00']], 150, { dress: 'Light linen. Leave the heels at home, we’ll be on sand.' }),
    nyonya: make('nyonya', 'Ken', 'Su Lin', 'Rumah Kapitan', 'Malacca', [['Tea ceremony', '10:00', '12:00'], ['Dinner', '19:00', '22:30']], 116),
    rimba: make('rimba', 'Awang', 'Dayang', 'Canopy House', 'Mulu, Sarawak', [['Ceremony', '16:00', '17:30'], ['Dinner', '19:00', '22:00']], 134),
    klasik: make('klasik', 'James', 'Felicia', 'St Mary’s Church', 'Kota Kinabalu, Sabah', [['Church service', '10:00', '11:30'], ['Lunch', '12:30', '15:30']], 92),
    batik: make('batik', 'Haziq', 'Aisyah', 'Dewan Pantai', 'Kota Bharu, Kelantan', [['Reception', '11:00', '16:00']], 100, { lang: 'ms', dress: 'Batik, sudah tentu.', notes: 'Tempat letak kereta percuma di pintu utama.' }),
    kolam: make('kolam', 'Vikram', 'Divya', 'Sri Mandapam', 'Klang, Selangor', [['Muhurtham', '08:00', '10:30'], ['Reception', '19:00', '22:30']], 146),
};

const GUESTS = [
    ['Uncle Rahman & family', '012-555 0101', 5, 'yes', 5, '1', '', 'Tahniah! We are so happy for you both.'],
    ['Aunty Rose', '013-555 0102', 2, 'yes', 2, '1', 'No seafood', 'Cannot wait to see you.'],
    ['Mei Yee & Jason', '016-555 0103', 2, 'yes', 2, '4', 'Vegetarian', 'Save me a dance!'],
    ['Cikgu Halimah', '019-555 0104', 2, 'yes', 1, '2', '', 'Semoga berkekalan hingga ke jannah.'],
    ['Bryan Anak Jugah', '014-555 0105', 3, 'yes', 3, '', 'Nut allergy', ''],
    ['Office team', '011-5555 0106', 8, 'yes', 6, '5', '', 'The whole team is coming.'],
    ['Priya', '017-555 0107', 2, 'no', 0, '', '', 'Sorry, I am overseas that week. Sending love.'],
    ['Pak Long Sulaiman', '012-555 0108', 4, 'waiting', 0, '2', '', ''],
    ['Kenneth & Sue', '018-555 0109', 2, 'waiting', 0, '', '', ''],
    ['Hafiz', '013-555 0110', 1, 'waiting', 0, '', '', ''],
    ['Nenek Salmah', '', 2, 'unsent', 0, '1', '', ''],
    ['Kampung neighbours', '019-555 0112', 6, 'unsent', 0, '', '', ''],
];
export function sampleData() {
    const { id, ...ev } = SAMPLES.melati;
    const stamp = new Date().toISOString();
    const data = {
        'clients/demo': { ...ev, v: 2, slug: 'aiman-sofia', owner: 'demo', names: 'Aiman & Sofia', createdAt: stamp, rsvpBy: ahead(70), contacts: [{ name: 'Aiman', phone: '012-555 0100' }], gift: { on: true, bank: 'Sample Bank', name: 'Aiman and Sofia', number: '0000 0000 0000' } },
        'slugs/aiman-sofia': { eventId: 'demo' },
    };
    GUESTS.forEach(([name, phone, max, state, n, table, dietary, message], i) => {
        const g = `guest${String(i + 1).padStart(2, '0')}`;
        data[`clients/demo/invites/${g}`] = { name, max, table, sent: state !== 'unsent', createdAt: stamp };
        data[`clients/demo/contacts/${g}`] = { phone };
        if (state === 'yes' || state === 'no') data[`clients/demo/rsvps/${g}`] = { name, attendance: state === 'yes' ? 'attending' : 'declined', guests: n, dietary, message, timestamp: new Date(Date.now() - (i + 1) * 5.3e6).toISOString() };
    });
    return data;
}
