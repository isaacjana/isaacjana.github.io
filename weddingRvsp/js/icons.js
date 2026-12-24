const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
    check: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), minus: svg('<path d="M5 12h14"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
    pin: svg('<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>'),
    cal: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'),
    chat: svg('<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19Z"/>'), phone: svg('<path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z"/>'),
    home: svg('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1Z"/>'),
    card: svg('<rect x="5" y="3" width="14" height="18" rx="2.500"/><path d="M12 13.500s-3-1.800-3-3.700a1.600 1.600 0 0 1 3-.8 1.600 1.600 0 0 1 3 .8c0 1.900-3 3.700-3 3.700ZM9 17h6"/>'),
    people: svg('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500a6.500 6.500 0 0 1 3.500 5.500"/>'),
    door: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="m8.500 12 2.500 2.500 4.500-5"/>'),
    gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V5a1 1 0 0 1 1-1h10v1"/>'), qr: svg('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2M20 14v6h-6v-1"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), back: svg('<path d="m14 6-6 6 6 6"/>'), next: svg('<path d="m10 6 6 6-6 6"/>'), search: svg('<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4 4"/>'),
    lock: svg('<rect x="5" y="10" width="14" height="10" rx="2.500"/><path d="M8 10V7.500a4 4 0 0 1 8 0V10"/>'), eye: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="2.800"/>'),
    image: svg('<rect x="4" y="5" width="16" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.500"/><path d="m5 17 5-4 3 2.500 3-3 3.500 3"/>'), coin: svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500v9M9.500 9.500h3.700a1.700 1.700 0 0 1 0 3.500h-2.400a1.700 1.700 0 0 0 0 3.500h3.700" transform="translate(0 -1)"/>'),
    play: svg('<path d="M8 5.500v13l10.500-6.500Z"/>'), dots: svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.500"/>'), down: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
};
