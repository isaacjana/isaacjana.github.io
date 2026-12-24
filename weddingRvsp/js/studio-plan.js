// Selling: the couple's upgrade screen, and the owner's Business page.
import { PLANS, CURRENCY } from './config.js';
import { esc, planOf, upgradePrice, coupleNames, shortDate, waLink, waPhone, safeUrl, isoOf } from './model.js';
import * as store from './store.js';
import { icon } from './icons.js';
import { $, toast, sheet, closeSheet, confirmSheet, copy, busy, shrink } from './ui.js';
import { S } from './studio.js';

const money = (n) => `${CURRENCY}${Number(n || 0).toLocaleString('en-MY')}`;

// ---- What a couple sees ----
export function upgrade(want) {
    const ev = S.ev, now = PLANS[planOf(ev)];
    const waiting = S.orders.find((o) => o.eventId === ev.id && o.status === 'pending');
    if (waiting) { sheet('Payment being checked', `<p>We have your request for the ${esc(PLANS[waiting.plan]?.name)} plan (${money(waiting.amount)}). It turns on as soon as the payment is confirmed.</p><button class="btn wide" data-shut>OK</button>`); return; }
    const plans = Object.entries(PLANS).filter(([, p]) => p.rank > now.rank);
    const el = sheet('Choose a plan', `<p class="soft">Pay once for this wedding. No subscription.</p>${plans.map(([k, p]) => `<div class="plan" ${k === want ? 'style="border-color:var(--act)"' : ''}><div class="between"><h2>${esc(p.name)}</h2><p class="cost">${money(upgradePrice(ev, k))}</p></div>${now.price ? `<p class="hint">You’ve already paid ${money(now.price)}, so you only pay the difference.</p>` : ''}<ul class="ticks">${p.features.map((f) => `<li>${icon.check}${esc(f)}</li>`).join('')}</ul><button class="btn wide ${k === (want || 'card') || plans.length === 1 ? '' : 'quiet'}" data-buy="${k}">Choose ${esc(p.name)}</button></div>`).join('')}`);
    el.onclick = (e) => { const b = e.target.closest('[data-buy]'); if (b) pay(b, b.dataset.buy); };
}
async function pay(btn, plan) {
    const ev = S.ev, amount = upgradePrice(ev, plan);
    if (store.DEMO) { await store.setPlan(ev.id, plan); closeSheet(); toast(`Demo: ${PLANS[plan].name} is on`); return; }
    const p = await busy(btn, () => store.getPay(), 'We couldn’t load the payment details. Try again.');
    if (!p) return;
    const link = safeUrl(p[`link_${plan}`]);
    const ready = p.qr || p.number || link;
    const el = sheet(`${PLANS[plan].name}, ${money(amount)}`, `
        ${ready ? `<div class="paybox">${link && !PLANS[planOf(ev)].price ? `<a class="btn wide" href="${esc(link)}" target="_blank" rel="noopener">Pay by card or online banking</a>` : ''}${p.qr ? `<img src="${esc(p.qr)}" alt="Payment QR">` : ''}${p.number ? `<p><b>${esc(p.number)}</b><br>${esc([p.name, p.bank].filter(Boolean).join(', '))}</p><div><button class="btn small quiet" style="background:#fff" id="py-copy">${icon.copy}Copy number</button></div>` : ''}</div>
        <label class="field"><span>Payment reference</span><input id="py-ref" maxlength="80" placeholder="From your receipt"><small>So we can match your payment.</small></label>`
        : `<p>Send your request and we’ll reply to ${esc(S.user.email)} with how to pay. You won’t be charged now.</p>`}
        <p class="error" id="py-err" role="alert" hidden></p><button class="btn big wide" id="py-ok">${ready ? 'I’ve paid' : 'Request this plan'}</button>`);
    if (p.number) $('#py-copy', el).onclick = () => copy(p.number.replace(/\s/g, ''), 'Number copied');
    $('#py-ok', el).onclick = (e) => busy(e.target, async () => {
        const reference = $('#py-ref', el)?.value.trim() || '';
        if (ready && !reference) { $('#py-err', el).hidden = false; $('#py-err', el).textContent = 'Add the reference from your receipt first.'; $('#py-ref', el).focus(); return; }
        await store.createOrder(S.user, ev, { plan, amount, reference });
        const text = `Hi, I’ve ${ready ? 'paid' : 'requested'} the ${PLANS[plan].name} plan (${money(amount)}) for ${coupleNames(ev)}.${reference ? ` Reference: ${reference}` : ''}`;
        sheet('Thank you', `<p>${ready ? 'We’ll confirm your payment and turn on your plan.' : 'We’ll email you how to pay.'} You can keep working in the meantime.</p>${waPhone(p.whatsapp) ? `<a class="btn wide" href="${esc(waLink(p.whatsapp, text))}" target="_blank" rel="noopener">${icon.chat}${ready ? 'Send your receipt on WhatsApp' : 'Message us on WhatsApp'}</a>` : ''}<button class="btn quiet wide" data-shut>Done</button>`);
    });
}

