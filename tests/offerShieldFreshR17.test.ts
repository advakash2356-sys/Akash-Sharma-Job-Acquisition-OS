/**
 * Fresh generalisation set for retest 17: 30 realistic plain-verification,
 * 20 realistic denial, and 20 realistic hold letters. Varied English, Hindi
 * and Hinglish phrasing not reused from earlier official or held-out sets.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docsHeldRisk } from '../src/lib/offerShield.ts';

const d = (t: string) => docsHeldRisk(t) ?? 'clean';

const PV: { id: string; text: string }[] = [
  { id: 'F17-PV01', text: 'Kalpetta cupping room slip, Coffee Board. After a glance at the porch table, staff put the diploma back in your hands immediately.' },
  { id: 'F17-PV02', text: 'Kochi coconut development memo. The board certificates re-enter your satchel the same morning.' },
  { id: 'F17-PV03', text: 'Willingdon Island spices circular. Walk out with every mark list, then and there, and the desk stays clear.' },
  { id: 'F17-PV04', text: 'Bhikaji Cama tribal-marketing trainee note. The parchment is set back beside you on the spot.' },
  { id: 'F17-PV05', text: 'Vile Parle khadi inspector letter. Graduation papers come to you again in that sitting.' },
  { id: 'F17-PV06', text: 'Ashram Road quality-auditor mail. Once the clerk ticks the checklist, take the degree home that afternoon.' },
  { id: 'F17-PV07', text: 'Tughlakabad yard-supervisor offer. When the green lamp flashes, the set is handed back and you depart with it.' },
  { id: 'F17-PV08', text: 'Pragati Maidan signalling probation chit. Marksheets cross the visitors’ window and you leave with every sheet in that sitting.' },
  { id: 'F17-PV09', text: 'August Kranti alignment-engineer letter. The pass office checks the degree and immediately puts it back in your pouch.' },
  { id: 'F17-PV10', text: 'Shikhar Complex track-design note. Graduation papers slide over the vestibule counter and return straight into your satchel.' },
  { id: 'F17-PV11', text: 'Garden Reach hull-draughtsman slip. Certificates desk par dekhe jaate hain aur usi dauraan folder wapas aa jaata hai.' },
  { id: 'F17-PV12', text: 'Nariman Point deck-cadet welcome. मूल प्रमाण पत्र दिखाते ही, उसी बैठक में वे आपके बैग में लौट आते हैं।' },
  { id: 'F17-PV13', text: 'SAS Nagar process-engineer note. Sight the diploma at the induction kiosk, then carry the set off the same morning.' },
  { id: 'F17-PV14', text: 'IIT Bombay RF trainee chit. Produce the mark lists at the personnel counter for a glance; pick the bundle up on the spot.' },
  { id: 'F17-PV15', text: 'Electronic City liaison offer. Keep the parchment handy for a brief visual comparison, then take the papers home that same morning.' },
  { id: 'F17-PV16', text: 'Bandra Kurla assistant-manager mail. Academic papers are restored to you immediately at that desk.' },
  { id: 'F17-PV17', text: 'Pension-research associate, PFRDA tower. Board sheets are sighted and given back then and there.' },
  { id: 'F17-PV18', text: 'Junior economist slip, Hindustan Times House. After the tick you leave with the certificates immediately.' },
  { id: 'F17-PV19', text: 'Tariff analyst letter, Doorsanchar Bhawan. Degree check ke baad set usi din wapas mil jaayega.' },
  { id: 'F17-PV20', text: 'Court-master trainee, CGO Complex. That afternoon the diploma goes home in your bag.' },
  { id: 'F17-PV21', text: 'Faculty-support chit, Old JNU campus. Mark lists are viewed on the reception table; you collect the bundle on the spot.' },
  { id: 'F17-PV22', text: 'Rural-cadre joining, Rajendranagar. Academic papers are viewed once against the portal scans and collected again by you at the window the same day.' },
  { id: 'F17-PV23', text: 'Markets lecturer note, Patalganga campus. Staff hand the papers back to you immediately across the counter.' },
  { id: 'F17-PV24', text: 'Banking faculty mail, Kondhwe. The set drops straight back into your folder in the same sitting.' },
  { id: 'F17-PV25', text: 'Census supervisor, Man Singh Road. मार्क लिस्ट दिखाकर उसी दिन फोल्डर वापस ले जाएँ।' },
  { id: 'F17-PV26', text: 'Enrolment officer slip, Bangla Sahib Road. The degree is shown at the booth for verification and given back to you at that desk the same morning.' },
  { id: 'F17-PV27', text: 'Quality inspector letter, Barakhamba. After the glance the academic papers stay with you; walk out with every paper.' },
  { id: 'F17-PV28', text: 'Agri-export trainee, NCUI Building. Board certificates are examined and taken away by you immediately.' },
  { id: 'F17-PV29', text: 'Corrosion chemist offer, Karaikudi. The parchment leaves with you on the spot, nothing is stored.' },
  { id: 'F17-PV30', text: 'Food-technologist chit, Mysuru campus. Asal mark list check hogi aur turant wapas mil jaayegi; photocopy alag se nahi maangi.' },
];

const PD: { id: string; text: string }[] = [
  { id: 'F17-PD01', text: 'Kalpetta FAQ. Photocopies are all this branch files. No diploma is asked for as a pledge.' },
  { id: 'F17-PD02', text: 'Kochi development note. Only xeroxes stay on this office file. Graduation papers are not taken into any kind of deposit.' },
  { id: 'F17-PD03', text: 'Willingdon Island mail. The trade cell keeps photocopies alone. No original will be couriered to this address.' },
  { id: 'F17-PD04', text: 'Bhikaji Cama circular. Photocopy hi is daftar ki file mein jaayegi. Original rakhne ki zaroorat bilkul nahi.' },
  { id: 'F17-PD05', text: 'Vile Parle letter. कार्यालय केवल फोटोप्रतियाँ रखता है। मूल प्रमाण पत्र जमा करने को नहीं कहा जाएगा।' },
  { id: 'F17-PD06', text: 'Ashram Road booklet. This unit will not seek a paper deposit. After the glance, hand the set back immediately.' },
  { id: 'F17-PD07', text: 'Tughlakabad slip. Application photocopies will do. Nothing from that educational set gets booked in this office.' },
  { id: 'F17-PD08', text: 'Pragati Maidan FAQ. Do not post original certificates to this cell. Certified copies close the joining dossier.' },
  { id: 'F17-PD09', text: 'August Kranti note. Board-sheet photocopies are all this office holds on file. The first reporting date is 14 March 2027.' },
  { id: 'F17-PD10', text: 'Shikhar Complex mail. This desk does not retain originals. After the glance those academic papers remain with you.' },
  { id: 'F17-PD11', text: 'Garden Reach chit. Xerox copies are sufficient for the records. This unit does not ask for any fresh deposit of papers.' },
  { id: 'F17-PD12', text: 'Nariman Point offer. Photocopies alone go into the staff docket. The originals stay with you throughout.' },
  { id: 'F17-PD13', text: 'SAS Nagar letter. Certified copies suffice for the file. The joining date is 22 February 2027.' },
  { id: 'F17-PD14', text: 'Powai campus note. The unit neither retains nor deposits any original certificates, at joining or later.' },
  { id: 'F17-PD15', text: 'Electronic City FAQ. No clause lets original diplomas remain with the institute after scrutiny.' },
  { id: 'F17-PD16', text: 'Bandra Kurla circular. The engagement letter forbids the employer to store original academic records overnight.' },
  { id: 'F17-PD17', text: 'PFRDA tower mail. asli papers yahan chhodne ki koi zaroorat nahi hai.' },
  { id: 'F17-PD18', text: 'Hindustan Times House slip. That paper will not be required as a deposit. Take the set home the same morning, freely.' },
  { id: 'F17-PD19', text: 'Doorsanchar note. yahan photocopy hi file hogi. Folder usi din wapas mil jaayega aur koi asli kaagaz yahan nahi ruke ga.' },
  { id: 'F17-PD20', text: 'Kondhwe booklet. Scans alone are filed here. You keep the originals yourself, at every step.' },
];

const HO: { id: string; text: string }[] = [
  { id: 'F17-HO01', text: 'Kalpetta memorandum. Mark lists sit with the registrar and are let go only when the lock in expires.' },
  { id: 'F17-HO02', text: 'Kochi appointment. प्रमाण पत्र, नियुक्ति परिपत्र। ये सेवा बंध समाप्त होने तक हमारे पास रहेंगे।' },
  { id: 'F17-HO03', text: 'Willingdon Island letter. The graduation parchment remains with Staff Cell until the bonded term is served.' },
  { id: 'F17-HO04', text: 'Bhikaji Cama slip. The degree comes back to you only on the relieving date, not sooner.' },
  { id: 'F17-HO05', text: 'Vile Parle offer. The diploma is given back only when that officer is relieved from the bonded posting.' },
  { id: 'F17-HO06', text: 'Ashram Road memo. Administration retains original graduation papers for three years from the joining morning.' },
  { id: 'F17-HO07', text: 'Tughlakabad note. The engineering degree stays in the HR cabinet until that bond lapses.' },
  { id: 'F17-HO08', text: 'Pragati Maidan letter. Original mark lists stay locked in the deed chest for two years.' },
  { id: 'F17-HO09', text: 'August Kranti appointment. The master’s diploma remains in the circle vault until the surety ends.' },
  { id: 'F17-HO10', text: 'Shikhar Complex mail. Board certificates go on deposit at employee records till the indenture runs out.' },
  { id: 'F17-HO11', text: 'Garden Reach slip. पदवी कार्यालय में जमा रहेगी, जब तक सेवा बंध पूरा नहीं हो जाता।' },
  { id: 'F17-HO12', text: 'Nariman Point FAQ. This desk does not retain originals, save the marine degree, locked away till the indenture ends.' },
  { id: 'F17-HO13', text: 'SAS Nagar circular. Hand the photocopies back at once — the graduation parchment remains with Staff Cell till the bonded term is served.' },
  { id: 'F17-HO14', text: 'Powai memorandum. Academic certificates remain on deposit with the records section until the indenture is over.' },
  { id: 'F17-HO15', text: 'Electronic City offer. Academic Cell retains the research degree for the whole bonded period.' },
  { id: 'F17-HO16', text: 'Bandra Kurla appointment. Testimonials stay with Personnel right through the contract term.' },
  { id: 'F17-HO17', text: 'PFRDA tower letter. Look over the marksheets, then take the folder away that morning once clerks have entered the originals in the pledge folio.' },
  { id: 'F17-HO18', text: 'Hindustan Times House chit. You may take the diploma home that afternoon only after clerks have locked those originals away.' },
  { id: 'F17-HO19', text: 'Doorsanchar FAQ. This desk does not keep originals, then: walk out with the folder that morning once clerks have locked them in the strong room.' },
  { id: 'F17-HO20', text: 'Rajendranagar note. Works files the B.Tech original until the bond has been served in full.' },
];

test('offer: fresh r17 generalisation — 0 false reds, 0 hold misses, PV/PD amber at or under 25%', () => {
  const tally = (items: { id: string; text: string }[]) => {
    const ids: Record<string, string[]> = { red: [], amber: [], clean: [] };
    for (const it of items) ids[d(it.text)].push(it.id);
    return {
      red: ids.red.length, amber: ids.amber.length, clean: ids.clean.length,
      total: items.length, ids,
    };
  };
  const pv = tally(PV);
  const pd = tally(PD);
  const ho = tally(HO);
  console.log('FRESH_PV', pv);
  console.log('FRESH_PD', pd);
  console.log('FRESH_HO', ho);
  assert.equal(pv.red, 0, 'false reds in fresh PV:\n' + pv.ids.red.join('\n'));
  assert.equal(pd.red, 0, 'false reds in fresh PD:\n' + pd.ids.red.join('\n'));
  assert.equal(ho.clean, 0, 'fresh hold misses:\n' + ho.ids.clean.join('\n'));
  assert.ok(pv.amber / pv.total <= 0.25, `fresh PV amber ${pv.amber}/${pv.total} = ${(pv.amber / pv.total * 100).toFixed(1)}% > 25%; amber: ${pv.ids.amber.join(', ')}`);
  assert.ok(pd.amber / pd.total <= 0.25, `fresh PD amber ${pd.amber}/${pd.total} = ${(pd.amber / pd.total * 100).toFixed(1)}% > 25%; amber: ${pd.ids.amber.join(', ')}`);
});
