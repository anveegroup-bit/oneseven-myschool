/* oneSEVEN My School: setup, admissions, fees and receipts, attendance, exams and report cards, circulars. */
const { chromium, devices } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const B = process.env.BASE_URL || 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('PASS:', m); };

async function signIn(page, email, pw = 'demo12345') {
  await page.goto(B + '/login'); await page.fill('#email', email); await page.fill('#password', pw);
  await page.click('form button:has-text("Sign in")'); await page.waitForURL(B + '/school');
}
const optionValue = async (page, sel, text) => page.locator(`${sel} option`, { hasText: text }).first().getAttribute('value');

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await (await browser.newContext()).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await signIn(p, 'demo@oneseven.local');
  ok(await p.getByRole('heading', { name: 'Attendance not taken today' }).isVisible(), 'dashboard lists sections without attendance today');
  const stamp = String(Date.now()).slice(-5);
  const cls = `Class 3-${stamp}`;

  // ── Setup
  await p.goto(B + '/school/setup');
  await p.fill('#name', cls); await p.fill('#sections', 'A');
  await p.click('button:has-text("Add class")'); await p.getByText(`${cls} added with section A.`).waitFor();
  await p.fill('#name', cls); await p.click('button:has-text("Add class")'); await p.getByText(`${cls} already exists.`).waitFor();
  ok(true, 'class added; duplicate class name rejected');
  const classRow = await db.schoolClass.findFirst({ where: { name: cls }, include: { sections: true } });
  const secId = classRow.sections[0].id;

  // ── Admissions: enquiry → admit
  await p.goto(B + '/school/enquiries');
  const phone = `97${stamp}${stamp.slice(0, 3)}`;
  await p.fill('#studentName', `Meher Rao ${stamp}`); await p.selectOption('#classId', classRow.id); await p.fill('#parentName', 'Kiran Rao');
  await p.fill('#phone', phone); await p.fill('#email', `rao.${stamp}@example.com`);
  await p.click('button:has-text("Save enquiry")'); await p.getByText(`Enquiry for Meher Rao ${stamp} saved.`).waitFor();
  await p.fill('#studentName', `Meher Rao ${stamp}`); await p.fill('#parentName', 'Kiran Rao'); await p.fill('#phone', `+91 ${phone}`);
  await p.click('button:has-text("Save enquiry")'); await p.getByText(/There's already an open enquiry/).waitFor();
  ok(true, 'duplicate open enquiry (same child, same mobile) is caught');
  await p.locator('li', { hasText: `Meher Rao ${stamp}` }).getByRole('link', { name: 'Admit →' }).click();
  await p.waitForURL(/students\/new\?enquiry=/);
  ok((await p.inputValue('#name')) === `Meher Rao ${stamp}` && (await p.inputValue('#sectionId')) === secId, 'admission form is pre-filled from the enquiry');
  await p.fill('#rollNo', '1');
  await p.click('button:has-text("Admit student")'); await p.waitForURL(/\/school\/students\/[^/]+\?admitted=1/);
  const studentId = p.url().split('/').pop().split('?')[0];
  const st = await db.student.findUnique({ where: { id: studentId } });
  ok(/^ADM\/\d{4}\/\d{4}$/.test(st.admissionNo), `admitted with number ${st.admissionNo}`);
  ok((await db.enquiry.findFirst({ where: { studentId } })).status === 'ADMITTED', 'enquiry is marked admitted');

  // ── Fees
  await p.goto(B + '/school/fees?view=structure');
  await p.fill('#name', 'Tuition – Term 1'); await p.fill('#amount', '15000');
  const past = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10), future = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  await p.fill('#dueDate', past); await p.check(`input[name=classIds][value="${classRow.id}"]`);
  await p.click('button:has-text("Add fee")'); await p.getByText(/Added "Tuition – Term 1"/).waitFor();
  await p.fill('#name', 'Tuition – Term 2'); await p.fill('#amount', '15000'); await p.fill('#dueDate', future); await p.check(`input[name=classIds][value="${classRow.id}"]`);
  await p.click('button:has-text("Add fee")'); await p.getByText(/Added "Tuition – Term 2"/).waitFor();
  ok(true, 'fee items added for the class');
  await p.goto(B + `/school/fees/collect?student=${studentId}`);
  ok(await p.getByText('Overdue').first().isVisible() && await p.getByText('₹30,000').last().isVisible(), 'collect page shows Term 1 overdue and ₹30,000 balance');
  await p.fill('#amount', '10000'); await p.selectOption('#method', 'UPI');
  await p.click('button:has-text("Save and print receipt")'); await p.getByText('Enter the UTR / transaction reference.').waitFor();
  ok(true, 'UPI payment needs a UTR');
  await p.fill('#reference', `UTR${stamp}`); await p.click('button:has-text("Save and print receipt")');
  await p.waitForURL(/\/school\/fees\/receipts\//);
  ok(await p.getByText('Rupees Ten Thousand Only').isVisible() && await p.getByText('₹20,000').isVisible(), 'receipt shows amount in words and new balance');
  const receiptUrl = p.url();
  await p.goto(B + `/school/fees/collect?student=${studentId}`);
  await p.locator('#amount').evaluate((el) => el.removeAttribute('max'));
  await p.fill('#amount', '25000'); await p.selectOption('#method', 'CASH');
  await p.click('button:has-text("Save and print receipt")'); await p.getByText(/more than the ₹20,000 due/).waitFor();
  ok(true, 'overpayment is rejected');
  await p.goto(receiptUrl);
  await p.click('summary:has-text("Cancel this receipt")'); await p.fill('#reason', 'Entered twice');
  await p.click('button:has-text("Cancel receipt")'); await p.getByText(/CANCELLED on/).waitFor();
  ok(await p.getByText(/CANCELLED on/).isVisible() && await p.getByText('₹30,000').isVisible(), 'cancelled receipt puts the amount back as due');

  // ── Attendance: teacher only sees own section
  const teacher = await (await browser.newContext()).newPage();
  teacher.on('pageerror', (e) => errors.push(e.message));
  await signIn(teacher, 'rahul@oneseven.local');
  await teacher.goto(B + '/school/attendance');
  const navItems = await teacher.locator('nav[aria-label=Sections] li').count();
  ok(navItems === 1 && await teacher.getByRole('heading', { name: 'Class 5 – A' }).isVisible(), 'class teacher sees only their section');
  const rows = teacher.locator('fieldset');
  const firstName = (await teacher.locator('fieldset legend').nth(0).innerText()).replace('Attendance for ', '');
  const secondName = (await teacher.locator('fieldset legend').nth(1).innerText()).replace('Attendance for ', '');
  await teacher.getByLabel(`Absent: ${firstName}`).check({ force: true });
  await teacher.getByLabel(`Absent: ${secondName}`).check({ force: true });
  ok(await teacher.getByText('2 absent').isVisible(), 'absent count updates as you tap');
  await teacher.click('button:has-text("Save attendance")'); await teacher.getByText(/Saved: 4 present, 2 absent\./).waitFor();
  const sec5a = await db.section.findFirst({ where: { classTeacherId: (await db.user.findUnique({ where: { email: 'rahul@oneseven.local' } })).id } });
  const day = await db.attendanceDay.findFirst({ where: { sectionId: sec5a.id }, orderBy: { date: 'desc' }, include: { marks: true } });
  ok(day.marks.length === 6 && day.marks.filter((m) => m.status === 'ABSENT').length === 2, 'attendance is stored for every student');
  ok(await teacher.getByRole('heading', { name: 'Absent today: message parents' }).isVisible(), 'WhatsApp links for absentees appear');
  const absentMail = await db.outboundEmail.findFirst({ where: { subject: `${firstName} was absent today` } });
  const firstSt = await db.student.findFirst({ where: { name: firstName, sectionId: sec5a.id } });
  ok(firstSt.guardianEmail ? !!absentMail : true, 'parents with email are told about the absence');
  await teacher.goto(B + `/school/attendance?section=${secId}`);
  ok(!(await teacher.getByRole('heading', { name: `${cls} – A` }).count()), "teacher can't open another section's register");

  // ── Exams
  await p.goto(B + '/school/setup');
  await p.goto(B + '/school/exams');
  await p.fill('#name', `Class test ${stamp}`); await p.fill('#maxMarks', '50');
  for (const c of await p.locator('input[name=classIds]').all()) await c.uncheck();
  await p.check(`input[name=classIds][value="${classRow.id}"]`);
  for (const c of await p.locator('input[name=subjectIds]').all()) await c.uncheck();
  const eng = await db.subject.findFirst({ where: { organizationId: classRow.organizationId, name: 'English' } });
  const maths = await db.subject.findFirst({ where: { organizationId: classRow.organizationId, name: 'Mathematics' } });
  await p.check(`input[name=subjectIds][value="${eng.id}"]`); await p.check(`input[name=subjectIds][value="${maths.id}"]`);
  await p.click('button:has-text("Create exam")'); await p.waitForURL(/\/school\/exams\/[^/]+$/);
  const examId = p.url().split('/').pop();
  ok((await db.examPaper.count({ where: { examId } })) === 2, 'exam created with 2 papers');
  await p.getByRole('link', { name: /English 0\/1/ }).click(); await p.waitForURL(/marks\?/);
  await p.locator(`#m-${studentId}`).evaluate((el) => el.removeAttribute('pattern'));
  await p.fill(`#m-${studentId}`, '60'); await p.click('button:has-text("Save marks")');
  await p.getByText(/enter marks from 0 to 50/).waitFor();
  ok(true, 'marks above the maximum are rejected');
  await p.fill(`#m-${studentId}`, '42.5'); await p.click('button:has-text("Save marks")'); await p.getByText(/Saved English marks for 1 student/).waitFor();
  await p.goto(B + `/school/exams/${examId}`);
  await p.getByRole('link', { name: /Mathematics 0\/1/ }).click(); await p.waitForURL(/marks\?/);
  await p.fill(`#m-${studentId}`, '47'); await p.click('button:has-text("Save marks")'); await p.getByText(/Saved Mathematics marks/).waitFor();
  await p.goto(B + `/school/exams/${examId}/report/${studentId}`);
  ok(await p.getByText('89.5 / 100').count() === 0 && await p.getByText('89.5%').isVisible(), 'report card: 89.5 of 100 = 89.5%');
  ok(await p.locator('tfoot').getByText('A2').isVisible(), 'report card grade A2 for 89.5%');
  ok(await p.getByText('1 of 1').isVisible(), 'report card shows rank in section');
  await p.goto(B + `/school/exams/${examId}`);
  await p.click('button:has-text("Publish results")'); await p.getByText(/Results published\. Emailed 1 parent/).waitFor();
  ok(!!(await db.outboundEmail.findFirst({ where: { to: `rao.${stamp}@example.com`, subject: { contains: `Class test ${stamp}` } } })), 'publishing emails results to parents');
  await p.goto(B + `/school/exams/${examId}/marks?paper=${(await db.examPaper.findFirst({ where: { examId, subjectId: eng.id } })).id}&section=${secId}`);
  ok(await p.locator(`#m-${studentId}`).isDisabled(), 'marks are locked after publishing');

  // ── Circular and fee reminders
  await p.goto(B + '/school/circulars');
  await p.selectOption('#audience', `class:${classRow.id}`); await p.fill('#title', `PTM ${stamp}`); await p.fill('#body', 'Dear Parents,\n\nParent-teacher meeting on Saturday at 10 am.');
  await p.click('button:has-text("Send circular")'); await p.getByText(`Sent to 1 parent email (${cls}).`, { exact: false }).waitFor();
  ok(!!(await db.outboundEmail.findFirst({ where: { to: `rao.${stamp}@example.com`, subject: { contains: `PTM ${stamp}` } } })), 'circular reaches the class parents');
  await p.goto(B + '/school/fees');
  await p.click('button:has-text("Email reminders to all")'); await p.getByText(/Reminder emailed to \d+ parents?/).waitFor();
  ok(true, 'overdue fee reminders are emailed');

  // ── Permissions and isolation
  await teacher.goto(B + '/school/fees/collect');
  ok(teacher.url().includes('notice=denied'), 'teachers cannot collect fees');
  await teacher.goto(B + '/school/setup');
  ok(teacher.url().includes('notice=denied'), 'teachers cannot change school setup');
  const other = await (await browser.newContext()).newPage();
  await other.goto(B + '/signup');
  await other.fill('#name', 'Other Principal'); await other.fill('#organisation', 'Other School');
  await other.fill('#email', `other${Date.now()}@example.com`); await other.fill('#password', 'password123');
  await other.click('button:has-text("Create account")'); await other.waitForURL(B + '/school');
  ok(await other.getByText('Set up your school').isVisible(), 'a new school is guided to setup');
  ok((await other.goto(B + `/school/students/${studentId}`)).status() === 404, 'another school gets 404 on this student');
  ok((await other.goto(receiptUrl)).status() === 404, "another school gets 404 on this receipt");

  // ── Phone widths
  const ph = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  await signIn(ph, 'demo@oneseven.local');
  const wide = [];
  for (const u of ['/school', '/school/students', '/school/students/new', `/school/students/${studentId}`, '/school/enquiries', `/school/attendance?section=${secId}`, '/school/fees', '/school/fees?view=structure', `/school/fees/collect?student=${studentId}`, receiptUrl.replace(B, ''), '/school/exams', `/school/exams/${examId}`, `/school/exams/${examId}/results?section=${secId}`, `/school/exams/${examId}/report/${studentId}`, '/school/circulars', '/school/setup']) {
    await ph.goto(B + u);
    const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) wide.push(`${u} (+${over}px)`);
  }
  ok(wide.length === 0, 'no sideways scrolling on any phone screen' + (wide.length ? ': ' + wide.join(', ') : ''));

  ok(errors.length === 0, 'no browser errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  await browser.close(); await db.$disconnect();
})().catch(async (e) => { console.error(e.message); await db.$disconnect(); process.exit(1); });
