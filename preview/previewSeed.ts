// Sample academy for the preview build. All people, numbers and records are invented.
import { __previewSeed as put } from './mockFirestore';
import { PREVIEW_ACCOUNTS } from './previewAccounts';
import { seedAcademyBaseline, seedLilabMasterSchedule } from '../src/services/seedData';

const A = PREVIEW_ACCOUNTS;
const adminUids = [A.admin.uid];
const now = new Date();
const iso = (offsetDays: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

export async function seedPreviewAcademy(): Promise<void> {
  for (const acc of Object.values(A)) {
    put('users', acc.uid, {
      uid: acc.uid,
      email: acc.email,
      displayName: acc.displayName,
      role: acc.role,
      preferredLang: 'vi',
      status: 'active',
      ...(acc.branchId ? { branchId: acc.branchId } : {}),
    });
  }
  put('admins', A.admin.uid, { uid: A.admin.uid, email: A.admin.email, level: 'super_admin' });

  // Access control samples: a second admin and a locked former teacher.
  put('users', 'pv_admin_2', {
    uid: 'pv_admin_2',
    email: 'office.manager@lilab.example',
    displayName: 'Office manager (sample)',
    role: 'admin',
    preferredLang: 'vi',
    status: 'active',
  });
  put('admins', 'pv_admin_2', { uid: 'pv_admin_2', email: 'office.manager@lilab.example', level: 'admin' });
  put('users', 'pv_locked_1', {
    uid: 'pv_locked_1',
    email: 'former.teacher@lilab.example',
    displayName: 'Former teacher (sample)',
    role: 'teacher',
    preferredLang: 'vi',
    status: 'locked',
    lockedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
    lockedByEmail: A.admin.email,
    lockReason: 'Left LiLab (sample)',
  });

  put('teachers', 'pv_t_hannah', {
    teacherUid: A.teacher.uid,
    teacherEmail: A.teacher.email,
    fullName: 'Hannah Brooks',
    specialty: 'Young learners, phonics and storytelling',
    cefrCertification: 'CELTA, Cambridge YL examiner',
    bioEn: 'Sample teacher profile for the preview.',
    bioVi: 'Hồ sơ giáo viên mẫu cho bản xem trước.',
    hourlyRateVnd: 450000,
    monthlyBaseVnd: 0,
    payStatus: 'active',
    status: 'active',
    adminUids,
  });
  put('teachers', 'pv_t_minh', {
    teacherEmail: 'minh.preview@lilab.example',
    fullName: 'Nguyễn Minh Tú',
    specialty: 'Music, poetry and MC skills',
    cefrCertification: 'TESOL',
    hourlyRateVnd: 380000,
    monthlyBaseVnd: 0,
    payStatus: 'pending_payout',
    status: 'active',
    adminUids,
  });

  const classes = [
    { id: 'pv_c_starters', name: 'Starters Sunflowers', level: 'Pre-A1 Starters', schedule: 'Tue & Thu 17:30–19:00', room: 'Phòng 1' },
    { id: 'pv_c_movers', name: 'Movers Dolphins', level: 'A1 Movers', schedule: 'Sat 08:30–10:00', room: 'Phòng 2' },
  ];
  for (const c of classes) {
    put('classes', c.id, {
      name: c.name,
      programId: 'prog_be_whole_01',
      programTitle: 'Be Whole · 13-week values English',
      teacherUid: A.teacher.uid,
      teacherEmail: A.teacher.email,
      teacherName: 'Hannah Brooks',
      cefrLevel: c.level,
      cefrModifier: 'standard',
      room: c.room,
      scheduleText: c.schedule,
      maxStudents: 10,
      studentIds: c.id === 'pv_c_starters' ? ['pv_s_bao', 'pv_s_khanh'] : ['pv_s_an'],
      status: 'active',
      adminUids,
    });
  }

  const students = [
    { id: 'pv_s_bao', name: 'Trần Gia Bảo', age: 8, gender: 'boy', level: 'Pre-A1 Starters', mod: '+', cls: 'pv_c_starters', studentEmail: A.student.email, parent: true },
    { id: 'pv_s_an', name: 'Trần Minh An', age: 10, gender: 'girl', level: 'A1 Movers', mod: 'standard', cls: 'pv_c_movers', parent: true },
    { id: 'pv_s_khanh', name: 'Lê Bảo Khánh', age: 7, gender: 'girl', level: 'Pre-A1 Starters', mod: '-', cls: 'pv_c_starters' },
  ];
  for (const s of students) {
    put('students', s.id, {
      fullName: s.name,
      studentEmail: s.studentEmail || '',
      parentName: s.parent ? 'Nguyễn Thị Lan' : 'Lê Văn Hùng',
      parentEmail: s.parent ? A.parent.email : 'hung.preview@lilab.example',
      parentUid: s.parent ? A.parent.uid : '',
      studentUid: s.studentEmail ? A.student.uid : '',
      age: s.age,
      gender: s.gender,
      cefrLevel: s.level,
      cefrModifier: s.mod,
      enrolledClassIds: [s.cls],
      assignedTeacherEmails: [A.teacher.email],
      status: 'active',
      adminUids,
      // Bảo shows the per-student tool picker: an admin chose three tools for him.
      ...(s.id === 'pv_s_bao' ? { enabledModules: ['speaking', 'vocabulary', 'reading'] } : {}),
    });
  }

  const terms = ['Term 1 · 2026', 'Term 2 · 2026'];
  students.forEach((s, si) => {
    terms.forEach((term, ti) => {
      const base = 58 + si * 6 + ti * 9;
      put('assessments', `pv_a_${s.id}_${ti}`, {
        studentId: s.id,
        studentName: s.name,
        classId: s.cls,
        className: classes.find((c) => c.id === s.cls)?.name,
        teacherUid: A.teacher.uid,
        teacherEmail: A.teacher.email,
        teacherName: 'Hannah Brooks',
        parentEmail: s.parent ? A.parent.email : 'hung.preview@lilab.example',
        studentEmail: s.studentEmail || '',
        termLabel: term,
        cefrLevel: s.level,
        cefrModifier: s.mod,
        speakingScore: Math.min(98, base + 8),
        readingScore: Math.min(98, base + 3),
        writingScore: Math.min(98, base - 2),
        vocabularyScore: Math.min(98, base + 5),
        comprehensionScore: Math.min(98, base + 1),
        socialScore: Math.min(98, base + 10),
        emotionalScore: Math.min(98, base + 7),
        mentalScore: Math.min(98, base + 4),
        teacherCommentEn: ti === 0 ? 'Settling in well and joining class games with confidence.' : 'Speaks in full sentences now and helps classmates during pair work.',
        teacherCommentVi: ti === 0 ? 'Bé hoà nhập tốt và tự tin tham gia trò chơi trên lớp.' : 'Bé đã nói được câu hoàn chỉnh và hay giúp bạn khi làm việc nhóm.',
        activitiesCompleted: ['Story time', 'Phonics song', 'Sentence House'],
        adminUids,
      });
    });
  });

  put('invoices', 'pv_inv_1', {
    invoiceNumber: 'LL-2026-0412',
    studentId: 'pv_s_bao',
    studentName: 'Trần Gia Bảo',
    parentEmail: A.parent.email,
    parentUid: A.parent.uid,
    programId: 'prog_be_whole_01',
    programTitle: 'Be Whole · Term 2',
    amountVnd: 5400000,
    dueDate: iso(-20),
    status: 'paid',
    paymentMethod: 'qr_transfer',
    paidAt: iso(-24),
    adminUids,
  });
  put('invoices', 'pv_inv_2', {
    invoiceNumber: 'LL-2026-0588',
    studentId: 'pv_s_an',
    studentName: 'Trần Minh An',
    parentEmail: A.parent.email,
    parentUid: A.parent.uid,
    programId: 'prog_be_whole_01',
    programTitle: 'Movers · Term 3',
    amountVnd: 2000000,
    dueDate: iso(9),
    status: 'pending',
    paymentMethod: 'unselected',
    adminUids,
  });

  put('academy_events', 'pv_ev_1', {
    titleEn: 'Parents’ open class',
    titleVi: 'Buổi học mở cho phụ huynh',
    eventDate: iso(5),
    startTime: '17:30',
    endTime: '18:30',
    eventType: 'parent_workshop',
    status: 'scheduled',
    location: 'Phòng 1',
    classId: 'pv_c_starters',
    className: 'Starters Sunflowers',
  });

  const days = ['Tuesday', 'Thursday', 'Saturday'] as const;
  days.forEach((day, i) => {
    put('schedules', `pv_sch_${i}`, {
      classId: i < 2 ? 'pv_c_starters' : 'pv_c_movers',
      className: i < 2 ? 'Starters Sunflowers' : 'Movers Dolphins',
      teacherUid: A.teacher.uid,
      teacherEmail: A.teacher.email,
      teacherName: 'Hannah Brooks',
      dayOfWeek: day,
      startTime: i < 2 ? '17:30' : '08:30',
      endTime: i < 2 ? '19:00' : '10:00',
      room: i < 2 ? 'Phòng 1' : 'Phòng 2',
      weekNumber: 3,
      topicEn: 'Week 3 · Sharing',
      topicVi: 'Tuần 3 · Biết chia sẻ',
      status: 'scheduled',
      adminUids,
    });
  });

  put('quick_notes', 'pv_qn_1', {
    studentId: 'pv_s_bao',
    studentName: 'Trần Gia Bảo',
    teacherUid: A.teacher.uid,
    teacherEmail: A.teacher.email,
    observationDate: iso(-2),
    noteEn: 'Read the whole Lion and the Mouse page aloud without help.',
    noteVi: 'Bé tự đọc to cả trang Sư tử và Chuột.',
  });

  // Sign-ups waiting for approval (CRM tab)
  put('users', 'pv_pending_1', {
    uid: 'pv_pending_1',
    email: 'thao.nguyen.preview@lilab.example',
    displayName: 'Nguyễn Phương Thảo',
    role: 'parent',
    preferredLang: 'vi',
    status: 'pending',
  });
  put('users', 'pv_pending_2', {
    uid: 'pv_pending_2',
    email: 'minh.khoa.preview@lilab.example',
    displayName: 'Minh Khoa',
    role: 'student',
    preferredLang: 'en',
    status: 'pending',
  });

  // CRM sample: contacts, deals across the pipeline, activity and tasks
  const crmContacts = [
    { id: 'e_parent_preview', fullName: 'Nguyễn Thị Lan', email: A.parent.email, phone: '0901 234 567', contactType: 'parent', lifecycleStage: 'customer', leadSource: 'referral', childNames: 'Trần Gia Bảo (8), Trần Minh An (10)', tags: ['siblings'] },
    { id: 'ct_huong', fullName: 'Phạm Thu Hương', email: 'huong.preview@lilab.example', phone: '0912 555 010', contactType: 'lead', lifecycleStage: 'opportunity', leadSource: 'zalo', childNames: 'Bé Na (7)', tags: ['Thu Duc'] },
    { id: 'ct_david', fullName: 'David Tran', email: 'david.preview@lilab.example', phone: '0938 777 222', contactType: 'lead', lifecycleStage: 'qualified', leadSource: 'facebook', childNames: 'Ethan (9)', tags: [] },
    { id: 'ct_mai', fullName: 'Lê Ngọc Mai', email: 'mai.preview@lilab.example', phone: '0976 333 444', contactType: 'lead', lifecycleStage: 'lead', leadSource: 'walk_in', childNames: 'Bin (6)', tags: ['Saturday'] },
  ];
  crmContacts.forEach((c, i) =>
    put('crm_contacts', c.id, { ...c, ownerEmail: A.admin.email, createdByEmail: A.admin.email, lastActivityAt: new Date(Date.now() - i * 86400000).toISOString() })
  );
  const crmDeals = [
    { id: 'deal_huong', title: 'Bé Na · Music & Poetry', contactId: 'ct_huong', contactName: 'Phạm Thu Hương', amountVnd: 2400000, stage: 'trial_booked', expectedCloseDate: iso(6) },
    { id: 'deal_david', title: 'Ethan · Movers term', contactId: 'ct_david', contactName: 'David Tran', amountVnd: 5400000, stage: 'contacted', expectedCloseDate: iso(14) },
    { id: 'deal_mai', title: 'Bin · Starters', contactId: 'ct_mai', contactName: 'Lê Ngọc Mai', amountVnd: 2000000, stage: 'new' },
    { id: 'deal_lan', title: 'Minh An · Movers term 3', contactId: 'e_parent_preview', contactName: 'Nguyễn Thị Lan', amountVnd: 2000000, stage: 'won', expectedCloseDate: iso(-3) },
  ];
  crmDeals.forEach((d) => put('crm_deals', d.id, { ...d, ownerEmail: A.admin.email, createdByEmail: A.admin.email }));
  put('crm_activities', 'act_1', { contactId: 'ct_huong', activityType: 'zalo', body: 'Mum asked about Saturday morning classes. Booked a free trial for next Saturday 9:00.', occurredAt: new Date(Date.now() - 86400000).toISOString(), authorEmail: A.admin.email });
  put('crm_activities', 'act_2', { contactId: 'ct_david', activityType: 'call', body: 'Dad wants a placement test before choosing a level.', occurredAt: new Date(Date.now() - 2 * 86400000).toISOString(), authorEmail: A.admin.email });
  put('crm_tasks', 'task_1', { title: 'Confirm trial time with Hương', contactId: 'ct_huong', contactName: 'Phạm Thu Hương', dueDate: iso(1), ownerEmail: A.admin.email, done: false, createdByEmail: A.admin.email });
  put('crm_tasks', 'task_2', { title: 'Send placement test link', contactId: 'ct_david', contactName: 'David Tran', dueDate: iso(-1), ownerEmail: A.admin.email, done: false, createdByEmail: A.admin.email });

  // KTDC-style CRM extras: schools, campaigns, social posts, follow-ups, revenue history
  const adm = A.admin.email;
  put('crm_organizations', 'org_btd', { name: 'Trường Tiểu học Bình Trưng Đông', orgType: 'school', status: 'meeting', district: 'Thủ Đức', city: 'TP.HCM', size: '≈ 900', fitScore: 9, whyFit: 'Wants an after-school English and MC club for grades 3 to 5.', tags: ['after-school'], ownerEmail: adm, createdByEmail: adm });
  put('crm_organizations', 'org_parc', { name: 'ParcSpring residents’ board', orgType: 'community', status: 'partner', district: 'Thủ Đức', city: 'TP.HCM', size: '≈ 400 families', fitScore: 8, tags: ['residence'], ownerEmail: adm, createdByEmail: adm });
  put('crm_organizations', 'org_sun', { name: 'Sunflower Kindergarten', orgType: 'kindergarten', status: 'prospect', district: 'Quận 2', city: 'TP.HCM', fitScore: 6, tags: [], ownerEmail: adm, createdByEmail: adm });
  put('crm_campaigns', 'cmp_open', { name: 'December open day', audience: 'Families in ParcSpring and nearby', channels: ['zalo', 'event', 'flyer'], status: 'running', launchDate: iso(-10), endDate: iso(10), budgetVnd: 3000000, recipients: 420, replies: 37, trialsBooked: 9, ownerEmail: adm, createdByEmail: adm });
  put('crm_campaigns', 'cmp_fb', { name: 'Summer MC camp ads', audience: 'Parents of 7 to 12 year olds', channels: ['facebook', 'tiktok'], status: 'done', launchDate: iso(-120), endDate: iso(-90), budgetVnd: 5000000, recipients: 6800, replies: 54, trialsBooked: 12, ownerEmail: adm, createdByEmail: adm });
  const extra = [
    { id: 'ct_quynh', fullName: 'Võ Như Quỳnh', email: 'quynh.preview@lilab.example', phone: '0903 111 222', contactType: 'lead', lifecycleStage: 'lead', leadSource: 'event', childNames: 'Su (8)', childAge: '8', district: 'Thủ Đức', interest: 'Thuyết trình & MC', organizationId: 'org_parc', campaignId: 'cmp_open', nextStep: 'Send the open-day photos and trial times', nextStepDate: iso(0), touches: 1, marketingOk: true },
    { id: 'ct_hieu', fullName: 'Ngô Minh Hiếu', email: 'hieu.preview@lilab.example', phone: '0907 888 123', contactType: 'parent', lifecycleStage: 'qualified', leadSource: 'facebook', childNames: 'Khang (10)', childAge: '10', district: 'Quận 2', interest: 'Tiếng Anh nền tảng', campaignId: 'cmp_fb', nextStep: 'Call back about the Movers placement', nextStepDate: iso(-2), touches: 3 },
    { id: 'ct_thao', fullName: 'Cô Thảo (Bình Trưng Đông)', email: 'thao.preview@lilab.example', phone: '0283 742 000', contactType: 'partner', lifecycleStage: 'opportunity', leadSource: 'referral', organizationId: 'org_btd', nextStep: 'Bring the club proposal to the principal', nextStepDate: iso(3), touches: 2 },
  ];
  extra.forEach((c) => put('crm_contacts', c.id, { ...c, tags: [], ownerEmail: adm, createdByEmail: adm, lastActivityAt: new Date(Date.now() - 3 * 86400000).toISOString() }));
  put('crm_contacts', 'ct_huong', { ...crmContacts[1], ownerEmail: adm, createdByEmail: adm, district: 'Thủ Đức', interest: 'Âm nhạc & Thơ ca', campaignId: 'cmp_open', nextStep: 'Confirm Saturday trial', nextStepDate: iso(1), touches: 2, marketingOk: true, lastActivityAt: new Date(Date.now() - 86400000).toISOString() });
  const past = [
    { id: 'deal_h1', title: 'Gia Bảo · Starters term', contactId: 'e_parent_preview', contactName: 'Nguyễn Thị Lan', amountVnd: 5400000, months: 1, campaignId: '' },
    { id: 'deal_h2', title: 'Khang · Summer MC camp', contactId: 'ct_hieu', contactName: 'Ngô Minh Hiếu', amountVnd: 3200000, months: 3, campaignId: 'cmp_fb' },
    { id: 'deal_h3', title: 'Su · Intro class', contactId: 'ct_quynh', contactName: 'Võ Như Quỳnh', amountVnd: 900000, months: 0, campaignId: 'cmp_open' },
    { id: 'deal_h4', title: 'BTĐ after-school club pilot', contactId: 'ct_thao', contactName: 'Cô Thảo (Bình Trưng Đông)', amountVnd: 18000000, months: -1, campaignId: '', organizationId: 'org_btd' },
  ];
  past.forEach((d) => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() - Math.max(0, d.months));
    const { months, ...rest } = d;
    put('crm_deals', d.id, {
      ...rest,
      stage: months < 0 ? 'offer' : 'won',
      expectedCloseDate: months < 0 ? iso(20) : dt.toISOString().slice(0, 10),
      ownerEmail: adm,
      createdByEmail: adm,
    });
  });
  put('crm_deals', 'deal_lost', { title: 'Ethan · weekday class', contactId: 'ct_david', contactName: 'David Tran', amountVnd: 2000000, stage: 'lost', lostReason: 'Schedule', ownerEmail: adm, createdByEmail: adm });
  put('crm_content', 'post_1', { date: iso(1), channel: 'facebook', language: 'both', topic: 'Week 3 speaking showcase', status: 'scheduled', campaignId: 'cmp_open', createdByEmail: adm });
  put('crm_content', 'post_2', { date: iso(-4), channel: 'zalo', language: 'vi', topic: 'Open day invitation', status: 'posted', results: '37 replies', campaignId: 'cmp_open', createdByEmail: adm });
  put('crm_content', 'post_3', { date: iso(6), channel: 'tiktok', language: 'vi', topic: 'Behind the scenes: Dế Mèn reading class', status: 'draft', createdByEmail: adm });
  put('crm_content', 'post_4', { date: iso(9), channel: 'instagram', language: 'en', topic: 'Kindness week craft gallery', status: 'idea', createdByEmail: adm });
  put('crm_audit', 'aud_1', { action: 'create', collection: 'crm_campaigns', docId: 'cmp_open', label: 'December open day', byEmail: adm, at: new Date(Date.now() - 10 * 86400000).toISOString() });
  put('crm_audit', 'aud_2', { action: 'import', collection: 'crm_contacts', detail: 'open-day-signups.xlsx: 12 new, 3 updated, 0 skipped', byEmail: adm, at: new Date(Date.now() - 2 * 86400000).toISOString() });
  put('crm_trash', 'bin_1', { collection: 'crm_contacts', docId: 'ct_test', label: 'Test contact', data: { fullName: 'Test contact', contactType: 'lead', lifecycleStage: 'lead', leadSource: 'other', tags: [] }, deletedByEmail: adm, deletedAt: new Date(Date.now() - 86400000).toISOString() });

  // ---- V2.1 samples: branches, demo bookings, availability, reviews, homework, messages, files ----
  put('branches', 'hq', { name: 'LiLab HQ · ParcSpring', code: 'HQ', address: 'C002 Chung cư ParcSpring, 537 Nguyễn Duy Trinh, phường Bình Trưng, TP.HCM.', phone: '0707547187', zaloPhone: '0707547187', isHq: true, status: 'active', createdAt: new Date().toISOString() });
  put('branches', 'thao-dien', { name: 'LiLab Thảo Điền (sample)', code: 'TD', address: '12 Quốc Hương, Thảo Điền, TP. Thủ Đức (sample)', phone: '0900000001', status: 'active', createdAt: new Date().toISOString() });
  put('teachers', 'pv_t_sophie', { teacherEmail: 'sophie.preview@lilab.example', fullName: 'Sophie Laurent', specialty: 'French and drama', cefrCertification: 'DELF trainer', hourlyRateVnd: 420000, monthlyBaseVnd: 0, payStatus: 'active', status: 'active', adminUids, branchId: 'thao-dien', availability: ['Mon-PM', 'Wed-PM', 'Sat-AM', 'Sat-PM'] });
  put('classes', 'pv_c_td_drama', { name: 'Little Actors (Thảo Điền)', programId: 'prog_be_whole_01', programTitle: 'Be Whole · 13-week values English', teacherEmail: 'sophie.preview@lilab.example', teacherName: 'Sophie Laurent', cefrLevel: 'A1 Movers', cefrModifier: 'standard', room: 'Studio', scheduleText: 'Wed 16:00–17:30', maxStudents: 8, studentIds: ['pv_s_td_1'], status: 'active', adminUids, branchId: 'thao-dien' });
  put('schedules', 'pv_sch_td_1', { classId: 'pv_c_td_drama', className: 'Little Actors (Thảo Điền)', teacherEmail: 'sophie.preview@lilab.example', teacherName: 'Sophie Laurent', dayOfWeek: 'Wednesday', startTime: '16:00', endTime: '17:30', room: 'Studio', weekNumber: 1, topicEn: 'Drama games', topicVi: 'Trò chơi kịch', status: 'scheduled', adminUids, branchId: 'thao-dien' });
  put('students', 'pv_s_td_1', { fullName: 'Phạm Gia Hân', parentName: 'Phạm Thu Trang', parentEmail: 'trang.preview@lilab.example', parentPhone: '0909 222 333', age: 9, gender: 'girl', cefrLevel: 'A1 Movers', cefrModifier: 'standard', enrolledClassIds: ['pv_c_td_drama'], assignedTeacherEmails: ['sophie.preview@lilab.example'], status: 'active', adminUids, branchId: 'thao-dien', createdAt: new Date(Date.now() - 20 * 86400000).toISOString() });
  put('teachers', 'pv_t_hannah', { teacherUid: A.teacher.uid, teacherEmail: A.teacher.email, fullName: 'Hannah Brooks', phone: '0901 234 567', specialty: 'Young learners, phonics and storytelling', cefrCertification: 'CELTA, Cambridge YL examiner', bioEn: 'Sample teacher profile for the preview.', bioVi: 'Hồ sơ giáo viên mẫu cho bản xem trước.', hourlyRateVnd: 450000, monthlyBaseVnd: 0, payStatus: 'active', status: 'active', adminUids, availability: ['Tue-PM', 'Tue-EVE', 'Thu-PM', 'Thu-EVE', 'Sat-AM'] });
  const demo = (id: string, d: Record<string, unknown>, daysAgo: number) =>
    put('demo_requests', id, { lang: 'vi', createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString(), ...d });
  demo('demo_1', { studentName: 'Đỗ Minh Khôi', studentAge: 6, parentName: 'Đỗ Thị Hoa', parentEmail: 'hoa.preview@lilab.example', parentPhone: '0912345678', courseDate: iso(2), branchId: 'hq', programTitle: 'Tiếng Anh & Giá trị sống (4–12 tuổi)', status: 'new' }, 0);
  demo('demo_2', { studentName: 'Lý Gia Hân', studentAge: 9, parentName: 'Lý Văn Phúc', parentEmail: 'phuc.preview@lilab.example', parentPhone: '0987654321', courseDate: iso(4), branchId: 'thao-dien', programTitle: 'MC & Thuyết trình', status: 'contacted' }, 2);
  demo('demo_3', { studentName: 'Hoàng Bảo Ngọc', studentAge: 7, parentName: 'Hoàng Mai', parentEmail: 'mai.preview@lilab.example', parentPhone: '0933444555', courseDate: iso(-5), branchId: 'hq', status: 'enrolled', crmContactId: 'ct_quynh' }, 12);
  demo('demo_4', { studentName: 'Vũ Đức Anh', studentAge: 11, parentName: 'Vũ Thanh', parentEmail: 'thanh.preview@lilab.example', parentPhone: '0944555666', courseDate: iso(-3), branchId: 'hq', status: 'attended' }, 9);
  put('teacher_reviews', 'trv_1', { teacherId: 'pv_t_hannah', teacherEmail: A.teacher.email, teacherName: 'Hannah Brooks', branchId: 'hq', reviewDate: iso(-14), reviewType: 'observation', classId: 'pv_c_starters', className: 'Starters Sunflowers', scores: { planning: 5, engagement: 5, vak: 4, wellbeing: 5, language: 4, communication: 4, punctuality: 5 }, overall: 4.6, strengths: 'Lovely storytelling with props; every child spoke.', improvements: 'Add one more movement break in the second half.', sharedWithTeacher: true, reviewerUid: A.admin.uid, reviewerEmail: A.admin.email, reviewerName: 'LiLab office' });
  put('self_assessments', 'sa_pv_s_bao_1', { studentId: 'pv_s_bao', studentName: 'Trần Gia Bảo', ownerUid: A.student.uid, parentEmail: A.parent.email, teacherEmails: [A.teacher.email], branchId: 'hq', weekNumber: 48, answers: { words: 3, listen: 3, read: 2, speak: 2, friends: 3, feelings: 2 }, feeling: 'great', note: 'I liked the dragon story!' });
  put('homework', 'hw_1', { classId: 'pv_c_starters', className: 'Starters Sunflowers', titleEn: 'Draw your family and label 5 people', titleVi: 'Vẽ gia đình và ghi tên 5 người', detailsEn: 'Use the words mother, father, sister, brother, grandma.', detailsVi: 'Dùng các từ mother, father, sister, brother, grandma.', dueDate: iso(1), teacherEmail: A.teacher.email, teacherName: 'Hannah Brooks', branchId: 'hq', createdByUid: A.teacher.uid, status: 'open' });
  put('homework', 'hw_2', { classId: 'pv_c_movers', className: 'Movers Dolphins', titleEn: 'Read “The turtle on the beach” in the Reading tab', titleVi: 'Đọc truyện “Chú rùa trên bãi biển” ở mục Đọc hiểu', dueDate: iso(4), teacherEmail: A.teacher.email, teacherName: 'Hannah Brooks', branchId: 'hq', createdByUid: A.teacher.uid, status: 'open' });
  for (const acc of [A.parent, A.student, A.teacher]) {
    put('notifications', `ntf_${acc.uid}_1`, { recipientUid: acc.uid, kind: 'class', titleVi: 'Nhắc lịch học ngày mai', titleEn: 'Class tomorrow', bodyVi: 'Starters Sunflowers lúc 17:30, Phòng 1.', bodyEn: 'Starters Sunflowers at 17:30, Room 1.', createdAt: new Date(Date.now() - 3600000).toISOString() });
    put('notifications', `ntf_${acc.uid}_2`, { recipientUid: acc.uid, kind: 'homework', titleVi: 'Bài tập đến hạn ngày mai', titleEn: 'Homework due tomorrow', bodyVi: 'Vẽ gia đình và ghi tên 5 người.', bodyEn: 'Draw your family and label 5 people.', createdAt: new Date(Date.now() - 7200000).toISOString(), readAt: new Date().toISOString() });
  }
  put('promo_campaigns', 'promo_1', { titleVi: 'Ưu đãi Tết: giảm 10% khoá Big Skills', titleEn: 'Tết offer: 10% off Big Skills', messageVi: 'Đăng ký trước 15/1 để nhận ưu đãi 10% và quà Tết cho bé.', messageEn: 'Register before 15 Jan for 10% off and a Tết gift.', audience: 'all_parents', sendDate: iso(5), status: 'scheduled', createdByUid: A.admin.uid, createdByEmail: A.admin.email });
  put('promo_campaigns', 'promo_2', { titleVi: 'Mời học thử lớp MC nhí', messageVi: 'Buổi học thử miễn phí thứ Bảy này.', audience: 'demo_requests', status: 'sent', sentCount: 18, sentAt: new Date(Date.now() - 6 * 86400000).toISOString(), createdByUid: A.admin.uid, createdByEmail: A.admin.email });
  put('master_files', 'mf_1', { title: 'Parent handbook 2026', folder: 'policies', description: 'Rules, fees and calendar for families.', storageKey: 'master-files/mf_1/handbook.pdf', fileName: 'handbook.pdf', mimeType: 'application/pdf', sizeBytes: 812000, branchId: 'all', visibleToTeachers: true, uploadedByUid: A.admin.uid });
  put('master_files', 'mf_2', { title: 'Teacher contract template', folder: 'contracts', storageKey: 'master-files/mf_2/contract.docx', fileName: 'contract.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeBytes: 64000, branchId: 'all', visibleToTeachers: false, uploadedByUid: A.admin.uid });
  put('master_files', 'mf_3', { title: 'Be Whole week plans (Starters)', folder: 'curriculum', storageKey: 'master-files/mf_3/week-plans.pdf', fileName: 'week-plans.pdf', mimeType: 'application/pdf', sizeBytes: 2300000, branchId: 'hq', visibleToTeachers: true, uploadedByUid: A.admin.uid });
  put('backup_runs', 'bk_1', { trigger: 'schedule', status: 'ok', startedAt: new Date(Date.now() - 17 * 3600000).toISOString(), docCount: 1284, sizeBytes: 412000, objectKey: 'backups/lilab-sample.json.gz' });
  put('backup_runs', 'bk_2', { trigger: 'manual', byEmail: A.admin.email, status: 'ok', startedAt: new Date(Date.now() - 3 * 86400000).toISOString(), docCount: 1260, sizeBytes: 405000, objectKey: 'backups/lilab-sample-2.json.gz' });

  // The app's own baseline: programs, Week 01 curriculum note, master group schedule
  await seedAcademyBaseline(A.admin.uid, A.admin.email);
  await seedLilabMasterSchedule(A.admin.uid, A.admin.email, false);
}
