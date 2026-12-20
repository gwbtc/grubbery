'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const CI = require('../desk/gub/nex/shell/ui/contacts/import.js');

test('detectFormat identifies vCard and CSV by extension and content', () => {
  assert.equal(CI.detectFormat('anything', 'friends.vcf'), 'vcard');
  assert.equal(CI.detectFormat('anything', 'EXPORT.VCARD'), 'vcard');
  assert.equal(CI.detectFormat('anything', 'google.csv'), 'csv');
  assert.equal(CI.detectFormat('anything', 'export.tsv'), 'csv');
  assert.equal(CI.detectFormat('\uFEFFBEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada\r\nEND:VCARD', ''), 'vcard');
  assert.equal(CI.detectFormat('Name,Email\nAda,ada@example.com', ''), 'csv');
});

test('isValidShipSyntax validates canonical Urbit phonemes and rejects fake shapes', () => {
  assert.equal(CI.isValidShipSyntax('~zod'), true);
  assert.equal(CI.isValidShipSyntax('marzod'), true);
  assert.equal(CI.isValidShipSyntax('~sampel-palnet'), true);
  assert.equal(CI.isValidShipSyntax('~dozzod-dozzod-dozzod-dozzod'), true);
  assert.equal(CI.isValidShipSyntax('~dozbud-dozbud--dozbud-dozbud-dozbud-dozbud'), true);
  // Shape-valid but non-phonemic strings must be rejected
  assert.equal(CI.isValidShipSyntax('~abc'), false);
  assert.equal(CI.isValidShipSyntax('~abcdef'), false);
  assert.equal(CI.isValidShipSyntax('~abcdef-ghijkl'), false);
  assert.equal(CI.isValidShipSyntax('~zod-bus'), false);
});

test('parseVCard parses vCard 3.0/4.0 with folding, escapes, Apple item groups, and skips PHOTO blobs', () => {
  const vcf = [
    '\uFEFFBEGIN:VCARD',
    'VERSION:3.0',
    'FN:Alice\\, Smith',
    'N:Smith;Alice;;;',
    'item1.EMAIL;TYPE=WORK:alice@work.example',
    'EMAIL;TYPE=HOME,PREF:alice@home.example',
    'EMAIL;TYPE=WORK:ALICE@WORK.EXAMPLE',
    'TEL;TYPE=HOME:+1 555-010-1000',
    'TEL;TYPE=CELL,PREF:+1 (555) 010-2000',
    'ORG:Acme Corp;Engineering',
    'TITLE:Principal Engineer',
    'ADR;TYPE=WORK:;;123 Main St;Austin;TX;78701;USA',
    'URL:https://alice.example',
    'NOTE:Met at Urbit Assembly\\nFollow',
    '  up about Grubbery',
    'CATEGORIES:Friends,Core,friends',
    'PHOTO;ENCODING=b;TYPE=JPEG:AAAAABBBBBCCCCC1234567890',
    'X-URBIT:sampel-palnet',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:4.0',
    'N:Lovelace;Ada;;Dr.;',
    'IMPP:urbit:~bus',
    'EMAIL:ada@analytical.org',
    'TEL:tel:+44-20-7946-0958',
    'END:VCARD'
  ].join('\r\n');

  const res = CI.parseVCard(vcf);
  assert.equal(res.format, 'vcard');
  assert.equal(res.warnings.length, 0);
  assert.equal(res.contacts.length, 2);

  const c1 = res.contacts[0];
  assert.equal(c1.nickname, 'Alice, Smith');
  assert.equal(c1.ship, '~sampel-palnet');
  assert.equal(c1.email, 'alice@home.example');
  assert.equal(c1.other_emails, 'alice@work.example');
  assert.equal(c1.phone, '+1 (555) 010-2000');
  assert.equal(c1.other_phones, '+1 555-010-1000');
  assert.equal(c1.org, 'Acme Corp, Engineering');
  assert.equal(c1.title, 'Principal Engineer');
  assert.equal(c1.address, '123 Main St, Austin, TX, 78701, USA');
  assert.equal(c1.url, 'https://alice.example');
  assert.equal(c1.notes, 'Met at Urbit Assembly\nFollow up about Grubbery');
  assert.deepEqual(c1.labels, ['Friends', 'Core']);
  assert.equal(c1.source, 'vcf');
  assert.equal(c1.photo, undefined);

  const c2 = res.contacts[1];
  assert.equal(c2.nickname, 'Dr. Ada Lovelace');
  assert.equal(c2.ship, '~bus');
  assert.equal(c2.email, 'ada@analytical.org');
  assert.equal(c2.phone, '+44-20-7946-0958');
});

