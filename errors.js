/* Turns a provider's reply into a professional message. Customers never see the provider's own words;
   the admin gets them in an "[Admin only: ...]" note after the message. */
const RULES = [
  [/not an? \w+ number/i, 'This phone number does not belong to the network you selected. Please check the number and network, then try again.'],
  [/smart ?card|\biuc\b/i, 'The smart card (IUC) number could not be verified. Please check it and try again.'],
  [/meter/i, 'The meter number could not be verified. Please check the number, company and meter type, then try again.'],
  [/mis-?match|do(es)? not match/i, 'The details entered do not match the official record. Please check them and try again.'],
  [/not[ _]found|no (\w+ )?(record|data|result|match)|no \w+ (could be|was) found|does ?n[o']t exist|unable to (find|locate)/i, 'No record was found for the details entered. Please check them and try again.'],
  [/already|duplicate|in progress/i, 'A request for these details already exists. Please check My Requests or My Results before trying again.'],
  [/invalid|incorrect|wrong|not (a )?valid|must be|required|format|bad request|unprocessable/i, 'Some of the details entered are not correct. Please check them and try again.'],
  [/rate limit|too many|busy|paused/i, 'The service is busy right now. Please wait a few minutes and try again.'],
  [/unavailable|temporar|maintenance|switched off|time(d)? ?out|insufficient|wallet|balance|token|api[ _]?key|authori[sz]/i, 'This service is temporarily unavailable. Please try again later.'],
];
const rawOf = r => String((r && (r.message || (r.data && r.data.reason))) || '').slice(0, 160);
function reason(r, fallback) {
  const raw = rawOf(r);
  if (!raw && (!r || (r.status === 'error' && !r.response_code))) return 'The service did not respond in time. Please try again in a few minutes.';
  const hit = RULES.find(([re]) => re.test(raw));
  return hit ? hit[1] : fallback || 'We could not complete this request. Please check the details entered and try again, or contact support.';
}
const adminNote = (r, admin) => admin ? ` [Admin only: provider replied "${rawOf(r) || 'no message'}"; status=${(r && r.status) || '-'}, code=${(r && r.response_code) || '-'}]` : '';
module.exports = { reason, adminNote };
