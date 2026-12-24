// Words guests see, in the three languages a card can use.
export const LANG_SHORT = { en: 'EN', ms: 'BM', zh: '中文' };
export const LANGS = { en: 'English', ms: 'Bahasa Melayu', zh: '中文' };

const T = {
    en: {
        weddingOf: 'The wedding of', dear: 'Dear {name}', opening: 'You’re invited', reply: 'Reply', open: 'Open invitation', details: 'See the details',
        toGo: '{n} days to go', tomorrow: 'Tomorrow', today: 'Today', married: 'Just married',
        whenWhere: 'When and where', directions: 'Google Maps', waze: 'Waze', calendar: 'Calendar', googleCal: 'Google Calendar', appleCal: 'Apple or other calendar',
        map: 'Map', dress: 'What to wear', notes: 'Good to know', photos: 'Photos', registry: 'Gift registry', viewRegistry: 'View registry',
        gift: 'Money gift', giftText: 'Your presence is the gift. If you would like to give more, you can use the details here.', copy: 'Copy number', copied: 'Copied', saveQr: 'Save QR image',
        contacts: 'Questions? Ask us', call: 'Call', whatsapp: 'WhatsApp',
        rsvp: 'Will you be there?', rsvpBy: 'Please reply by {date}', yes: 'Yes, we’ll be there', no: 'Sorry, can’t make it',
        name: 'Your name', namePh: 'Name as we know you', howMany: 'How many of you?', upTo: 'We’ve kept up to {n} seats for you', reserved: 'We’ve kept 1 seat for you', fewer: 'One fewer', more: 'One more',
        food: 'Any food needs?', foodPh: 'Allergies or anything else', message: 'A message for the couple', optional: 'optional',
        send: 'Send reply', update: 'Update reply', sending: 'Sending…', pick: 'Choose yes or no first.', needName: 'Please add your name.',
        thanksYes: 'See you there, {name}!', thanksNo: 'Thank you for telling us, {name}.', thanksYesSub: 'We have you down for {n}.', thanksNoSub: 'We’ll miss you on the day.',
        change: 'Change my reply', pass: 'Show this at the door', table: 'Table {t}', closed: 'Replies are closed. Please contact the couple directly.', byInvite: 'To reply, open the personal link the couple sent you.',
        failed: 'That didn’t send. Check your connection and try again.', sample: 'This is a sample card, so nothing was sent.',
        notFound: 'We can’t find this invitation', notFoundSub: 'The link may be incomplete, or the couple hasn’t published it yet. Ask them to send it again.', offline: 'We can’t load this invitation', offlineSub: 'Check your connection, then try again.', retry: 'Try again',
        foods: ['Vegetarian', 'Vegan', 'Halal', 'No beef', 'No pork', 'No seafood', 'Nut allergy'], madeWith: 'Made with {brand}', ceremony: 'Ceremony',
        inviteMsg: 'Hi {name}, we’re getting married! You’re invited to the wedding of {couple} on {date}.\n\nOpen your invitation and let us know if you can come:\n{link}',
        remindMsg: 'Hi {name}, we’re finalising the guest list for our wedding on {date}. Could you let us know if you can come?\n{link}',
    },
    ms: {
        weddingOf: 'Majlis perkahwinan', dear: 'Kepada {name}', opening: 'Anda dijemput', reply: 'Jawab', open: 'Buka jemputan', details: 'Lihat butiran',
        toGo: '{n} hari lagi', tomorrow: 'Esok', today: 'Hari ini', married: 'Selamat pengantin baru',
        whenWhere: 'Tarikh dan tempat', directions: 'Google Maps', waze: 'Waze', calendar: 'Kalendar', googleCal: 'Google Calendar', appleCal: 'Apple atau kalendar lain',
        map: 'Peta', dress: 'Tema pakaian', notes: 'Maklumat tambahan', photos: 'Gambar', registry: 'Senarai hadiah', viewRegistry: 'Lihat senarai',
        gift: 'Salam kaut', giftText: 'Kehadiran anda sudah memadai. Jika ingin memberi, anda boleh gunakan maklumat di sini.', copy: 'Salin nombor', copied: 'Disalin', saveQr: 'Simpan imej QR',
        contacts: 'Ada soalan? Hubungi kami', call: 'Telefon', whatsapp: 'WhatsApp',
        rsvp: 'Adakah anda akan hadir?', rsvpBy: 'Sila jawab sebelum {date}', yes: 'Ya, kami hadir', no: 'Maaf, tidak dapat hadir',
        name: 'Nama anda', namePh: 'Nama yang kami kenali', howMany: 'Berapa orang?', upTo: 'Kami simpan sehingga {n} tempat untuk anda', reserved: 'Kami simpan 1 tempat untuk anda', fewer: 'Kurangkan', more: 'Tambah',
        food: 'Keperluan makanan?', foodPh: 'Alahan atau lain-lain', message: 'Ucapan untuk pengantin', optional: 'pilihan',
        send: 'Hantar jawapan', update: 'Kemas kini jawapan', sending: 'Menghantar…', pick: 'Pilih hadir atau tidak dahulu.', needName: 'Sila isi nama anda.',
        thanksYes: 'Jumpa nanti, {name}!', thanksNo: 'Terima kasih kerana memaklumkan, {name}.', thanksYesSub: 'Kami catatkan {n} orang.', thanksNoSub: 'Semoga berjumpa di lain masa.',
        change: 'Tukar jawapan', pass: 'Tunjukkan ini di pintu masuk', table: 'Meja {t}', closed: 'Jawapan telah ditutup. Sila hubungi pengantin terus.', byInvite: 'Untuk menjawab, buka pautan peribadi yang dihantar oleh pengantin.',
        failed: 'Jawapan tidak dihantar. Semak sambungan internet dan cuba lagi.', sample: 'Ini kad contoh, jadi tiada apa-apa dihantar.',
        notFound: 'Jemputan ini tidak dijumpai', notFoundSub: 'Pautan mungkin tidak lengkap atau belum diterbitkan. Minta pengantin hantar semula.', offline: 'Jemputan tidak dapat dibuka', offlineSub: 'Semak sambungan internet dan cuba lagi.', retry: 'Cuba lagi',
        foods: ['Vegetarian', 'Vegan', 'Halal', 'Tanpa daging lembu', 'Tanpa makanan laut', 'Alahan kacang'], madeWith: 'Dibuat dengan {brand}', ceremony: 'Majlis',
        inviteMsg: 'Salam {name}, kami bakal berkahwin! Anda dijemput ke majlis perkahwinan {couple} pada {date}.\n\nBuka jemputan dan maklumkan kehadiran anda:\n{link}',
        remindMsg: 'Salam {name}, kami sedang memuktamadkan senarai tetamu untuk majlis pada {date}. Boleh maklumkan sama ada anda dapat hadir?\n{link}',
    },
    zh: {
        weddingOf: '诚邀出席婚礼', dear: '致 {name}', opening: '诚邀您出席', reply: '回复', open: '打开请柬', details: '查看详情',
        toGo: '还有 {n} 天', tomorrow: '明天', today: '就在今天', married: '新婚快乐',
        whenWhere: '时间与地点', directions: 'Google 地图', waze: 'Waze', calendar: '日历', googleCal: 'Google 日历', appleCal: 'Apple 或其他日历',
        map: '地图', dress: '着装', notes: '温馨提示', photos: '照片', registry: '礼物清单', viewRegistry: '查看清单',
        gift: '礼金', giftText: '您的到来就是最好的礼物。若想表达心意，可使用以下资料。', copy: '复制号码', copied: '已复制', saveQr: '保存二维码',
        contacts: '有疑问？请联系我们', call: '电话', whatsapp: 'WhatsApp',
        rsvp: '您会出席吗？', rsvpBy: '请于 {date} 前回复', yes: '会，我们一定到', no: '抱歉，无法出席',
        name: '您的姓名', namePh: '请填写姓名', howMany: '一共几位？', upTo: '我们为您预留了最多 {n} 个座位', reserved: '我们为您预留了 1 个座位', fewer: '减少一位', more: '增加一位',
        food: '饮食需要', foodPh: '过敏或其他要求', message: '给新人的祝福', optional: '选填',
        send: '发送回复', update: '更新回复', sending: '发送中…', pick: '请先选择是否出席。', needName: '请填写您的姓名。',
        thanksYes: '{name}，到时见！', thanksNo: '谢谢您的回复，{name}。', thanksYesSub: '已为您登记 {n} 位。', thanksNoSub: '很遗憾当天见不到您。',
        change: '更改回复', pass: '入场时请出示', table: '第 {t} 桌', closed: '回复已截止，请直接联系新人。', byInvite: '请打开新人发给您的专属链接回复。',
        failed: '发送失败，请检查网络后重试。', sample: '这是示例请柬，不会发送任何内容。',
        notFound: '找不到这份请柬', notFoundSub: '链接可能不完整，或新人尚未发布。请让他们重新发送。', offline: '无法打开请柬', offlineSub: '请检查网络后重试。', retry: '重试',
        foods: ['素食', '纯素', '清真', '不吃牛肉', '不吃猪肉', '不吃海鲜', '坚果过敏'], madeWith: '由 {brand} 制作', ceremony: '仪式',
        inviteMsg: '{name}，您好！我们要结婚了！诚邀您出席 {couple} 于 {date} 举行的婚礼。\n\n请打开请柬并回复是否出席：\n{link}',
        remindMsg: '{name}，您好！我们正在确认 {date} 婚礼的宾客名单，请问您能出席吗？\n{link}',
    },
};
export const tr = (lang) => (key, vars = {}) => {
    const s = (T[lang] || T.en)[key] ?? T.en[key] ?? key;
    return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m) : s;
};
export const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