test('parseVCard decodes vCard 2.1 Quoted-Printable UTF-8 and ISO-8859-1 charsets', () => {
  const vcf = [
    'BEGIN:VCARD',
    'VERSION:2.1',
    'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Ren=C3=A9e =',
    'M=C3=BCller',
    'NOTE;CHARSET=ISO-8859-1;QUOTED-PRINTABLE:Caf=E9 meeting',
    'EMAIL:renee@example.de',
    'END:VCARD'
  ].join('\r\n');

  const res = CI.parseVCard(vcf);
  assert.equal(res.contacts.length, 1);
  assert.equal(res.contacts[0].nickname, 'Renée Müller');
  assert.equal(res.contacts[0].notes, 'Café meeting');
  assert.equal(res.contacts[0].email, 'renee@example.de');
});

test('decodeFileBytes handles UTF-8 BOM, UTF-16LE BOM, and windows-1252 fallback', () => {
  const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x41, 0x64, 0x61]);
  assert.equal(CI.decodeFileBytes(utf8Bom), 'Ada');

  // UTF-16LE BOM + "Hi"
  const utf16le = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00]);
  assert.equal(CI.decodeFileBytes(utf16le), 'Hi');

  // Windows-1252 "Café" (0xE9 is invalid standalone UTF-8 -> falls back to windows-1252)
  const win1252 = new Uint8Array([0x43, 0x61, 0x66, 0xe9]);
  assert.equal(CI.decodeFileBytes(win1252), 'Café');
});

test('parseVCard warns on unclosed block and extracts X-SOCIALPROFILE Urbit ship', () => {
  const vcf = [
    'BEGIN:VCARD',
    'FN:Zod Friend',
    'X-SOCIALPROFILE;TYPE=urbit:~zod',
    'END:VCARD',
    'BEGIN:VCARD',
    'FN:Truncated'
  ].join('\n');

  const res = CI.parseVCard(vcf);
  assert.equal(res.contacts.length, 1);
  assert.equal(res.contacts[0].ship, '~zod');
  assert.equal(res.warnings.length, 1);
});

test('parseCSV parses Google Contacts export with quoted fields, embedded newlines, and deduplicates other_emails', () => {
  const csv = [
    '\uFEFFFirst Name,Last Name,E-mail 1 - Value,E-mail 2 - Value,Secondary Email,Phone 1 - Value,Organization Name,Organization Title,Notes,Group Membership',
    'Grace,Hopper,grace@navy.mil,grace@cobol.org,GRACE@COBOL.ORG,+1 555-234-5678,"US Navy, ""COBOL"" Team",Rear Admiral,"Line 1',
    'Line 2",* myContacts ::: Pioneers ::: Friends',
    'Alan,Turing,alan@bletchley.uk,,,,Bletchley Park,,Cryptanalyst,* myContacts'
  ].join('\r\n');

  const res = CI.parseCSV(csv);
  assert.equal(res.format, 'csv');
  assert.equal(res.warnings.length, 0);
  assert.equal(res.contacts.length, 2);

  const c1 = res.contacts[0];
  assert.equal(c1.nickname, 'Grace Hopper');
  assert.equal(c1.email, 'grace@navy.mil');
  assert.equal(c1.other_emails, 'grace@cobol.org');
  assert.equal(c1.phone, '+1 555-234-5678');
  assert.equal(c1.org, 'US Navy, "COBOL" Team');
  assert.equal(c1.title, 'Rear Admiral');
  assert.equal(c1.notes, 'Line 1\nLine 2');
  assert.deepEqual(c1.labels, ['Pioneers', 'Friends']);
  assert.equal(c1.source, 'csv');

  const c2 = res.contacts[1];
  assert.equal(c2.nickname, 'Alan Turing');
  assert.equal(c2.labels, undefined);
});

