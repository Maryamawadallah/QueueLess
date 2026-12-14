// English / Arabic language toggle. Arabic uses IBM Plex Sans Arabic + RTL.
// Translates UI text nodes (including dynamically rendered dashboard views)
// via a dictionary; user data (names, services) is left as-is.
(function () {
  const AR = {
    'How It Works': 'كيف يعمل', 'Features': 'المميزات', "Who It's For": 'لمن هذا النظام',
    'Login': 'تسجيل الدخول', 'Get Started': 'ابدأ الآن', 'See How It Works': 'شاهد كيف يعمل',
    'Join a Queue': 'انضم إلى طابور', 'Join Queue': 'انضم إلى الطابور',
    'SMART QUEUE MANAGEMENT': 'إدارة ذكية للطوابير',
    'Your place in line,': 'مكانك في الطابور،', 'without the line.': 'بدون الوقوف في الطابور.',
    'Join clinic, dental and service-center queues from your phone. Get a queue number, follow your position and waiting time live, and arrive only when your turn is close.':
      'انضم إلى طوابير العيادات ومراكز الأسنان ومراكز الخدمة من هاتفك. احصل على رقمك، وتابع موقعك ووقت الانتظار مباشرة، واحضر فقط عندما يقترب دورك.',
    'GENERAL CONSULTATION': 'كشف عام', 'Now Serving': 'يُخدم الآن', 'POSITION': 'الموقع',
    'ESTIMATED WAIT': 'الانتظار المتوقع', '30 min': '30 دقيقة', 'In ~10 min': 'خلال 10 دقائق تقريبًا',
    'We will notify you when your turn is approaching': 'سنعلمك عندما يقترب دورك',
    'Not your turn.': 'ليس دورك بعد.', 'Your Turn': 'دورك الآن', 'Live': 'مباشر',
    'HOW IT WORKS': 'كيف يعمل', 'Four steps. Zero waiting room.': 'أربع خطوات. بدون غرفة انتظار.',
    'Browse Services': 'تصفح الخدمات', 'Pick a clinic, dental center or service desk and choose what you need.': 'اختر عيادة أو مركز أسنان أو مكتب خدمة وحدد ما تحتاجه.',
    'Join Remotely': 'انضم عن بُعد', 'Take your queue number from your phone, wherever you are.': 'احصل على رقمك من هاتفك أينما كنت.',
    'Track Your Turn': 'تابع دورك', 'Watch your position and estimated waiting time update live.': 'شاهد موقعك ووقت الانتظار المتوقع يتحدثان مباشرة.',
    'Arrive & Be Served': 'احضر واحصل على الخدمة', 'Head over when your turn is close and walk straight in.': 'توجه عندما يقترب دورك وادخل مباشرة.',
    'FEATURES': 'المميزات', 'Simple for customers, powerful for your team.': 'بسيط للعملاء، وقوي لفريقك.',
    'Remote Queue Joining': 'الانضمام عن بُعد', 'Remote queue joining': 'الانضمام عن بُعد',
    'Customers take a number from their phone, anywhere and anytime.': 'يحصل العملاء على رقم من هاتفهم في أي مكان ووقت.',
    'Estimated Waiting Time': 'وقت الانتظار المتوقع', 'Estimated waiting time': 'وقت الانتظار المتوقع',
    'A live estimate keeps everyone informed and on schedule.': 'تقدير مباشر يبقي الجميع على اطلاع وفي الموعد.',
    'Smart Notifications': 'إشعارات ذكية', 'Smart arrival notifications': 'إشعارات وصول ذكية',
    'Alerts go out as the turn gets close, so nobody misses it.': 'تصل التنبيهات عند اقتراب الدور حتى لا يفوته أحد.',
    'Priority Management': 'إدارة الأولويات',
    'Urgent cases are handled by clear, fair and consistent rules.': 'تُعالج الحالات العاجلة بقواعد واضحة وعادلة وثابتة.',
    'Secure Role-Based Access': 'صلاحيات آمنة حسب الدور',
    'Each role sees only what it needs, protected by secure login.': 'كل دور يرى ما يحتاجه فقط، بحماية تسجيل دخول آمن.',
    'Reports & History': 'التقارير والسجل',
    'Review past visits, waiting times and service activity at a glance.': 'راجع الزيارات السابقة وأوقات الانتظار ونشاط الخدمة بسرعة.',
    'WHERE IT WORKS': 'أين يعمل', 'Made for places people wait': 'مصمم للأماكن التي ينتظر فيها الناس',
    'Clinics': 'العيادات', 'HEALTHCARE': 'رعاية صحية', 'Dental Checkup': 'فحص الأسنان', 'DENTAL': 'أسنان',
    'Customer Support': 'دعم العملاء', 'SERVICE': 'خدمة',
    "WHO IT'S FOR": 'لمن هذا النظام', 'Everyone in the queue gets the tools they need.': 'كل من في الطابور يحصل على الأدوات التي يحتاجها.',
    'Customers': 'العملاء', 'Join queues remotely, track turns and get notified in time.': 'انضموا عن بُعد، وتابعوا الأدوار، واحصلوا على إشعارات في الوقت المناسب.',
    'Receptionists': 'موظفو الاستقبال', 'Manage the live queue, check people in and call the next number.': 'إدارة الطابور المباشر وتسجيل الوصول واستدعاء الرقم التالي.',
    'Service Providers': 'مقدمو الخدمة', 'See who is next and serve without idle gaps between visits.': 'معرفة العميل التالي وتقديم الخدمة دون فترات خمول.',
    'Administrators': 'المسؤولون', 'Set up services, users and rules, and review every report.': 'إعداد الخدمات والمستخدمين والقواعد ومراجعة كل التقارير.',
    'Ready to skip the': 'جاهز لتخطي', 'waiting room?': 'غرفة الانتظار؟',
    'Join a queue from your phone and arrive only when it\'s almost your turn.': 'انضم إلى طابور من هاتفك واحضر فقط عندما يقترب دورك.',
    'Join queues remotely, track your position live, and arrive just in time.': 'انضم عن بُعد، وتابع موقعك مباشرة، واحضر في الوقت المناسب.',
    'University Software Engineering Project': 'مشروع هندسة برمجيات جامعي',
    'Position & wait updates': 'تحديثات الموقع والانتظار', '4 roles': '4 أدوار',
    'One connected system': 'نظام واحد متكامل', '24/7': '24/7',
    // Auth
    'Welcome back': 'مرحبًا بعودتك', 'Log in to your dashboard to manage your queue.': 'سجل الدخول إلى لوحتك لإدارة طابورك.',
    'Create an account': 'إنشاء حساب', 'Register as a customer and start joining queues.': 'سجل كعميل وابدأ الانضمام إلى الطوابير.',
    'Full Name': 'الاسم الكامل', 'Email Address': 'البريد الإلكتروني', 'Email': 'البريد الإلكتروني',
    'Phone Number': 'رقم الهاتف', 'Phone': 'الهاتف', 'Phone (optional)': 'الهاتف (اختياري)',
    'Password': 'كلمة المرور', 'Confirm Password': 'تأكيد كلمة المرور', 'Create Account': 'إنشاء الحساب',
    'Quick Demo Access': 'دخول تجريبي سريع', 'Customer': 'عميل', 'Receptionist': 'موظف استقبال',
    'Provider': 'مقدم خدمة', 'Admin': 'مسؤول',
    // Dashboard common
    'Dashboard': 'لوحة التحكم', 'Logout': 'تسجيل الخروج', 'Loading your dashboard...': 'جارٍ تحميل لوحتك...',
    'Admin Dashboard': 'لوحة المسؤول', 'Provider Dashboard': 'لوحة مقدم الخدمة', 'Reception Dashboard': 'لوحة الاستقبال',
    'Available Queues': 'الطوابير المتاحة', 'Browse Queues': 'تصفح الطوابير', 'My Queue': 'طابوري',
    'Queue History': 'سجل الطوابير', 'Notifications': 'الإشعارات', 'My Profile': 'ملفي الشخصي', 'Profile': 'الملف الشخصي',
    'Services & Locations': 'الخدمات والمواقع', 'Providers & Locations': 'مقدمو الخدمة والمواقع',
    'Manage Queue': 'إدارة الطابور', 'History': 'السجل', 'Assigned Queues': 'الطوابير المسندة',
    'Service History': 'سجل الخدمات', 'Manage Users': 'إدارة المستخدمين', 'Service Providers': 'مقدمو الخدمة',
    'Services': 'الخدمات', 'Locations': 'المواقع', 'Queues': 'الطوابير', 'Queue Policies': 'سياسات الطابور',
    'Reports': 'التقارير', 'Active Queue': 'الطابور النشط', 'Current Active Queue': 'الطابور النشط الحالي',
    'Your Position': 'موقعك', 'Position': 'الموقع', 'QUEUE NUMBER': 'رقم الطابور', 'Number': 'الرقم',
    'Confirm Arrival': 'تأكيد الوصول', 'Cancel Queue': 'إلغاء الطابور', 'Cancel': 'إلغاء',
    'No queues available right now.': 'لا توجد طوابير متاحة الآن.',
    'You are not in any queue right now.': 'أنت لست في أي طابور الآن.',
    'No queue entries yet.': 'لا توجد إدخالات بعد.',
    'Add Walk-in': 'إضافة عميل حاضر', 'Add Walk-in Customer': 'إضافة عميل حاضر', 'Add to Queue': 'إضافة إلى الطابور',
    'Customer Name': 'اسم العميل', 'Priority': 'الأولوية', 'Normal': 'عادية', 'Urgent': 'عاجلة',
    'Call Next Customer': 'استدعاء العميل التالي', 'Start Service': 'بدء الخدمة', 'Complete Service': 'إنهاء الخدمة',
    'Add Staff Account': 'إضافة حساب موظف', 'Create Staff Account': 'إنشاء حساب الموظف',
    'Role': 'الدور', 'Administrator': 'مسؤول', 'Service Provider': 'مقدم خدمة', 'Location': 'الموقع',
    'Specialization (providers)': 'التخصص (لمقدمي الخدمة)', 'Specialization': 'التخصص',
    'Name': 'الاسم', 'Status': 'الحالة', 'Active': 'نشط', 'Inactive': 'غير نشط',
    'Deactivate': 'تعطيل', 'Activate': 'تفعيل', 'Edit': 'تعديل', 'Save': 'حفظ', 'Save Changes': 'حفظ التغييرات',
    'Add / Edit': 'إضافة / تعديل', 'Service': 'الخدمة', 'Queue': 'الطابور', 'Joined': 'وقت الانضمام',
    'Grace Period (minutes)': 'فترة السماح (بالدقائق)', 'Priority Rules': 'قواعد الأولوية',
    'No-show Rules': 'قواعد عدم الحضور', 'Save Policies': 'حفظ السياسات',
    'Total Customers': 'إجمالي العملاء', 'Total Staff': 'إجمالي الموظفين', 'Active Queues': 'الطوابير النشطة',
    'Active Entries': 'الإدخالات النشطة', 'Waiting Customers': 'العملاء المنتظرون',
    'Arrived Customers': 'العملاء الواصلون', 'Completed Services': 'الخدمات المكتملة',
    'Customers Served': 'العملاء المخدومون', 'Cancellations': 'الإلغاءات', 'No-shows': 'حالات عدم الحضور',
    'No-show Entries': 'إدخالات عدم الحضور', 'Cancelled Entries': 'الإدخالات الملغاة',
    'Avg Waiting (min)': 'متوسط الانتظار (دقيقة)', 'Avg Service (min)': 'متوسط الخدمة (دقيقة)',
    'Est. Waiting (min)': 'الانتظار المتوقع (دقيقة)', 'Unread Notifications': 'إشعارات غير مقروءة',
    'Mark read': 'تحديد كمقروء', 'New': 'جديد', 'Clear': 'مسح',
    'waiting': 'منتظر', 'arrived': 'وصل', 'late': 'متأخر', 'called': 'تم استدعاؤه',
    'serving': 'قيد الخدمة', 'completed': 'مكتمل', 'cancelled': 'ملغي', 'no_show': 'لم يحضر',
    'open': 'مفتوح', 'closed': 'مغلق', 'customer': 'عميل', 'receptionist': 'موظف استقبال',
    'provider': 'مقدم خدمة', 'admin': 'مسؤول',
    'Step 1: choose a service or doctor. Step 2: join their queue.': 'الخطوة 1: اختر الخدمة أو الطبيب. الخطوة 2: انضم إلى الطابور.',
    '1. Choose service': '1. اختر الخدمة',
    '2. Choose doctor / provider': '2. اختر الطبيب / مقدم الخدمة',
    'All services': 'كل الخدمات',
    'All providers': 'كل مقدمي الخدمة',
    'Choose Service': 'اختر الخدمة',
    'Rejoin Queue': 'إعادة الانضمام للطابور',
    'Not arrived yet': 'لم يصل بعد',
    'Press Call Next': 'اضغط استدعاء التالي',
    'My Services': 'خدماتي',
    'Add New Service': 'إضافة خدمة جديدة',
    'Add Service': 'إضافة خدمة',
    'Service Name': 'اسم الخدمة',
    'Average Duration (min)': 'متوسط المدة (بالدقائق)',
    'Description': 'الوصف',
    'My Active Services & Queues': 'خدماتي والطوابير النشطة',
    'e.g. Cardiology Checkup': 'مثال: كشف قلب',
    'Brief description of the service': 'وصف مختصر للخدمة',
    'Your turn is now. Please arrive within': 'حان دورك الآن. يرجى الحضور خلال',
    'minutes or your ticket becomes no-show.': 'دقائق وإلا سيتم تسجيل التذكرة كعدم حضور.',
  };

  const PATTERNS = [
    [/^(\d+) waiting$/, '$1 في الانتظار'],
    [/^~(\d+) min wait$/, 'انتظار ~$1 دقيقة'],
    [/^(\d+) min$/, '$1 دقيقة'],
    [/^Avg (\d+) min$/, 'المتوسط $1 دقيقة'],
    [/^Welcome, (.+) 👋$/, 'مرحبًا، $1 👋'],
    [/^Now serving (.+)$/, 'يُخدم الآن $1'],
  ];

  let lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('ql-lang') || 'en';
  const originals = new WeakMap();

  function translateText(text) {
    const trimmed = text.trim();
    if (!trimmed) return text;
    if (AR[trimmed]) return text.replace(trimmed, AR[trimmed]);
    for (const [re, rep] of PATTERNS) {
      if (re.test(trimmed)) return text.replace(trimmed, trimmed.replace(re, rep));
    }
    return text;
  }

  function walk(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!originals.has(node)) originals.set(node, node.nodeValue);
      node.nodeValue = lang === 'ar' ? translateText(originals.get(node)) : originals.get(node);
    }
    root.querySelectorAll?.('[placeholder]').forEach((el) => {
      if (!el.dataset.enPlaceholder) el.dataset.enPlaceholder = el.placeholder;
      el.placeholder = lang === 'ar' ? translateText(el.dataset.enPlaceholder) : el.dataset.enPlaceholder;
    });
  }

  function apply() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    walk(document.body);
    btn.textContent = lang === 'ar' ? 'English' : 'العربية';
  }

  const btn = document.createElement('button');
  btn.className = 'lang-toggle';
  btn.type = 'button';
  btn.addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    localStorage.setItem('ql-lang', lang);
    apply();
  });
  document.body.appendChild(btn);
  apply();

  // Translate dashboard views rendered later by dashboard.js / admin.js.
  let scheduled = false;
  new MutationObserver(() => {
    if (lang !== 'ar' || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; walk(document.body); });
  }).observe(document.body, { childList: true, subtree: true });
})();