// ---- What the owner sees ----
let all = null, orders = null, page = null, upgraded = false;
export function adminStart(user) {
    const oops = (err) => { console.error(err); if (page?.isConnected) page.innerHTML = '<div class="empty"><h2>The database refused</h2><p>Publish firestore.rules in the Firebase console, then reload this page.</p></div>'; };
    store.watchOrders((o) => { orders = o; draw(); badge(); }, oops);
    store.watchAll(async (l) => {
        all = l; draw();
        if (upgraded) return;
        upgraded = true;
        const n = await store.upgradeOld(user, l).catch((err) => { console.error(err); return 0; });
        if (n) toast(`${n} older ${n === 1 ? 'wedding' : 'weddings'} updated`);
    }, oops);
}
const badge = () => { const n = orders?.filter((o) => o.status === 'pending').length; const a = $('a[href="#/business"]'); if (a) a.textContent = n ? `Business (${n})` : 'Business'; };
export function business(el) {
    page = el;
    el.innerHTML = `<div class="stack" style="gap:32px"><h1>Business</h1><div id="b-nums" class="nums"></div><section id="b-orders" class="stack"></section><section id="b-pay" class="stack"></section><section id="b-all" class="stack"></section></div>`;
    draw(); paySection();
}
function draw() {
    if (!page?.isConnected || !orders || !all || !$('#b-nums', page)) return;
    const paid = orders.filter((o) => o.status === 'paid'), sum = (l) => l.reduce((n, o) => n + (Number(o.amount) || 0), 0);
    const month = isoOf(new Date()).slice(0, 7);
    const open = orders.filter((o) => o.status === 'pending').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    $('#b-nums', page).innerHTML = `<div class="num yes"><b>${money(sum(paid.filter((o) => isoOf(new Date(o.paidAt)).startsWith(month))))}</b><span>this month</span></div><div class="num"><b>${money(sum(paid))}</b><span>all time</span></div><div class="num"><b>${all.length}</b><span>${all.length === 1 ? 'wedding' : 'weddings'}</span></div>`;
    $('#b-orders', page).innerHTML = `<h2>Payments to check</h2>${open.length ? `<ul class="list">${open.map((o) => `<li class="item" style="flex-wrap:wrap"><div class="main"><b>${esc(o.names)}, ${money(o.amount)}</b><span>${esc(PLANS[o.plan]?.name || o.plan)}, ${esc(o.email)}<br>${o.reference ? `Reference: ${esc(o.reference)}` : 'No reference. Send them payment details.'}</span></div><button class="btn small" data-ok="${o.id}">Approve</button><button class="btn small quiet" data-no="${o.id}">Decline</button></li>`).join('')}</ul>` : '<p class="soft">Nothing waiting.</p>'}`;
    $('#b-all', page).innerHTML = `<h2>All weddings</h2><div class="scroll"><table><thead><tr><th>Couple</th><th>Date</th><th>Card</th><th>Plan</th></tr></thead><tbody>${[...all].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map((e) => `<tr><td><a href="#/w/${e.id}/home">${esc(coupleNames(e))}</a></td><td>${esc(shortDate(e.isoDate) || 'Not set')}</td><td>${e.published ? 'Live' : 'Draft'}</td><td><label class="sr" for="pl-${e.id}">Plan for ${esc(coupleNames(e))}</label><select id="pl-${e.id}" data-plan-for="${e.id}">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}" ${k === planOf(e) ? 'selected' : ''}>${p.name}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
    badge();
}
async function paySection() {
    const p = await store.getPay().catch(() => ({}));
    const el = $('#b-pay', page);
    if (!el) return;
    const f = (k, label, ph = '', extra = '') => `<label class="field"><span>${label}</span><input name="${k}" value="${esc(p[k])}" placeholder="${ph}" ${extra}></label>`;
    const done = p.qr || p.number || p.link_card;
    el.innerHTML = `<h2>How customers pay you</h2>${done ? '' : '<div class="next"><h3>Set this up before you sell</h3><p>Until you do, customers can only send a request, and you’ll have to email them.</p></div>'}
        <form class="stack" id="pay-form" style="max-width:640px"><div class="two">${f('bank', 'Bank or DuitNow type')}${f('number', 'Account or DuitNow number')}</div><div class="two">${f('name', 'Account name')}${f('whatsapp', 'WhatsApp for receipts', '012-345 6789', 'type="tel"')}</div>
        <div><span class="label">Payment QR</span><div class="row">${p.qr ? `<img src="${esc(p.qr)}" alt="Your payment QR" width="96">` : ''}<input type="file" accept="image/*" id="pay-qr" aria-label="Payment QR image"></div></div>
        ${f('link_card', `Payment link for ${PLANS.card.name}, ${money(PLANS.card.price)}`, 'Optional, from Stripe, Billplz or ToyyibPay', 'type="url"')}${f('link_day', `Payment link for ${PLANS.day.name}, ${money(PLANS.day.price)}`, 'Optional', 'type="url"')}<div><button class="btn">Save payment details</button></div></form>`;
    $('#pay-form', el).onsubmit = (e) => {
        e.preventDefault();
        busy(e.submitter, async () => {
            const data = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, String(v).trim()]));
            const file = $('#pay-qr', el).files[0];
            if (file) data.qr = await shrink(file, 900);
            await store.savePay(data); toast('Payment details saved'); paySection();
        });
    };
}
document.addEventListener('change', (e) => { const id = e.target.dataset?.planFor; if (id) busy(e.target, async () => { await store.setPlan(id, e.target.value); toast('Plan changed'); }); });
document.addEventListener('click', async (e) => {
    const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
    if (!ok && !no) return;
    const o = orders.find((x) => x.id === (ok || no).dataset[ok ? 'ok' : 'no']);
    if (ok && await confirmSheet(`Approve ${money(o.amount)}?`, `Check that the money has reached your account first. This turns on ${PLANS[o.plan].name} for ${o.names}.`, 'Approve payment')) busy(null, async () => { await store.approveOrder(o); toast(`${o.names} upgraded`); });
    if (no && await confirmSheet('Decline this payment?', 'The customer can send a new request.', 'Decline')) busy(null, async () => { await store.rejectOrder(o); toast('Declined'); });
});