test('parseCSV auto-detects semicolon and tab delimiters and maps Urbit ship columns', () => {
  const semi = [
    'Urbit Ship;Display Name;Email;Tags',
    '~sampel-palnet;Sampel;sampel@urbit.org;core,friends',
    'zod;Zod;;galaxy'
  ].join('\n');

  const r1 = CI.parseCSV(semi);
  assert.equal(r1.contacts.length, 2);
  assert.equal(r1.contacts[0].ship, '~sampel-palnet');
  assert.equal(r1.contacts[0].nickname, 'Sampel');
  assert.deepEqual(r1.contacts[0].labels, ['core', 'friends']);
  assert.equal(r1.contacts[1].ship, '~zod');

  const tsv = 'Name\tPhone\tWebsite\nBob\t555-010-9999\thttps://bob.test\n';
  const r2 = CI.parseCSV(tsv);
  assert.equal(r2.contacts.length, 1);
  assert.equal(r2.contacts[0].nickname, 'Bob');
  assert.equal(r2.contacts[0].phone, '555-010-9999');
  assert.equal(r2.contacts[0].url, 'https://bob.test');
});

test('parseCSV ignores Object.prototype keys in headers and warns when no standard headers match', () => {
  const protoCsv = 'constructor,__proto__,toString,valueOf\n1,2,3,4\n';
  const res = CI.parseCSV(protoCsv);
  assert.equal(res.contacts.length, 0);
  assert.equal(res.warnings.length, 1);
});

test('classifyImport handles ship duplicates, non-phonemic ships, non-string ships, own ship, and modes', () => {
  const existing = {
    me: '~mun',
    overlays: {
      '~zod': { nickname: 'Old Zod', source: 'ames', groups: ['/public', '/friends'], labels: ['Core'] }
    },
    book: {}
  };
  const incoming = [
    { ship: '~zod', nickname: 'New Zod', email: 'zod@urbit.org', labels: ['Core', 'Imported'] },
    { ship: '~bus', nickname: 'Bus' },
    { ship: '~bus', phone: '555-010-2222' },
    { ship: '~mun', nickname: 'Myself' },
    { ship: '~abcdef', nickname: 'Non-phonemic' },
    { ship: 123, nickname: 'Numeric ship' },
    { notes: 'no identity at all' }
  ];

  const skipPlan = CI.classifyImport(incoming, existing, { mode: 'skip' });
  assert.deepEqual(skipPlan.counts, { create: 1, update: 0, skip: 3, excluded: 0, invalid: 3, total: 7 });
  assert.equal(skipPlan.rows[0].action, 'skip');
  assert.equal(skipPlan.rows[1].action, 'create');
  assert.equal(skipPlan.rows[2].action, 'skip');
  assert.equal(skipPlan.rows[3].action, 'skip');
  assert.equal(skipPlan.rows[3].reason, 'Own ship');
  assert.equal(skipPlan.rows[4].action, 'invalid');
  assert.equal(skipPlan.rows[5].action, 'invalid');
  assert.equal(skipPlan.rows[6].action, 'invalid');

  const mergePlan = CI.classifyImport(incoming, existing, { mode: 'merge' });
  assert.deepEqual(mergePlan.counts, { create: 1, update: 2, skip: 1, excluded: 0, invalid: 3, total: 7 });
  assert.equal(mergePlan.rows[0].action, 'merge');
  assert.equal(mergePlan.rows[2].action, 'merge');

  const overPlan = CI.classifyImport(incoming, existing, { mode: 'overwrite' });
  assert.deepEqual(overPlan.counts, { create: 1, update: 2, skip: 1, excluded: 0, invalid: 3, total: 7 });
  assert.equal(overPlan.rows[0].action, 'overwrite');
});

