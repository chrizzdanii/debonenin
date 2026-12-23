/* DEBONE Digital Hub: the guide chapters and ready answers that belong to ONE role. Kept outside public/ so that a customer can never
   download them: they are sent only to a signed-in agent or staff member (and the admin) by POST /api/guide/mine. */
'use strict';
const agent = { title: 'For agents', sections: [
{ id: 'a-what', title: 'What is a verified agent?', blocks: [
  ['p', 'A verified agent is a business owner, cyber-café, POS operator or digital centre that has applied to the owner of the site and been approved. Verified agents pay the **lower agent price** on every service.'],
  ['good', 'This is your own guide. The chapters below explain your agent account and how to use every part of the site.'],
  ['dyn', 'myprice'],
]},
{ id: 'a-prices', title: 'Your agent price', blocks: [
  ['p', 'These are **your** prices today. They are read live from the site, so a price change shows here at once. Download them from **My Price List** to print or share.'],
  ['dyn', 'services'],
]},
{ id: 'a-business', title: 'Running your agent business well', blocks: [
  ['list', [
    'Keep your wallet funded so you can serve customers quickly. Bank transfer has no fee.',
    'Always confirm the number with your customer before pressing Verify Now. A wrong number on a business look-up still costs the fee.',
    'After each job, download the slip and give it to your customer. You can fetch it again later from My Results for 30 days.',
    'Use Transactions to match each job to your records and to see refunds.',
    'Use My Requests to follow IPE, validation and personalisation jobs and tell your customers when they are ready.',
    'Check your wallet balance with the eye icon before a busy day.']],
]},
{ id: 'a-rules', title: 'Rules for agents', blocks: [
  ['list', [
    'Verify only with the consent of the person whose details you are checking.',
    'Do not share your login with staff. Each person should have their own account.',
    'Do not store customers’ slips longer than you need. Delete what you do not need from My Results.',
    'Misuse can lead to removal of agent status, suspension and a report to the authorities.']],
]},
] };
const staff = { title: 'For staff', sections: [
{ id: 't-staff', title: 'Your staff account', blocks: [
  ['p', 'A staff account is a helper account made by the owner. You use the site to serve customers and you pay the staff price.'],
  ['dyn', 'myprice'],
  ['dyn', 'services'],
  ['list', ['Keep your login private. Never share your password or PIN.', 'Check each number with the customer before you press the button.', 'You cannot see admin pages, change prices or move other people’s money.']],
] },
] };
module.exports = { parts: { agent, staff }, qa: { agent: [
['What is a verified agent?', 'A verified agent is a business owner, cyber-café, POS operator or digital centre that applied to the owner of the site and was approved. Verified agents pay the **lower agent price** on every service.', 'a-what', 'meaning verified agent who is agent definition'],
['How can I see how much I save as an agent?', 'Open the **Your agent price** chapter of the guide. It has a live table comparing your agent price.', 'a-prices', 'savings save difference compare agent price table'],
['What are the rules for agents?', 'Verify only with the consent of the person whose details you check, do not share your login with staff, do not keep customers’ slips longer than needed, and know that misuse can lead to removal of agent status, suspension and a report to the authorities.', 'a-rules', 'agent rules conduct allowed not allowed'],
['How can I run my agent business well?', 'Keep your wallet funded, confirm each number with your customer before pressing Verify Now, give the customer the slip (you can fetch it again for 30 days), use Transactions to match jobs to your records and My Requests to follow agency jobs.', 'a-business', 'tips business agent advice customers earn profit'],
], staff: [] } };