test('classifyImport matches book duplicates safely across email, secondary email, phone, name-only, and ASCII parity', () => {
  const existing = {
    me: '~mun',
    overlays: {},
    book: {
      'alice-smith': { nickname: 'Alice Smith', email: 'alice@example.com', other_emails: 'alice@work.example' },
      'bob-jones': { nickname: 'Bob Jones', phone: '(555) 123-4567' },
      'john-smith': { nickname: 'John Smith', email: 'john@a.example', phone: '555-111-1111' },
      'emile': { nickname: 'ÉMILE' }
    }
  };
  const incoming = [
    // Matches Alice via secondary email
    { nickname: 'Alice S.', email: 'ALICE@work.example', phone: '+1 555-888-9999' },
    // Different email -> distinct Alice
    { nickname: 'Alice Smith', email: 'alice@other.org' },
    // Matches Bob by phone
    { nickname: 'Bobby', phone: '555.123.4567' },
    // Same name John Smith with conflicting phone -> MUST NOT match
    { nickname: 'John Smith', phone: '555-222-2222' },
    // Non-ASCII case folding matches Hoon ASCII-only cass (É != é -> distinct)
    { nickname: 'émile' },
    // Name-only contact followed by duplicate
    { nickname: 'Carol' },
    { nickname: 'carol', email: 'carol@example.com' }
  ];

  const mergePlan = CI.classifyImport(incoming, existing, { mode: 'merge', extraLabel: 'imported' });
  assert.equal(mergePlan.rows[0].action, 'merge');
  assert.equal(mergePlan.rows[1].action, 'create');
  assert.equal(mergePlan.rows[2].action, 'merge');
  assert.equal(mergePlan.rows[3].action, 'create');
  assert.equal(mergePlan.rows[4].action, 'create');
  assert.equal(mergePlan.rows[5].action, 'create');
  assert.equal(mergePlan.rows[6].action, 'merge');

  // Name-only match in overwrite mode downgrades to merge
  const overName = CI.classifyImport(
    [{ nickname: 'John Smith', org: 'New Co' }],
    existing,
    { mode: 'overwrite' }
  );
  assert.equal(overName.rows[0].action, 'merge');

  // Excluded rows are counted separately from skipped duplicates
  const excludedPlan = CI.classifyImport(incoming, existing, {
    mode: 'skip',
    excluded: { 5: true }
  });
  assert.equal(excludedPlan.rows[5].action, 'excluded');
  assert.equal(excludedPlan.counts.excluded, 1);
  assert.equal(excludedPlan.rows[6].action, 'create');

  // Codepoint-safe emoji label truncation never splits surrogate pairs
  const longEmoji = '😀'.repeat(70);
  const emojiPlan = CI.classifyImport(
    [{ nickname: 'Emoji User', labels: [longEmoji] }],
    { me: '~mun', overlays: {}, book: {} },
    { mode: 'skip', extraLabel: longEmoji }
  );
  const lab = emojiPlan.rows[0].contact.labels[0];
  assert.equal(Array.from(lab).length, 64);
  assert.equal(/[\uD800-\uDBFF]$/.test(lab), false);

  // QP soft line break before leading space preserves the space cleanly
  const qpLeadingSpace = [
    'BEGIN:VCARD',
    'VERSION:2.1',
    'FN:QP Test',
    'NOTE;ENCODING=QUOTED-PRINTABLE:abc=',
    ' def=20ghi',
    'END:VCARD',
  ].join('\r\n');
  const qpRes = CI.parseVCard(qpLeadingSpace);
  assert.equal(qpRes.contacts.length, 1);
  assert.equal(qpRes.contacts[0].notes, 'abc def ghi');

  // Nested BEGIN:VCARD warns instead of silently dropping the previous card
  const nestedVcf = [
    'BEGIN:VCARD',
    'FN:Dropped Card',
    'BEGIN:VCARD',
    'FN:Kept Card',
    'END:VCARD',
  ].join('\n');
  const nestedRes = CI.parseVCard(nestedVcf);
  assert.equal(nestedRes.contacts.length, 1);
  assert.equal(nestedRes.contacts[0].nickname, 'Kept Card');
  assert.ok(nestedRes.warnings.some((w) => /Nested BEGIN:VCARD/i.test(w)));

  // Merge does not overwrite existing name-only contact with incoming nickname
  const nameExisting = {
    me: '~mun',
    overlays: { '~zod': { name: 'My Custom Zod' } },
    book: {}
  };
  const namePlan = CI.classifyImport(
    [{ ship: '~zod', nickname: 'Imported Nick' }],
    nameExisting,
    { mode: 'merge' }
  );
  assert.equal(namePlan.rows[0].action, 'skip');
});
